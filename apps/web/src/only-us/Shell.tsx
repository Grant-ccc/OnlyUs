import { useEffect, useState } from 'react';
import { ShellIcon, type ShellIconName } from './shell-icons';
import './shell.css';

const tabs = ['feed', 'plan', 'chat', 'settings'] as const;
type Tab = (typeof tabs)[number];
const labels = { feed: 'Feed', plan: 'Plan', chat: 'Chat', settings: 'Settings' };
const subpages = {
  featured: { title: '精选', parent: 'feed', icon: 'bookmark' },
  personalization: { title: '个性化', parent: 'settings', icon: 'personalization' },
  memory: { title: '记忆管理中心', parent: 'settings', icon: 'memory' },
  growth: { title: '成长记录', parent: 'memory', icon: 'memory' },
  model: { title: '文字模型', parent: 'settings', icon: 'model' },
  about: { title: '关于应用', parent: 'settings', icon: 'about' },
  history: { title: '聊天记录', parent: 'chat', icon: 'history' },
} as const;
type Subpage = keyof typeof subpages;
type Route = Tab | Subpage;
function readRoute(): Route {
  const value = location.hash.slice(1);
  if (tabs.includes(value as Tab) || Object.hasOwn(subpages, value)) return value as Route;
  return 'feed';
}
function IconLink({ route, name, label }: { route: Route; name: ShellIconName; label: string }) {
  return (
    <a href={`#${route}`} className="ou-icon-action" aria-label={label}>
      <ShellIcon name={name} />
    </a>
  );
}
function Brand() {
  return <img className="ou-brand" src="/only-us-brand.svg" alt="Only Us" width="95" height="36" />;
}
function Pending({ title, description }: { title: string; description?: string }) {
  return (
    <section className="ou-empty" role="status">
      <h2>{title}</h2>
      <p>{description ?? '此功能暂未接入，完成后可在这里使用。'}</p>
    </section>
  );
}
const settingsRows: Array<{
  route: 'personalization' | 'memory' | 'model' | 'about';
  description: string;
}> = [
  { route: 'personalization', description: '头像、昵称与属于彼此的日子' },
  { route: 'memory', description: '查看与纠正重要记忆' },
  { route: 'model', description: '文字模型与使用设置' },
  { route: 'about', description: '了解 Only Us' },
];

export function Shell({
  onLogout,
  onReconnect,
  busy,
  error,
}: {
  onLogout: () => void;
  onReconnect: () => void;
  busy: boolean;
  error: string;
}) {
  const [route, setRoute] = useState<Route>(readRoute);
  const sub = Object.hasOwn(subpages, route) ? subpages[route as Subpage] : null;
  useEffect(() => {
    function update() {
      const next = readRoute();
      if (location.hash !== `#${next}`) history.replaceState(null, '', `#${next}`);
      setRoute(next);
    }
    update();
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const [filter, setFilter] = useState('全部');
  return (
    <div className={`ou-shell ou-${route}`}>
      <header className="ou-header">
        {sub ? (
          <>
            <IconLink route={sub.parent} name="back" label="返回" />
            <h1>{sub.title}</h1>
          </>
        ) : route === 'chat' ? (
          <>
            <div>
              <h1>李泽言</h1>
              <small>生活状态未更新</small>
            </div>
            <IconLink route="history" name="history" label="聊天记录" />
          </>
        ) : (
          <>
            <Brand />
            {route === 'feed' && (
              <div className="ou-header-actions">
                <IconLink route="featured" name="bookmark" label="打开精选" />
                <button
                  disabled
                  className="ou-icon-action ou-add"
                  aria-label="发布动态（暂未接入）"
                >
                  <ShellIcon name="plus" />
                </button>
              </div>
            )}
          </>
        )}
      </header>
      {error && (
        <p className="ou-error" role="alert">
          {error}{' '}
          <button disabled={busy} onClick={onReconnect}>
            重新连接
          </button>
        </p>
      )}
      <main key={route} className="ou-content" aria-label={sub?.title ?? labels[route as Tab]}>
        {route === 'feed' && <Pending title="动态暂未接入" />}
        {route === 'plan' && (
          <>
            <section className="ou-plan-intro">
              <div>
                <h2>把「以后」写进生活。</h2>
                <button
                  disabled
                  className="ou-icon-action ou-add"
                  aria-label="添加计划（暂未接入）"
                >
                  <ShellIcon name="plus" />
                </button>
              </div>
              <p>不赶进度，一起把想做的事慢慢完成。</p>
            </section>
            <div className="ou-plan-filters" aria-label="计划筛选">
              {['全部', '未完成', '已完成'].map((value) => (
                <button
                  key={value}
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {value}
                </button>
              ))}
            </div>
            <Pending title="计划暂未接入" />
          </>
        )}
        {route === 'chat' && <Pending title="聊天暂未接入" />}
        {route === 'settings' && (
          <>
            <section className="ou-brand-card">
              <h2>Only Us</h2>
              <p>两个人的生活，有自己的秩序。</p>
              <small>PRIVATE LIFE, SHARED WITH YOU</small>
            </section>
            <div className="ou-settings-rows">
              {settingsRows.map(({ route: target, description }) => (
                <a key={target} href={`#${target}`}>
                  <ShellIcon name={subpages[target].icon} />
                  <div>
                    <strong>{subpages[target].title}</strong>
                    <small>{description}</small>
                  </div>
                  <ShellIcon name="right" />
                </a>
              ))}
            </div>
            <p className="ou-motto">在这里，日常被分享，重要的事被记住。</p>
            <div className="ou-session-actions">
              <button disabled={busy} onClick={onReconnect}>
                检查连接
              </button>
              <button disabled={busy} onClick={onLogout}>
                退出此设备
              </button>
            </div>
          </>
        )}
        {route === 'memory' && (
          <>
            <a href="#growth" className="ou-sub-link">
              成长记录 <ShellIcon name="right" />
            </a>
            <Pending title="记忆管理暂未接入" />
          </>
        )}
        {sub && route !== 'memory' && <Pending title={`${sub.title}暂未接入`} />}
      </main>
      {!sub && route === 'chat' && (
        <div className="ou-composer">
          <input aria-label="想说的话" placeholder="想说的话……" disabled />
          <button disabled aria-label="发送消息（暂未接入）">
            <ShellIcon name="up" />
          </button>
        </div>
      )}
      {!sub && (
        <nav className="ou-nav" aria-label="主导航">
          {tabs.map((tab) => (
            <a key={tab} href={`#${tab}`} aria-current={route === tab ? 'page' : undefined}>
              <ShellIcon name={tab} />
              <span>{labels[tab]}</span>
            </a>
          ))}
        </nav>
      )}
    </div>
  );
}
