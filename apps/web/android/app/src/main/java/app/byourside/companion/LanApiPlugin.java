package app.byourside.companion;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLException;
import org.json.JSONObject;

@CapacitorPlugin(name = "LanApi")
public class LanApiPlugin extends Plugin {
    private final ExecutorService executor = Executors.newFixedThreadPool(2);
    private SharedPreferences preferences() { return getContext().getSharedPreferences("bys_lan_connection", Context.MODE_PRIVATE); }
    private SharedPreferences identityPreferences() { return getContext().getSharedPreferences("only_us_connection", Context.MODE_PRIVATE); }

    @PluginMethod public void connection(PluginCall call) {
        SharedPreferences p = preferences();
        JSObject result = new JSObject();
        result.put("configured", p.contains("server") && p.contains("token") && p.contains("fingerprint"));
        result.put("server", p.getString("server", ""));
        call.resolve(result); // Never return the device credential to JavaScript.
    }
    @PluginMethod public void configure(PluginCall call) {
        configureProfile(call, false);
    }
    @PluginMethod public void configureIdentity(PluginCall call) {
        configureProfile(call, true);
    }
    // Pairing changes and vault updates share the plugin monitor. A response from
    // an earlier pairing must never re-populate the vault after a switch.
    private long identityGeneration;

    private synchronized void invalidateIdentity() {
        identityGeneration++;
        new IdentityVault(getContext()).clear();
    }

