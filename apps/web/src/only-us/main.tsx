import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { transport, isAndroid, configureIdentityConnection } from '../lan';
import {
  DeviceSessionSchema,
  DeviceEnrollmentSchema,
  type DevicePrincipal as Principal,
} from '@bys/shared';
import './identity.css';
import { Shell } from './Shell';

let refreshing: ReturnType<typeof request> | null = null;
const request = (path: string, body?: object) =>
  transport('/api/v1' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-Only-Us-Client': '1' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
async function restore() {
  const result = await request('/session');
  if (result.status !== 401) return result;
  refreshing ??= request('/auth/refresh', {}).finally(() => {
    refreshing = null;
  });
  const refresh = await refreshing;
  if (refresh.status !== 200) return refresh;
  const renewed = await request('/session');
  // A new refresh credential may still be valid if the access check fails.
  if (renewed.status === 401) throw new Error('无法确认刷新后的会话。');
  return renewed;
}
function IdentityEntry() {
  const [principal, setPrincipal] = useState<Principal | null>(null);
  const [activation, setActivation] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  async function reconnect() {
    setBusy(true);
    setError('');
    try {
      const r = await restore();
      if (r.status === 200) setPrincipal(DeviceSessionSchema.parse(r.data).principal);
      else if (r.status === 401) setPrincipal(null);
      else setError('暂时没能连接，请稍后重试。');
    } catch {
      setError('未能连接电脑，请检查 EasyTier 与电脑后端。');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void reconnect();
  }, []);
  async function activate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      let code = activation.trim();
      if (code.startsWith('{')) {
        let enrollment;
        try {
          enrollment = DeviceEnrollmentSchema.parse(JSON.parse(code));
        } catch {
          setError('激活凭证格式不正确，请完整复制。');
          return;
        }
        if (isAndroid()) await configureIdentityConnection(JSON.stringify(enrollment.pairing));
        code = enrollment.activation;
      }
      const r = await request('/auth/activate', { activation: code });
      if (r.status !== 200) {
        setError(
          r.status >= 500
            ? '服务暂不可用，输入已保留，请稍后重试。'
            : r.status === 429
              ? '操作有些频繁，请稍后再试。'
              : '激活码无效、已使用或已过期，请获取新的激活码。',
        );
        return;
      }
      setActivation('');
      await reconnect();
    } catch {
      setError('连接中断，输入已保留。如激活码已使用，请获取新的激活码。');
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    setBusy(true);
    setError('');
    try {
      const session = await restore();
      if (session.status === 401) {
        setPrincipal(null);
        return;
      }
      if (session.status !== 200) {
        setError('退出尚未确认，请稍后重试。');
        return;
      }
      const r = await request('/logout', {});
      if (r.status !== 200) {
        setError('退出尚未确认，请重试。');
        return;
      }
      setPrincipal(null);
      history.replaceState(null, '', location.pathname + location.search);
    } catch {
      setError('退出尚未确认，请检查连接后重试。');
    } finally {
      setBusy(false);
    }
  }
  if (principal)
    return (
      <Shell
        request={async (path, body) => {
          const result = await request(path, body);
          if (result.status !== 401) return result;
          const restored = await restore();
          if (restored.status === 200) return request(path, body);
          return result;
        }}
        onLogout={() => void logout()}
        onReconnect={() => void reconnect()}
        busy={busy}
        error={error}
      />
    );
  return (
    <main className="identity-page">
      <header>
        <img
          className="identity-mark"
          src="/only-us-brand.svg"
          alt="Only Us"
          width="118"
          height="38"
        />
        <span className="identity-dot" aria-hidden="true">
          ✦
        </span>
      </header>
      <section className="identity-card">
        <p className="eyebrow">ONLY YOU · ONLY US</p>
        <h1>{principal ? '设备已激活' : '开启我们的日常'}</h1>
        <p>{principal ? '这台设备已获得授权。' : '输入一次性激活码，连接属于你的空间。'}</p>
        {principal ? (
          <>
            <p className="scope-note">连接已建立。你可以在这里检查连接，或退出当前设备。</p>
            <button className="primary" disabled={busy} onClick={() => void reconnect()}>
              检查连接
            </button>
            <button className="quiet" disabled={busy} onClick={() => void logout()}>
              退出此设备
            </button>
          </>
        ) : (
          <form onSubmit={(e) => void activate(e)}>
            <label htmlFor="activation">一次性激活码</label>
            <input
              id="activation"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={activation}
              onChange={(e) => setActivation(e.target.value)}
              disabled={busy}
              maxLength={4096}
            />
            <button className="primary" disabled={busy || !activation.trim()}>
              {busy ? '正在连接…' : '激活设备'}
            </button>
            <button
              type="button"
              className="quiet"
              disabled={busy}
              onClick={() => void reconnect()}
            >
              重新检查连接
            </button>
          </form>
        )}
        {error && (
          <p role="alert" className="identity-error">
            {error}
          </p>
        )}
      </section>
      <footer>把平凡的日子，写成我们的故事。</footer>
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<IdentityEntry />);
