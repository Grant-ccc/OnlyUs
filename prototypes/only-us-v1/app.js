'use strict';

// Only synthetic design examples live here. No API, storage, model or file-export calls.
const icons = {
  personalization: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  history: '<path d="M3 10a9 9 0 1 1 1.9 8M3 4v6h6M12 7v5l3 2"/>',
  feed: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18m-13 5 3 3 5-5"/>',
  chat: '<path d="M21 11a9 9 0 0 1-9 9H3l1-6a9 9 0 1 1 17-3Z"/><path d="M8 8h8M8 12h6"/>',
  settings: '<path d="m9 3-.6 2.4-2.1 1.2L4 6l-1.5 2.6 1.7 1.8v2.4L2.5 14.6 4 17.2l2.3-.6 2.1 1.2L9 20.2h3l.6-2.4 2.1-1.2 2.3.6 1.5-2.6-1.7-1.8v-2.4l1.7-1.8L17 6l-2.3.6-2.1-1.2L12 3Z" transform="translate(1.5 .4)"/><circle cx="12" cy="12" r="3"/>',
  memory: '<path d="M12 5.5C9 3.5 5 3.5 2 5v15c3-1.5 7-1.5 10 .5 3-2 7-2 10-.5V5c-3-1.5-7-1.5-10 .5Zm0 0v15M5 8h4M5 11h4m6-3h4m-4 3h4"/>',
  model: '<path d="M4 5h6m4 0h6M4 12h2m4 0h10M4 19h10m4 0h2M10 2v6M6 9v6m8 1v6"/>',
  about: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7" r=".8" fill="currentColor" stroke="none"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  up: '<path d="M12 20V4m-6 6 6-6 6 6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18m4 4 3 3 6-6"/>',
};
const svg = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const status = () => '<div class="status"><span>9:41</span><div class="system-icons"><i class="signal"></i><svg viewBox="0 0 20 16" aria-hidden="true"><path d="M2 5Q10-2 18 5M5 8q5-4 10 0M8 11q2-2 4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="14" r="1.4"/></svg><i class="battery"></i></div></div>';
const home = () => '<div class="home-indicator"></div>';
const nav = (active = 'chat', feedNew = false) => `<nav class="bottom-nav" aria-label="应用导航">${[['feed', 'Feed'], ['plan', '共同计划'], ['chat', 'Chat'], ['settings', '设置']].map(([key, label]) => `<div class="nav-item ${key === active ? 'active' : ''}">${svg(key)}<span>${label}</span>${key === 'chat' && active !== 'chat' ? '<b class="unread-badge">2</b>' : ''}${key === 'feed' && feedNew ? '<i class="feed-new-dot"></i>' : ''}</div>`).join('')}</nav>${home()}`;
const chatHeader = () => `<div class="chat-header"><div><strong>李泽言</strong><small>生活状态未更新</small></div>${svg('history')}</div>`;
const titleHeader = title => `<div class="page-header">${svg('back')}<strong>${title}</strong></div>`;

function message(side, text, y, options = {}) {
  const quoted = options.quote ? '<div class="sent-quote"><small>引用 · 李泽言</small><p>省得某人进去之后，又忘了原本要找什么。</p></div>' : '';
  return `<div class="message ${side} ${options.selected ? 'selected' : ''} ${options.quote ? 'with-quote' : ''}" style="top:${y}px"><div class="avatar">${side === 'incoming' ? '言' : '你'}</div><div class="bubble ${options.short ? 'short' : ''}">${quoted}<p>${text}</p></div><span class="read">已读</span></div>`;
}
function composer(draft = false) {
  return `<div class="composer"><span class="${draft ? '' : 'placeholder'}">${draft ? '那你要负责提醒我。' : '想说的话……'}</span><span class="send">${svg('up')}</span></div>`;
}
const firstMessages = () => message('incoming', '书店的事看到了？<br />等你收拾好再出门。', 144, { short: true }) + message('outgoing', '看到了！其实我已经把想找的书单写好了。', 234);
const thirdMessage = selected => message('incoming', '发给我。省得某人进去之后，又忘了原本要找什么。', 324, { selected });
function chat(state) {
  let body = firstMessages();
  if (state === 'feed') {
    body += '<div class="shared-post"><div class="avatar">你</div><article class="feed-card"><small>来自 Feed · 李泽言</small><time>12月6日 18:40</time><hr /><p>路过那家你说想去的书店，<br />还没打烊。<br /><br />吃完饭，陪你去。</p></article><span class="read">已读</span></div>';
  } else {
    body += thirdMessage(state === 'menu');
    if (state !== 'draft') {
      body += message('outgoing', '那你要负责提醒我。', 414, { quote: true });
      body += '<div class="typing"><div class="avatar">言</div><span>正在回复……</span></div>';
    }
  }
  if (state === 'menu') body += '<div class="message-menu" aria-label="选中消息操作"><span>复制</span><span>引用</span></div>';
  if (state === 'draft') body += '<div class="draft-quote"><div><strong>引用 · 李泽言</strong><span>取消</span></div><p>省得某人进去之后，<br />又忘了原本要找什么。</p></div>';
  return `<div class="phone chat-phone ${state === 'menu' ? 'menu-state' : ''}">${status()}${chatHeader()}<time class="chat-date">12月6日 周日</time>${body}${composer(state === 'draft')}${nav()}</div>`;
}