    private synchronized void configureProfile(PluginCall call, boolean identity) {
        try {
            SharedPreferences selected = identity ? identityPreferences() : preferences();
            String text = call.getString("pairing", "");
            if (text.length() > 4096) throw new IllegalArgumentException();
            JSONObject config = new JSONObject(text);
            String server = LanSecurity.server(config.getString("server"));
            String pin = LanSecurity.fingerprint(config.getString("certificateSha256"));
            String token = config.getString("token");
            if (config.getInt("version") != 1 || !token.matches("[A-Za-z0-9_-]{43}")) throw new IllegalArgumentException();
            boolean changed = !server.equals(selected.getString("server", ""))
                    || !token.equals(selected.getString("token", ""))
                    || !pin.equals(selected.getString("fingerprint", ""));
            if (IdentityProfile.invalidates(identity, identityPreferences().contains("server"), changed)) {
                invalidateIdentity();
            }
            if (!selected.edit().putString("server", server).putString("token", token).putString("fingerprint", pin).commit()) throw new IllegalStateException();
            JSObject result = new JSObject(); result.put("configured", true); result.put("server", server); call.resolve(result);
        } catch (Exception error) { call.reject("连接配置格式不正确，请完整复制电脑生成的配置。", "INVALID_PAIRING"); }
    }
    @PluginMethod public synchronized void forget(PluginCall call) {
        if (IdentityProfile.invalidates(false, identityPreferences().contains("server"), true)) {
            invalidateIdentity();
        }
        if (preferences().edit().clear().commit()) call.resolve();
        else call.reject("无法清除连接配置。", "CONFIG_FAILED");
    }
    @PluginMethod public synchronized void request(PluginCall call) {
        final long generation = identityGeneration;
        // Capture one consistent pairing snapshot; changing configuration won't mix credentials mid-request.
        final String requestedPath = call.getString("path", "");
        final SharedPreferences p = requestedPath.startsWith("/api/v1/") && identityPreferences().contains("server") ? identityPreferences() : preferences();
        final String server = p.getString("server", ""), token = p.getString("token", ""), pin = p.getString("fingerprint", "");
        if (server.isEmpty() || token.isEmpty() || pin.isEmpty()) { call.reject("请先在设置里粘贴电脑的连接配置。", "NOT_PAIRED"); return; }
        final String path = call.getString("path", ""), method = call.getString("method", "GET");
        if (!("/health".equals(path) || path.startsWith("/api/")) || path.contains("\r") || path.contains("\n") || !(method.equals("GET") || method.equals("POST"))) {
            call.reject("请求格式不正确。", "INVALID_REQUEST"); return;
        }
        final String body = call.getString("body", "");
        final int timeout = Math.max(1000, Math.min(70000, call.getInt("timeout", 8000)));
        executor.execute(() -> {
            HttpsURLConnection connection = null;
            try {
                URL url = new URL(server + path);
                connection = (HttpsURLConnection) url.openConnection();
                connection.setSSLSocketFactory(LanSecurity.sockets(pin));
                // Keep the platform hostname verifier; the paired cert must also match the requested IP.
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(Math.min(timeout, 8000)); connection.setReadTimeout(timeout);
                connection.setRequestMethod(method);
                connection.setRequestProperty("Authorization", "Bearer " + token);
                connection.setRequestProperty("Content-Type", "application/json");
                final boolean identityRequest = path.startsWith("/api/v1/");
                IdentityVault vault = new IdentityVault(getContext());
                if (identityRequest) synchronized (LanApiPlugin.this) {
                    if (generation != identityGeneration) throw new IllegalStateException();
                    connection.setRequestProperty("X-Only-Us-Client", "1");
                    try { connection.setRequestProperty("Cookie", vault.read(server)); }
                    catch (Exception unavailableKey) { vault.clear(); } // Restored/invalidated Keystore: reactivate, never weaken encryption.
                }
                if (method.equals("POST")) {
                    byte[] data = body.getBytes(StandardCharsets.UTF_8);
                    if (data.length > 16384) throw new IllegalArgumentException();
                    connection.setDoOutput(true);
                    try (java.io.OutputStream out = connection.getOutputStream()) { out.write(data); }
                }
                int status = connection.getResponseCode();
                if (identityRequest) synchronized (LanApiPlugin.this) {
                    if (generation != identityGeneration) throw new IllegalStateException();
                    java.util.List<String> updates = null;
                    for (java.util.Map.Entry<String, java.util.List<String>> header : connection.getHeaderFields().entrySet()) {
                        if ("Set-Cookie".equalsIgnoreCase(header.getKey())) updates = header.getValue();
                    }
                    if (updates != null) {
                        java.util.Map<String, String> saved = new java.util.LinkedHashMap<>();
                        for (String part : vault.read(server).split(";")) {
                            String[] pair = part.trim().split("=", 2); if (pair.length == 2) saved.put(pair[0], pair[1]);
                        }
                        for (String update : updates) {
                            String[] pair = update.split(";", 2)[0].split("=", 2);
                            if (pair.length == 2 && (pair[0].equals("ou_access") || pair[0].equals("ou_refresh"))) {
                                if (pair[1].isEmpty()) saved.remove(pair[0]); else saved.put(pair[0], pair[1]);
                            }
                        }
                        java.util.List<String> parts = new java.util.ArrayList<>();
                        for (java.util.Map.Entry<String,String> entry : saved.entrySet()) parts.add(entry.getKey()+"="+entry.getValue());
                        vault.write(server, String.join("; ", parts));
                    }
                }
                if (status >= 300 && status < 400) { call.reject("连接地址发生跳转，请核对电脑配置。", "REDIRECT_BLOCKED"); return; }
                InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
                if (stream == null) throw new IllegalStateException();
                String content;
                try (InputStream in = stream; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    byte[] bytes = new byte[8192]; int count;
                    while ((count = in.read(bytes)) != -1) { if (out.size() + count > 2 * 1024 * 1024) throw new IllegalStateException(); out.write(bytes, 0, count); }
                    content = out.toString("UTF-8");
                }
                JSObject result = new JSObject(); result.put("status", status); result.put("data", new JSONObject(content)); call.resolve(result);
            } catch (SSLException error) { call.reject("电脑证书验证失败，请核对时间，或重新粘贴电脑当前生成的配置。", "TLS_VERIFICATION_FAILED"); }
            catch (SocketTimeoutException error) { call.reject("连接超时，请检查两端 Tailscale（或同一 Wi-Fi）与电脑服务。若刚发送过消息，请先检查记录。", "CONNECTION_TIMEOUT"); }
            catch (Exception error) { call.reject("无法连接电脑，请检查两端 Tailscale（或同一 Wi-Fi）、电脑服务与连接配置。", "CONNECTION_FAILED"); }
            finally { if (connection != null) connection.disconnect(); }
        });
    }
    @Override protected void handleOnDestroy() { executor.shutdown(); }
}
