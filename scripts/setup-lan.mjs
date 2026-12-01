import { networkInterfaces } from 'node:os';
import { execFileSync } from 'node:child_process';
import { randomBytes, X509Certificate } from 'node:crypto';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const tailscale = process.argv.includes('--tailscale');
const easytier = process.argv.includes('--easytier');
if (tailscale && easytier) throw new Error('Choose one network profile');
const profile = easytier ? 'easytier' : tailscale ? 'tailscale' : 'lan';
const directory = resolve(root, `.local/${profile}`);
import { isIP } from 'node:net';
const privateIp = (value) =>
  isIP(value) === 4 && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(value);
const tailIp = (value) =>
  isIP(value) === 4 && /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(value);
const allowed = tailscale ? tailIp : privateIp;
let candidates = Object.entries(networkInterfaces())
  .flatMap(([name, values]) =>
    (values || [])
      .filter((v) => v.family === 'IPv4' && !v.internal && allowed(v.address))
      .map((v) => ({ name, address: v.address })),
  )
  .filter((v) => !/vethernet|docker|wsl|loopback|virtual|vmware/i.test(v.name));
if (tailscale) {
  // Trust the local Tailscale daemon rather than guessing which 100.x adapter is the tailnet.
  const command =
    process.env.TAILSCALE_PATH ||
    (process.platform === 'win32' ? 'D:\\Apps\\Tailscale\\tailscale.exe' : 'tailscale');
  try {
    const status = JSON.parse(
      execFileSync(command, ['status', '--json'], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 10000,
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    );
    const ips = status.Self?.TailscaleIPs ?? status.TailscaleIPs ?? [];
    if (status.BackendState !== 'Running' || !ips.some(tailIp)) throw new Error('Not connected');
    candidates = ips.filter(tailIp).map((address) => ({ name: 'Tailscale', address }));
  } catch {
    console.error(
      'Tailscale is not installed or logged in. Install it, sign in on this computer, then retry setup:tailscale.',
    );
    process.exit(1);
  }
}
if (easytier) {
  const network = JSON.parse(await readFile(resolve(directory, 'network.json'), 'utf8'));
  if (!privateIp(network.host)) throw new Error('EasyTier requires a private IPv4 address');
  candidates = [{ name: 'EasyTier no-TUN', address: network.host }];
}
const hostFlag = process.argv.indexOf('--host');
const host =
  hostFlag >= 0
    ? process.argv[hostFlag + 1]
    : candidates.length === 1
      ? candidates[0].address
      : undefined;
if (!host || !candidates.some((v) => v.address === host)) {
  console.log(
    'Choose this computer’s active private LAN address with npm run setup:lan -- --host ADDRESS.',
  );
  console.log(JSON.stringify(candidates));
  process.exit(1);
}
await mkdir(directory, { recursive: true });
const configPath = resolve(directory, 'server.json');
let old;
try {
  old = JSON.parse(await readFile(configPath, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
let reuse = false;
try {
  const cert = new X509Certificate(await readFile(resolve(directory, 'cert.pem')));
  await access(resolve(directory, 'key.pem'));
  reuse =
    old?.host === host &&
    cert.checkIP(host) === host &&
    Date.parse(cert.validTo) > Date.now() + 86400000 &&
    !process.argv.includes('--rotate');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
if (!reuse) {
  const openssl =
    process.env.OPENSSL_PATH ||
    (process.platform === 'win32' ? 'C:\\Program Files\\Git\\usr\\bin\\openssl.exe' : 'openssl');
  execFileSync(
    openssl,
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:3072',
      '-nodes',
      '-sha256',
      '-days',
      tailscale || easytier ? '365' : '30',
      '-subj',
      '/CN=By Your Side Local Trial',
      '-addext',
      `subjectAltName=IP:${host},IP:127.0.0.1`,
      '-addext',
      'basicConstraints=critical,CA:FALSE',
      '-keyout',
      resolve(directory, 'key.pem'),
      '-out',
      resolve(directory, 'cert.pem'),
    ],
    { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true },
  );
}
const config = {
  host,
  port: old?.port || (easytier ? 17404 : tailscale ? 17403 : 17402),
  token: reuse ? old.token : randomBytes(32).toString('base64url'),
};
const cert = new X509Certificate(await readFile(resolve(directory, 'cert.pem')));
await writeFile(configPath, JSON.stringify(config, null, 2), { mode: 0o600 });
await writeFile(
  resolve(directory, '手机连接配置.txt'),
  JSON.stringify(
    {
      version: 1,
      server: `https://${host}:${config.port}`,
      token: config.token,
      certificateSha256: cert.fingerprint256.replaceAll(':', '').toLowerCase(),
    },
    null,
    2,
  ),
  { mode: 0o600 },
);
console.log(
  `Prepared phone API at https://${host}:${config.port}. Copy the contents of .local/${profile}/手机连接配置.txt into the Android app; do not send it to chat or GitHub.`,
);
console.log(
  reuse
    ? 'Existing certificate and device credential retained.'
    : 'New certificate and device credential generated. Re-pair the phone if it was connected before.',
);