const metric = (label, value) => `<div class="metric"><span>${label}</span><strong>${value}</strong></div>`;
function model() {
  const bars = [4, 2, 1, 8, 23, 36, 34, 18].map((v, i) => `<div class="bar-col"><i style="height:${v * 4}px"></i><span>${String(i * 3).padStart(2, '0')}</span></div>`).join('');
  return `<div class="phone model-phone">${status()}${titleHeader('文字模型')}<div class="model-content"><div class="model-kicker"><span>当前连接的 AI</span><span>示例数据</span></div><div class="model-name"><strong>模型 A</strong><span>切换模型</span></div><div class="connected">已连接</div><hr /><div class="metrics">${metric('累计开销', '¥ 128.60')}${metric('今日开销', '¥ 3.28')}</div><hr /><div class="section-title"><strong>当日调用量</strong><span>12月6日</span></div><div class="metrics usage">${metric('调用次数', '126 次')}${metric('Token 用量', '84.2k')}</div><div class="chart"><div class="axis"><span>40</span><span>20</span><span>0</span></div><div class="bars">${bars}</div></div><small class="chart-caption">每 3 小时汇总 · 单位：次</small></div><div class="shade"></div><section class="model-picker floating"><header><strong>选择模型</strong><span>关闭</span></header><div class="model-option"><span>模型 A</span><i class="radio chosen"></i></div><div class="model-option"><span>模型 B</span><i class="radio"></i></div></section>${home()}</div>`;
}
function renderHistory() {
  return `<div class="phone history-phone">${status()}${titleHeader('聊天记录')}<div class="date-entry">${svg('calendar')}<strong>按日期查看</strong><span>选择日期</span></div><section class="history-list"><small>2026年12月</small><div class="history-day"><div><strong>12月6日 · 星期日</strong><p>那你要负责提醒我。</p></div><span>查看</span></div></section><div class="export-entry"><strong>导出聊天记录</strong><span>TXT</span></div><div class="clear-history"><small>清空聊天记录后，长期记忆仍会保留。</small><div>清空聊天记录</div></div>${home()}</div>`;
}
const chatStates = [
  { id: 'feed-context', title: 'Feed 动态分享到 Chat', render: () => chat('feed') },
  { id: 'message-menu', title: '消息长按 · 复制／引用', render: () => chat('menu'), note: '菜单位于目标气泡上方；边框标明当前操作对象。' },
  { id: 'quote-draft', title: '引用消息 · 输入状态', render: () => chat('draft') },
  { id: 'quote-sent', title: '引用消息 · 发送后', render: () => chat('sent') },
  { id: 'model-picker', title: '选择已开放模型', render: model, note: '模型名称、金额与统计均为设计示例。' },
  { id: 'history-export', title: '聊天记录导出入口', render: renderHistory, note: '后续点击入口直接调用系统保存／分享，不再弹出应用内确认。' },
];
const states = [...companionStates, ...chatStates.map(state => ({ ...state, group: 'chat' })), ...completionStates];
const groupTitles = { feed: 'Feed', plan: '共同计划', memory: '记忆管理', chat: 'Chat 与设置' };
const gallery = document.getElementById('gallery');
if (gallery) gallery.innerHTML = states.map((state, i) => `<section class="state-card" id="${state.id}" data-group="${state.group}"><header class="state-heading"><h2><span>${String(i + 1).padStart(2, '0')}</span>${state.title}</h2><a href="#${state.id}" aria-label="单独查看${state.title}">单独查看 ↗</a></header><div class="device">${state.render()}</div>${state.note ? `<p class="state-note">${state.note}</p>` : ''}</section>`).join('');

// Review navigation only. It does not implement in-app interaction.
function selectView() {
  const selected = location.hash.slice(1) || 'group/feed';
  const focused = states.find(state => state.id === selected);
  const group = selected.startsWith('group/') && groupTitles[selected.slice(6)] ? selected.slice(6) : null;
  document.body.classList.toggle('focused', !!focused);
  for (const card of gallery.children) card.hidden = focused ? card.id !== selected : group ? card.dataset.group !== group : false;
  document.getElementById('review-title').textContent = focused ? focused.title : groupTitles[group] || '全部静态稿';
  document.querySelectorAll('.review-tools a').forEach(link => {
    if (link.hash === `#${selected}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  requestAnimationFrame(resizeDevices);
}
function resizeDevices() {
  document.querySelectorAll('.device').forEach(device => {
    if (device.offsetWidth) device.style.setProperty('--scale', device.offsetWidth / 390);
  });
}
if (gallery) {
  window.addEventListener('hashchange', selectView);
  new ResizeObserver(resizeDevices).observe(gallery);
  selectView();
}
