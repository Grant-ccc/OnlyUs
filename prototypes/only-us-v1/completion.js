'use strict';

// Pure static scene composition. This mutates detached templates, never user data.
function staticVariant(html, edit) {
  const template = document.createElement('template');
  template.innerHTML = html;
  edit(template.content.firstElementChild);
  return template.innerHTML;
}
function staticOverlay(html, overlay) {
  return staticVariant(html, root => root.insertAdjacentHTML('beforeend', overlay));
}
const panelHeading = (title, close = '取消') => `<header class="panel-heading"><h3>${title}</h3><span>${close}</span></header>`;
const emptyBlock = (title, text = '') => `<div class="empty-block"><h3>${title}</h3>${text ? `<p>${text}</p>` : ''}</div>`;

function specialPost() {
  return `<article class="timeline-post special-post"><header><div class="avatar">你</div><strong>你</strong><time>· 12月3日 20:15</time>${companionIcon('bookmark', 'special-mark')}</header><p class="post-body">盐放多了一点，汤也差点煮干。<br />但当两个人坐下来，<br />这顿饭就已经很好了。</p><div class="post-actions">${companionIcon('heart')}${companionIcon('comment')}${companionIcon('send')}</div></article>`;
}
function featuredScreen(state = 'list') {
  const content = state === 'empty' ? emptyBlock('还没有精选', '确认想留下的共同经历后，会出现在这里。') : specialPost();
  let html = `<div class="phone featured-phone">${status()}${titleHeader('精选')}<div class="featured-filter"><span>${state === 'range' ? '12月1日 — 12月6日' : '全部时间'}</span><span>${svg('calendar')}时间筛选</span></div><div class="recommend-entry"><strong>精选推荐 · 1 条待确认</strong><span>查看并确认</span></div><div class="featured-list">${content}</div>${home()}</div>`;
  if (state === 'recommend') html = staticOverlay(html, lightShade() + `<section class="recommend-panel floating">${panelHeading('精选推荐', '关闭')}<div class="recommend-preview">${feedPost(true)}</div><div class="recommend-actions"><span>暂不加入</span><strong class="solid-action">加入精选</strong></div></section>`);
  if (state === 'filter') html = staticOverlay(html, lightShade() + `<section class="date-filter-panel floating">${panelHeading('按时间筛选')}<div class="filter-date"><span>开始日期</span><strong>不限</strong></div><div class="filter-date"><span>结束日期</span><strong>不限</strong></div><footer><span>重置</span><strong class="solid-action">应用</strong></footer></section>`);
  if (state === 'range') html = staticOverlay(html, lightShade() + calendarPanel('range'));
  return html;
}
function settingsScreen(unread = false) {
  const rows = [
    ['记忆管理中心', '查看与纠正重要记忆', 'memory'],
    ['文字模型', '从已开放模型中切换', 'model'],
    ['聊天记录', '按日期查看，或清空聊天记录', 'history'],
    ['关于应用', '了解 Only Us', 'about'],
  ];
  return `<div class="phone settings-phone">${status()}<div class="settings-heading">${brand()}<h2>设置</h2></div><section class="brand-card"><h3>Only Us</h3><p>两个人的生活，有自己的秩序。</p><small>PRIVATE LIFE, SHARED WITH YOU</small></section><div class="settings-rows">${rows.map(([title, subtitle, icon]) => `<div class="settings-row">${svg(icon)}<div><strong>${title}</strong><small>${subtitle}</small></div>${companionIcon('right')}</div>`).join('')}</div><p class="settings-motto">在这里，日常被分享，重要的事被记住。</p>${nav('settings', unread)}</div>`;
}
function aboutScreen() {
  return `<div class="phone about-phone">${status()}${titleHeader('关于应用')}<section class="about-brand">${brand()}<p>两个人的生活，有自己的秩序。</p></section><section class="about-content"><h3>关于 Only Us</h3><p>Only Us 是以李泽言为核心的私人陪伴空间。<br />在这里分享日常、延续对话，<br />把重要的共同经历慢慢留下。</p><div><strong>生活分享</strong><span>记录彼此的日常。</span></div><div><strong>私人交流</strong><span>让对话自然延续。</span></div><div><strong>共同记忆</strong><span>保留重要的共同经历。</span></div></section><div class="about-version"><small>设计目标版本</small><span>V1.0</span></div>${home()}</div>`;
}
function growthScreen() {
  return `<div class="phone growth-phone">${status()}${titleHeader('成长记录')}<section class="growth-timeline"><article><time>12月6日 · 16:12</time><h3>一起读书的下午</h3><p>终于把搁置很久的那本书读完了。<br />比起结局，更喜欢一起读书的下午。</p></article><article><time>12月3日 · 20:15</time><h3>第一次一起做晚餐</h3><p>盐放多了一点，汤也差点煮干。<br />但当两个人坐下来，<br />这顿饭就已经很好了。</p></article></section>${home()}</div>`;
}
function calendarPanel(mode = 'plan') {
  const range = mode === 'range' || mode === 'temporary';
  const title = { plan: '选择截止日期', chat: '跳转到日期', range: '筛选日期范围', temporary: '选择适用日期' }[mode];
  const summary = range ? mode === 'temporary' ? '2026.12.07 — 2026.12.14' : '2026.12.01 — 2026.12.06' : mode === 'chat' ? '2026年12月6日 · 星期日' : '2026年12月12日 · 星期六';
  const start = mode === 'temporary' ? 7 : 1, end = mode === 'temporary' ? 14 : 6;
  const days = Array.from({ length: 35 }, (_, i) => {
    const day = i; // December 2026 starts on Tuesday in a Monday-first grid.
    if (day < 1 || day > 31) return '<span class="blank-day"></span>';
    const endpoint = range ? day === start || day === end : day === (mode === 'chat' ? 6 : 12);
    return `<span class="calendar-day ${endpoint ? 'selected-day' : ''} ${range && day > start && day < end ? 'in-range' : ''}">${day}</span>`;
  }).join('');
  return `<section class="calendar-panel floating">${panelHeading(title)}<div class="selected-date">${summary}</div><div class="calendar-month"><span>上月</span><strong>2026年12月</strong><span>下月</span></div><div class="weekdays">${['一', '二', '三', '四', '五', '六', '日'].map(d => `<span>${d}</span>`).join('')}</div><div class="calendar-grid">${days}</div><footer><span>${mode === 'plan' ? '不设置' : range ? '重置' : ''}</span><strong class="solid-action">${mode === 'chat' ? '查看记录' : range ? '确定范围' : '确定日期'}</strong></footer></section>`;
}
function historyDateScreen(empty = false) {
  if (!empty) return staticOverlay(renderHistory(), lightShade() + calendarPanel('chat'));
  return staticVariant(renderHistory(), root => {
    root.querySelector('.history-list').innerHTML = '<small>2026年12月5日</small>' + emptyBlock('这一天没有聊天记录');
  });
}
function clearHistoryScreen() {
  return staticOverlay(renderHistory(), lightShade() + deleteConfirmation('清空聊天记录？').replace('>删除</strong>', '>清空记录</strong>'));
}
function temporaryMemoryScreen(calendar = false) {
  if (calendar) return staticOverlay(memoryScreen(), lightShade() + calendarPanel('temporary'));
  return staticOverlay(memoryScreen(), lightShade() + `<section class="temporary-memory floating">${panelHeading('暂时偏好')}<small>原记忆</small><p>喝咖啡不加糖</p><small>这段时间</small><p>喝咖啡会加一勺糖</p><div class="temporary-dates"><span>适用日期</span><strong>12月7日 — 12月14日</strong></div><strong class="solid-action">保存临时偏好</strong></section>`);
}
function emptyScreen(group) {
  const bases = { feed: feedScreen, plan: planScreen, memory: memoryScreen };
  const text = { feed: ['还没有动态', '想分享的时候，写下第一条。'], plan: ['还没有共同计划', '把一起想做的事记在这里。'], memory: ['还没有重要记忆', '重要的偏好和共同经历会慢慢留下。'] };
  return staticVariant(bases[group](), root => {
    const area = root.querySelector({ feed: '.feed-timeline', plan: '.plan-content', memory: '.memory-content' }[group]);
    if (group === 'memory') {
      area.querySelector('.memory-list-title span').textContent = '0 条';
      area.querySelectorAll('.memory-card').forEach(n => n.remove());
      area.insertAdjacentHTML('beforeend', emptyBlock(...text[group]));
    } else area.innerHTML = emptyBlock(...text[group]);
  });
}
function saveFailureScreen(group) {
  const base = group === 'feed' ? feedScreen('compose') : group === 'plan' ? planScreen('thought-edit') : memoryScreen('edit');
  return staticVariant(base, root => {
    const panel = root.querySelector('.text-editor');
    panel.classList.add('save-error-panel');
    panel.querySelector('.editor-body').classList.remove('placeholder');
    if (group === 'feed') panel.querySelector('.editor-body').innerHTML = '终于把搁置很久的那本书读完了。<br />最喜欢的还是一起读书的下午。';
    panel.querySelector('.solid-action').classList.remove('disabled-look');
    panel.querySelector('.solid-action').textContent = '重试';
    panel.insertAdjacentHTML('beforeend', '<p class="save-error">未能保存，请重试</p>');
  });
}
function loadFailureScreen(group) {
  const base = group === 'memory' ? memoryScreen() : featuredScreen();
  return staticVariant(base, root => {
    const area = root.querySelector(group === 'memory' ? '.memory-content' : '.featured-list');
    area.innerHTML = '<div class="empty-block load-error"><h3>暂时无法加载</h3><p>已有内容不会因此被清空。</p><strong>重试</strong></div>';
  });
}
function chatStateScreen(state) {
  return staticVariant(chat('sent'), root => {
    root.querySelector('.typing')?.remove();
    if (state === 'empty') {
      root.querySelectorAll('.message').forEach(n => n.remove());
      root.querySelector('.chat-date').remove();
      root.insertAdjacentHTML('beforeend', '<div class="chat-empty">想说的话，可以从这里开始。</div>');
    }
    if (state === 'retrying' || state === 'failed') {
      root.insertAdjacentHTML('beforeend', `<div class="reply-error">${state === 'retrying' ? '<span>正在重新尝试回复……</span>' : '<span>回复未能生成</span><strong>重试</strong>'}</div>`);
    }
    if (state === 'offline') {
      root.querySelector('.with-quote').remove();
      root.querySelector('.chat-date').remove();
      root.querySelectorAll('.message').forEach(n => n.style.top = `${parseInt(n.style.top, 10) + 28}px`);
      root.insertAdjacentHTML('beforeend', '<div class="network-banner">当前离线，联网后按顺序发送</div><div class="queued-message queue-first"><p>我把想找的书单整理好了。</p><footer><span>待发送</span><strong>编辑</strong><strong>取消</strong></footer></div><div class="queued-message queue-second"><p>晚饭后发给你。</p><footer><span>待发送</span><strong>编辑</strong><strong>取消</strong></footer></div>');
    }
  });
}
function modelUnavailableScreen() {
  return staticVariant(model(), root => {
    root.querySelector('.model-picker').innerHTML = panelHeading('选择模型', '关闭') + '<div class="model-load-error"><p>暂时无法获取模型列表</p><strong>重试</strong></div>';
  });
}
const completionStates = [
  { id: 'featured-list', title: '已确认的精选', group: 'feed', render: () => featuredScreen() },
  { id: 'featured-recommend', title: '精选推荐 · 用户确认', group: 'feed', render: () => featuredScreen('recommend') },
  { id: 'feed-special-timeline', title: '精选仍保留在主时间线', group: 'feed', render: () => staticVariant(feedScreen(), root => root.querySelector('.own-post').outerHTML = specialPost()) },
  { id: 'settings-home', title: '设置首页', group: 'chat', render: () => settingsScreen() },
  { id: 'about-app', title: '关于应用', group: 'chat', render: aboutScreen },
  { id: 'growth-records', title: '成长记录 · 共同经历', group: 'memory', render: growthScreen },
  { id: 'featured-filter', title: '精选时间筛选', group: 'feed', render: () => featuredScreen('filter') },
  { id: 'featured-date-range', title: '精选日期范围', group: 'feed', render: () => featuredScreen('range') },
  { id: 'plan-deadline', title: '计划截止日期选择', group: 'plan', render: () => staticOverlay(planScreen(), lightShade() + calendarPanel('plan')) },
  { id: 'history-date', title: '聊天日期跳转', group: 'chat', render: () => historyDateScreen() },
  { id: 'history-date-empty', title: '所选日期无聊天记录', group: 'chat', render: () => historyDateScreen(true) },
  { id: 'history-offline-unavailable', title: '离线日期记录尚未缓存', group: 'chat', render: () => staticVariant(renderHistory(), root => {
    root.querySelector('.history-list').innerHTML = '<small>2026年12月5日</small>' + emptyBlock('这一天的记录尚未缓存', '联网后可查看。');
    root.classList.add('offline-history');
    root.insertAdjacentHTML('beforeend', '<div class="network-banner">当前离线，仅能查看已缓存记录</div>');
  }) },
  { id: 'history-clear-confirm', title: '清空聊天 · 二次确认', group: 'chat', render: clearHistoryScreen },
  { id: 'memory-temporary', title: '暂时偏好 · 保留时间范围', group: 'memory', render: () => temporaryMemoryScreen() },
  { id: 'memory-temporary-range', title: '暂时偏好适用日期', group: 'memory', render: () => temporaryMemoryScreen(true) },
  { id: 'feed-empty', title: 'Feed · 暂无动态', group: 'feed', render: () => emptyScreen('feed') },
  { id: 'featured-empty', title: '精选 · 暂无已确认内容', group: 'feed', render: () => featuredScreen('empty') },
  { id: 'feed-publish-failed', title: '发布失败 · 草稿保留', group: 'feed', render: () => saveFailureScreen('feed') },
  { id: 'plan-empty', title: '共同计划 · 暂无内容', group: 'plan', render: () => emptyScreen('plan') },
  { id: 'plan-thought-failed', title: '心得保存失败 · 内容保留', group: 'plan', render: () => saveFailureScreen('plan') },
  { id: 'memory-empty', title: '记忆 · 暂无重要条目', group: 'memory', render: () => emptyScreen('memory') },
  { id: 'memory-save-failed', title: '记忆保存失败 · 内容保留', group: 'memory', render: () => saveFailureScreen('memory') },
  { id: 'memory-load-failed', title: '记忆加载失败', group: 'memory', render: () => loadFailureScreen('memory') },
  { id: 'featured-load-failed', title: '精选加载失败', group: 'feed', render: () => loadFailureScreen('feed') },
  { id: 'chat-empty', title: 'Chat · 暂无聊天', group: 'chat', render: () => chatStateScreen('empty') },
  { id: 'chat-offline', title: 'Chat 离线 · 待发可编辑取消', group: 'chat', render: () => chatStateScreen('offline') },
  { id: 'chat-auto-retrying', title: '生成失败 · 自动重试一次', group: 'chat', render: () => chatStateScreen('retrying') },
  { id: 'chat-retry-failed', title: '重试仍失败 · 手动重试', group: 'chat', render: () => chatStateScreen('failed') },
  { id: 'model-list-failed', title: '模型列表加载失败', group: 'chat', render: modelUnavailableScreen },
  { id: 'notification-badges', title: 'Feed 红点与 Chat 未读数量', group: 'chat', render: () => settingsScreen(true) },
];
