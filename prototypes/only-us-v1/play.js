'use strict';

(() => {
  const app = document.getElementById('live-app');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const multiline = value => esc(value).replace(/\n/g, '<br />');
  const button = (label, action, attrs = '', css = '') => `<button type="button" data-action="${action}" ${attrs} class="${css}">${label}</button>`;
  const iconButton = (icon, label, action, attrs = '') => button(companionIcon(icon), action, `aria-label="${label}" ${attrs}`, 'icon-button');
  let serial = 100;
  const id = prefix => `${prefix}-${++serial}`;
  const seed = () => ({
    profile: { nickname: '你', anniversary: '', address: '', birthday: '', roleAvatar: '.local/avatars/role.jpg', userAvatar: '.local/avatars/user.jpg' },
    posts: [
      { id: 'bookstore', author: 'role', time: '2026-12-06T18:40:00+08:00', text: '路过那家你说想去的书店，\n还没打烊。\n\n吃完饭，陪你去。', reactions: {}, special: false, comments: [{ id: 'c1', author: 'you', text: '好呀，我想看看那本一直没找到的书。' }, { id: 'c2', author: 'role', text: '书名发我。到了之后一起找。' }], turns: { you: 1, role: 1 }, next: 'you' },
      { id: 'reading', author: 'you', time: '2026-12-06T16:12:00+08:00', text: '终于把搁置很久的那本书读完了。\n比起结局，更喜欢一起读书的下午。', reactions: { role: '❤️' }, special: false, comments: [{ id: 'c3', author: 'role', text: '下次不用等到读完，随时可以说给我听。' }], turns: { you: 0, role: 1 }, next: 'you' },
      { id: 'dinner', author: 'you', time: '2026-12-03T20:15:00+08:00', text: '盐放多了一点，汤也差点煮干。\n但当两个人坐下来，\n这顿饭就已经很好了。', reactions: {}, special: true, comments: [], turns: { you: 0, role: 0 }, next: 'role' },
    ],
    recommendations: ['reading'],
    plans: [
      { id: 'p1', title: '一起去旧书店', description: '找一本彼此想推荐的书。', deadline: '2026-12-12', done: false, thoughts: '' },
      { id: 'p2', title: '试着做一次焦糖布丁', description: '这次换我来，你负责指导。', deadline: '2026-12-20', done: false, thoughts: '' },
      { id: 'p3', title: '做一顿不看菜谱的晚餐', description: '', deadline: '', done: true, thoughts: '盐放多了一点，但我们都吃完了。' },
    ],
    memories: [
      { id: 'm1', category: '偏好', title: '咖啡里不放糖', body: '你说，比起甜味，更喜欢咖啡原本的味道。', history: [] },
      { id: 'm2', category: '共同经历', title: '第一次一起做晚餐', body: '12月3日，你们一起做了一顿不太完美、但很认真准备的晚餐。', postId: 'dinner', history: [] },
      { id: 'm3', category: '关于彼此', title: '想分享的不只是好消息', body: '你希望开心或疲惫的时候，都能把真实的想法说出来。', history: [] },
    ],
    messages: [
      { id: 'old', author: 'role', text: '这顿晚饭，做得很认真。', day: '2026-12-03', read: true, status: 'sent' },
      { id: 'msg1', author: 'role', text: '书店的事看到了？\n等你收拾好再出门。', day: '2026-12-06', read: true, status: 'sent' },
      { id: 'msg2', author: 'you', text: '看到了！其实我已经把想找的书单写好了。', day: '2026-12-06', read: true, status: 'sent' },
      { id: 'msg3', author: 'role', text: '发给我。省得某人进去之后，又忘了原本要找什么。', day: '2026-12-06', read: false, status: 'sent' },
      { id: 'msg4', author: 'you', text: '那你要负责提醒我。', quote: { author: 'role', text: '省得某人进去之后，又忘了原本要找什么。' }, day: '2026-12-06', read: true, status: 'sent' },
    ], model: '模型 A', feedNew: true,
  });
  let data = seed();
  const commentDrafts = new Map(), commentEditors = new Set();
  let reactionPost = null;
  let historyQuery = '', historyDate = '', historyDateEnd = '', jumpMessage = null;
  const ui = { route: 'feed', modal: null, offline: false, failSave: false, failModels: false, expanded: new Set(), activePost: 'bookstore', filter: 'all', featuredFrom: '', featuredTo: '', draft: '', quote: null, attachment: null, scroll: {}, chatLimit: 4, jump: null, generation: 'preview', newMessages: false };
  let streamRun = null, streamTimer = null;
  let generationTimer = null, toastTimer = null, closingModal = false, previousFocus = null, afterClose = null;
  const day = value => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(value ? new Date(value) : new Date());
  const timeLabel = value => new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value));
  const chatDayLabel = value => { const date = new Date(`${value}T12:00:00+08:00`); return `${date.getUTCMonth() + 1}月${date.getUTCDate()}日  ${['周日','周一','周二','周三','周四','周五','周六'][date.getUTCDay()]}`; };
  const getPost = key => data.posts.find(p => p.id === key);
  const getPlan = key => data.plans.find(p => p.id === key);
  const getMemory = key => data.memories.find(m => m.id === key);
  function toast(text) {
    const el = document.getElementById('live-toast');
    el.textContent = text; el.classList.add('visible'); clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('visible'), 2600);
  }
  function canSave() {
    if (!ui.failSave) return true;
    ui.failSave = false; document.getElementById('demo-save-fail').checked = false;
    ui.modal.error = '未能保存，请重试'; renderModal(); toast('未能保存，请重试'); return false;
  }
  function dirty(modal = ui.modal) {
    return !!modal?.draft && JSON.stringify(modal.draft) !== modal.initial;
  }
  const routeName = () => location.hash.slice(1).split('/')[0] || 'feed';
  const routes = new Set(['feed', 'featured', 'plan', 'chat', 'settings', 'memory', 'growth', 'model', 'history', 'about', 'personalization']);
  function navigate(route) {
    if (dirty()) { ui.modal = { type: 'discard', back: ui.modal, route }; renderModal(); return; }
    if (ui.modal) { closeModal(); return; }
    rememberScroll();
    reactionPost = null;
    history.pushState({ route }, '', `#${route}`); ui.route = route;
    if (route === 'chat') data.messages.filter(m => m.author === 'role').forEach(m => m.read = true);
    if (route === 'feed') data.feedNew = false;
    render();
  }
  function rememberScroll() {
    const area = app.querySelector('.live-main');
    if (area) ui.scroll[ui.route] = area.scrollTop;
  }
  function openModal(modal, nested = false) {
    if (modal.draft && !modal.initial) modal.initial = JSON.stringify(modal.draft);
    if (!ui.modal && !nested) {
      previousFocus = document.activeElement;
      history.pushState({ prototypeModal: true, route: ui.route }, '', location.href);
    }
    ui.modal = modal; renderModal();
  }
  function closeModal(force = false) {
    if (!ui.modal || closingModal) return;
    if (!force && dirty()) { ui.modal = { type: 'discard', back: ui.modal }; renderModal(); return; }
    if (!force && ui.modal.back) { ui.modal = ui.modal.back; renderModal(); return; }
    closingModal = true; history.back();
  }
  function onPop() {
    if (ui.modal && !closingModal && dirty()) {
      history.pushState({ prototypeModal: true, route: ui.route }, '', `#${ui.route}`);
      ui.modal = { type: 'discard', back: ui.modal }; renderModal(); return;
    }
    const focus = previousFocus; ui.modal = null; closingModal = false;
    const route = routeName(); ui.route = routes.has(route) ? route : 'feed';
    if (ui.route === 'chat') data.messages.filter(m => m.author === 'role').forEach(m => m.read = true);
    render();
    if (focus?.isConnected) focus.focus();
    else app.querySelector('header button, .live-main')?.focus();
    const next = afterClose; afterClose = null; next?.();
  }
  function liveNav(active) {
    const unread = data.messages.filter(m => m.author === 'role' && m.status === 'sent' && !m.read).length;
    return `<nav class="bottom-nav live-nav" aria-label="主导航">${[['feed', 'Feed'], ['plan', 'Plan'], ['chat', 'Chat'], ['settings', 'Settings']].map(([key, label]) => button(`${svg(key)}<span>${label}</span>${key === 'chat' && unread && active !== 'chat' ? `<b class="unread-badge">${unread}</b>` : ''}${key === 'feed' && data.feedNew && active !== 'feed' ? '<i class="feed-new-dot"></i>' : ''}`, 'navigate', `data-route="${key}" aria-current="${active === key ? 'page' : 'false'}"`, `nav-item ${active === key ? 'active' : ''}`)).join('')}</nav>${home()}`;
  }
  function liveHeader() {
    if (ui.route === 'feed') return `<header class="feed-header">${brand()}<div>${iconButton('bookmark', '打开精选', 'featured')}${iconButton('plus', '发布动态', 'compose')}</div></header>`;
    if (ui.route === 'plan') return `<header class="plan-header">${brand()}</header>`;
    if (ui.route === 'settings') return `<header class="settings-heading">${brand()}</header>`;
    if (ui.route === 'chat') return `<header class="chat-header"><div><strong>李泽言</strong><small>${ui.offline ? '离线 · 查看已缓存内容' : '生活状态未更新'}</small></div>${button(svg('history'), 'navigate', 'data-route="history" aria-label="聊天记录"', 'icon-button')}</header>`;
    const titles = { personalization: '个性化', featured: '精选', memory: '记忆管理中心', growth: '成长记录', model: '文字模型', history: '聊天记录', about: '关于应用' };
    const back = ui.route === 'featured' ? 'feed' : ui.route === 'growth' ? 'memory' : ui.route === 'history' ? 'chat' : 'settings';
    return `<header class="page-header">${button(svg('back'), 'navigate', `data-route="${back}" aria-label="返回"`, 'icon-button')}<strong>${titles[ui.route]}</strong></header>`;
  }
  function comments(post) {
    if (!ui.expanded.has(post.id)) return '';
    const canReply = post.next === 'you' && post.turns.you < 2;
    return `<section class="inline-comments"><header><strong>评论</strong><small>${post.comments.length} 条</small>${button('收起', 'comments', `data-id="${post.id}"`)}</header>${post.comments.map(c => `<article class="inline-comment"><div class="avatar">${c.author === 'you' ? '你' : '言'}</div><div><header><strong>${c.author === 'you' ? '你' : '李泽言'}</strong>${c.author === 'you' ? iconButton('more', '管理我的评论', 'comment-menu', `data-post="${post.id}" data-id="${c.id}"`) : ''}</header><p>${multiline(c.text)}</p></div></article>`).join('')}${commentEditors.has(post.id) ? inlineResponse(post) : canReply ? button(post.turns.you ? '再回应一句…' : '写下回应…', 'comment-add', `data-id="${post.id}"`, 'inline-reply') : post.turns.you >= 2 && post.turns.role >= 2 ? button('去 Chat 继续聊', 'share-post', `data-id="${post.id}"`, 'inline-chat') : '<small class="waiting-reply">等待对方回应</small>'}</section>`;
  }
  function inlineResponse(post) {
    const draft = commentDrafts.get(post.id) || { text: '' };
    return `<form class="inline-response" data-post="${post.id}"><textarea aria-label="${draft.id ? '编辑评论' : '写下回应'}" placeholder="写下回应…" rows="2">${esc(draft.text)}</textarea>${draft.error ? `<p class="dialog-error" role="alert">${esc(draft.error)}</p>` : ''}<footer>${button('取消', 'comment-cancel', `data-id="${post.id}"`)}<button type="submit" ${draft.text.trim() ? '' : 'disabled'}>${draft.id ? '保存' : '发送'}</button></footer></form>`;
  }
  function reactionPicker(post) {
    return `<div class="reaction-anchor">${button(post.reactions.you === '❤️' ? companionIcon('heart', 'heart-active') : post.reactions.you || companionIcon('heart'), 'reactions', `data-id="${post.id}" aria-label="回应动态" aria-description="单击喜欢，长按选择表情" aria-pressed="${!!post.reactions.you}" aria-expanded="${reactionPost === post.id}"`, `icon-button ${post.reactions.you ? 'liked' : ''}`)}${reactionPost === post.id ? `<div class="reaction-popover" role="group" aria-label="表情回应"><div class="reaction-options">${['❤️', '😊', '😂', '😮', '😢', '👍'].map(emoji => button(emoji, 'react', `data-id="${post.id}" data-emoji="${emoji}" aria-label="回应 ${emoji}" aria-pressed="${post.reactions.you === emoji}"`)).join('')}</div>${post.reactions.you ? button('取消回应', 'react', `data-id="${post.id}" data-emoji=""`, 'reaction-remove') : ''}</div>` : ''}</div>`;
  }
  function renderPost(post) {
    const lastReply = post.comments.findLast(comment => comment.author === 'role');
    const preview = post.author === 'you' && lastReply && !ui.expanded.has(post.id) ? button(`<strong>李泽言</strong>${esc(lastReply.text)}`, 'comments', `data-id="${post.id}" aria-label="展开评论：${esc(lastReply.text)}"`, 'comment-preview live-comment-preview') : '';
    return `<article class="timeline-post ${post.author === 'you' ? 'own-post' : ''}" data-post-id="${post.id}">${post.special ? '<span class="page-bookmark" role="img" aria-label="已加入精选"></span>' : ''}<header><div class="avatar">${post.author === 'you' ? '你' : '言'}</div><strong>${post.author === 'you' ? '你' : '李泽言'}</strong><time>· ${timeLabel(post.time)}</time>${post.author === 'you' ? iconButton('more', '管理我的动态', 'post-menu', `data-id="${post.id}"`) : ''}</header><p class="post-body">${multiline(post.text)}</p><div class="post-actions">${post.author === 'you' ? `<span class="received-heart" aria-label="角色的表情回应">${post.reactions.role || companionIcon('heart')}</span>` : reactionPicker(post)}${iconButton('comment', '展开评论', 'comments', `data-id="${post.id}"`)}<small>${post.comments.length || ''}</small>${iconButton('send', '分享动态到 Chat', 'share-post', `data-id="${post.id}"`)}</div>${post.reactions.role ? `<div class="received-reaction">${post.reactions.role} 李泽言回应了</div>` : ''}${preview}${comments(post)}</article>`;
  }
  function feedBody(featured = false) {
    const posts = [...data.posts].sort((a, b) => new Date(b.time) - new Date(a.time)).filter(p => !featured || p.special).filter(p => !featured || ((!ui.featuredFrom || day(p.time) >= ui.featuredFrom) && (!ui.featuredTo || day(p.time) <= ui.featuredTo)));
    const pending = data.recommendations.filter(key => getPost(key) && !getPost(key).special);
    return `${featured ? `<div class="live-featured-tools">${button(ui.featuredFrom || ui.featuredTo ? `${ui.featuredFrom || '不限'} — ${ui.featuredTo || '不限'}` : '全部时间', 'featured-date', '', 'date-filter-button')}${pending.length ? button(`精选推荐 · ${pending.length} 条待确认`, 'recommend', '', 'recommend-button') : ''}</div>` : ''}${posts.length ? posts.map(renderPost).join('') : emptyBlock(featured ? '还没有符合条件的精选' : '还没有动态', featured ? '可以调整日期，或确认想留下的共同经历。' : '想分享的时候，写下第一条。')}`;
  }
  function planBody() {
    const visible = data.plans.filter(p => ui.filter === 'all' || p.done === (ui.filter === 'done'));
    return `<section class="plan-intro"><div class="plan-intro-heading"><h3>把「以后」写进生活。</h3>${iconButton('plus', '添加计划', 'plan-add')}</div><p>不赶进度，一起把想做的事慢慢完成。</p></section><div class="plan-filters">${[['all', '全部', data.plans.length], ['open', '未完成', data.plans.filter(p => !p.done).length], ['done', '已完成', data.plans.filter(p => p.done).length]].map(([key, text, count]) => button(`${text} · ${count}`, 'plan-filter', `data-filter="${key}" aria-pressed="${ui.filter === key}"`, ui.filter === key ? 'current' : '')).join('')}</div>${visible.length ? visible.map(p => `<article class="plan-card ${p.done ? 'is-done' : ''}"><header>${button(p.done ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 12 4 4 8-8"/></svg>' : '', 'plan-complete', `data-id="${p.id}" aria-label="${p.done ? '已完成' : '标记完成'}：${esc(p.title)}" ${p.done ? 'disabled' : ''}`, 'completion-circle')}<strong>${esc(p.title)}</strong></header>${p.description ? `<p>${esc(p.description)}</p>` : ''}${p.thoughts ? `<p class="thought-summary">心得「${esc(p.thoughts)}」</p>` : ''}<footer><span>${p.deadline ? `截止 ${esc(p.deadline)}` : '无截止日期'}</span>${button('查看计划 ›', 'plan-detail', `data-id="${p.id}"`)}</footer></article>`).join('') : emptyBlock('这里还没有计划')}`;
  }
  function memoryBody() {
    return `<section class="memory-intro"><h2>被记住的，<br />不只是发生过的事。</h2><p>你可以查看、纠正、修改或删除重要记忆。</p></section>${button('<strong>成长记录</strong><small>在共同经历中，看到细微的改变</small>' + companionIcon('right'), 'navigate', 'data-route="growth"', 'growth-entry')}<div class="memory-list-title"><strong>重要记忆</strong><span>${data.memories.length} 条</span>${iconButton('plus', '指定重要记忆', 'memory-add')}</div>${data.memories.length ? data.memories.map(m => button(`<header><small>${esc(m.category)}${m.pinned ? ' · 优先保留' : ''}</small>${companionIcon('right')}</header><h3>${esc(m.title)}</h3><p>${esc(m.body)}</p>${m.temporary ? `<small>临时偏好 · ${esc(m.temporary.from)} — ${esc(m.temporary.to)}</small>` : ''}`, 'memory-detail', `data-id="${m.id}"`, 'memory-card')).join('') : emptyBlock('还没有重要记忆')}`;
  }
  function personalizationBody() {
    const p = { ...data.profile, ...ui.personalDraft };
    const dateField = (key, title) => `<div class="profile-date-row"><span>${title}</span><input type="hidden" name="${key}" value="${esc(p[key])}" />${button(`<span>${esc(p[key] || '年 / 月 / 日')}</span>${svg('calendar')}`, 'profile-date', `data-field="${key}" aria-label="${title}"`)}</div>`;
    const avatar = (who, name) => `<label class="profile-person"><span class="profile-avatar"><span>${who === 'role' ? '言' : '你'}</span><img src="${esc(p[who + 'Avatar'])}" alt="${name}头像" onerror="this.hidden=true" /><i>＋</i></span><strong>${esc(name)}</strong><input type="file" data-avatar="${who}" aria-label="修改${who === 'role' ? '李泽言' : '用户'}头像" accept="image/png,image/jpeg,image/webp,image/gif" /></label>`;
    return `<form id="personal-form"><section class="profile-pair" aria-label="双人头像">${avatar('role', '李泽言')}${avatar('user', p.nickname || '你')}</section><p class="profile-upload-hint">修改头像 · 点击上方头像上传图片</p><section class="profile-fields"><label><span>昵称</span><input name="nickname" aria-label="昵称" maxlength="20" value="${esc(p.nickname)}" placeholder="你的昵称" required /></label>${dateField('anniversary', '纪念日')}<label><span>日常称呼</span><input name="address" aria-label="日常称呼" maxlength="20" value="${esc(p.address)}" placeholder="希望他怎样称呼你" /></label>${dateField('birthday', '生日')}</section><p class="profile-note">头像与资料仅保存在本次演示中，刷新后重置。</p></form>`;
  }
  function settingsBody() {
    return `<section class="brand-card"><h3>Only Us</h3><p>两个人的生活，有自己的秩序。</p><small>PRIVATE LIFE, SHARED WITH YOU</small></section><div class="settings-rows">${[['personalization', '个性化', '头像、昵称与属于彼此的日子', 'personalization'], ['memory', '记忆管理中心', '查看与纠正重要记忆', 'memory'], ['model', '文字模型', `当前：${data.model}`, 'model'], ['about', '关于应用', '了解 Only Us', 'about']].map(([route, title, sub, icon]) => button(`${svg(icon)}<div><strong>${title}</strong><small>${esc(sub)}</small></div>${companionIcon('right')}`, 'navigate', `data-route="${route}"`, 'settings-row')).join('')}</div><p class="live-settings-motto">在这里，日常被分享，重要的事被记住。</p>`;
  }
  function chatBody() {
    const visible = data.messages.slice(-ui.chatLimit);
    let priorDay = '';
    return `${data.messages.length > visible.length ? button('加载更早的消息', 'older', '', 'load-older') : ''}${visible.length ? visible.map(m => {
      const date = m.day !== priorDay ? `<time class="live-day" data-day="${m.day}">${chatDayLabel(m.day)}</time>` : ''; priorDay = m.day;
      return `${date}<article class="live-message ${m.author === 'you' ? 'outgoing' : 'incoming'}" data-message-id="${m.id}"><div class="avatar">${m.author === 'you' ? '你' : '言'}</div><div class="live-bubble ${m.status === 'streaming' ? 'is-streaming' : ''}" aria-busy="${m.status === 'streaming'}" tabindex="0" aria-label="${m.author === 'you' ? '你的' : '角色的'}消息" data-message="${m.id}">${m.quote ? `<div class="sent-quote"><small>引用 · ${m.quote.author === 'you' ? '你' : '李泽言'}</small><p>${multiline(m.quote.text)}</p></div>` : ''}${m.feedQuote ? `<div class="live-feed-quote"><small>来自 Feed · ${m.feedQuote.author === 'you' ? '你' : '李泽言'}</small><time>${timeLabel(m.feedQuote.time)}</time><p>${multiline(m.feedQuote.text)}</p></div>` : ''}${m.status === 'streaming' ? `<p class="stream-text">${multiline(m.text)}</p><i class="stream-cursor" aria-hidden="true"></i>` : m.text ? `<p>${multiline(m.text)}</p>` : ''}${m.author === 'role' && m.status === 'sent' ? `<span class="incoming-read">${m.read ? '已读' : '未读'}</span>` : m.status === 'sent' ? `<span class="outgoing-read">${m.read ? '已读' : '未读'}</span>` : ''}</div>${m.author === 'you' && m.status === 'pending' ? `<footer>${m.status === 'pending' ? `<span>待发送</span>${button('编辑', 'queue-edit', `data-id="${m.id}"`)}${button('取消', 'queue-cancel', `data-id="${m.id}"`)}` : `<span>${m.read ? '已读' : '未读'}</span>`}</footer>` : ''}</article>`;
    }).join('') : '<p class="live-chat-empty">想说的话，可以从这里开始。</p>'}${ui.generation === 'preview' ? '<div class="live-typing"><div class="avatar">言</div><span>正在回复……</span></div>' : ui.generation && ui.generation !== 'streaming' ? `<div class="live-reply-error">${ui.generation === 'retrying' ? '正在重新尝试回复…' : `回复未能生成 ${button('重试', 'reply-retry')}`}</div>` : ''}`;
  }
  function chatInput() {
    return `<section class="live-composer-wrap">${ui.quote ? `<div class="live-input-reference"><strong>引用 · ${ui.quote.author === 'you' ? '你' : '李泽言'}</strong>${button('取消', 'cancel-reference')}<p>${esc(ui.quote.text)}</p></div>` : ui.attachment ? `<div class="live-input-reference"><strong>来自 Feed · ${ui.attachment.author === 'you' ? '你' : '李泽言'}</strong>${button('取消', 'cancel-reference')}<p>${esc(ui.attachment.text)}</p></div>` : ''}<form id="chat-form" class="live-composer"><textarea id="chat-input" name="message" aria-label="聊天消息" placeholder="想说的话……" rows="1">${esc(ui.draft)}</textarea><button type="submit" aria-label="发送消息" ${ui.draft.trim() || ui.attachment ? '' : 'disabled'}>${svg('up')}</button></form></section>`;
  }
  const historyText = m => [m.text, m.quote?.text, m.feedQuote?.text].filter(Boolean).join(' · ');
  function historyMatches() {
    const query = historyQuery.trim().normalize('NFKC').toLocaleLowerCase();
    return data.messages.filter(m => m.status === 'sent' && (!historyDate || (m.day >= historyDate && m.day <= (historyDateEnd || historyDate))) && (!query || historyText(m).normalize('NFKC').toLocaleLowerCase().includes(query)));
  }
  function historyResults() {
    const messages = historyMatches().slice().reverse(); let prior = '';
    return `<div class="history-result-summary" role="status"><span>共 ${messages.length} 条记录</span>${historyDate || historyQuery ? button('重置筛选', 'history-reset') : ''}</div>${messages.map(m => {
      const date = m.day !== prior ? `<time class="history-result-day">${esc(m.day)}</time>` : ''; prior = m.day;
      return date + button(`<strong>${m.author === 'you' ? '你' : '李泽言'}</strong><p>${esc(historyText(m))}</p>`, 'history-message', `data-id="${m.id}"`, 'history-result');
    }).join('')}${!messages.length ? emptyBlock(data.messages.some(m => m.status === 'sent') ? '没有符合条件的记录' : '还没有聊天记录', ui.offline ? '离线时仅搜索本页已有记录。' : '') : ''}`;
  }
  function historyBody() {
    return `<div class="history-controls"><label class="history-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input type="search" id="history-keyword" aria-label="搜索聊天记录" placeholder="搜索关键词" value="${esc(historyQuery)}" /></label><div class="history-tools">${button(svg('calendar') + `<span>${esc(historyDate ? historyDate + (historyDateEnd ? ' — ' + historyDateEnd : '') : '全部日期')}</span>`, 'history-date')}${button('导出全部记录 · TXT', 'export', '', 'history-export')}</div></div><section id="history-results" aria-label="聊天记录搜索结果">${historyResults()}</section>`;
  }
  function historyFooter() {
    return `<div class="clear-history"><small>清空聊天记录后，长期记忆仍会保留。</small>${button('清空聊天记录', 'clear-chat', `${data.messages.some(m => m.status === 'sent') ? '' : 'disabled'}`)}</div>`;
  }
  function refreshHistoryResults() {
    const results = app.querySelector('#history-results'); if (!results) return;
    results.innerHTML = historyResults();
    const exportButton = app.querySelector('.history-export');
    exportButton.textContent = historyDate || historyQuery.trim() ? '导出筛选结果 · TXT' : '导出全部记录 · TXT';
    exportButton.disabled = !historyMatches().length;
  }
  function modelBody() {
    const template = document.createElement('template');
    template.innerHTML = model();
    const content = template.content.querySelector('.model-content');
    content.classList.add('live-model-content');
    content.querySelector('.model-kicker').innerHTML = '<span>当前选择</span><span>用量均为静态示例</span>';
    content.querySelector('.model-name').innerHTML = `<strong>${esc(data.model)}</strong>${button('切换模型', 'model-picker')}`;
    const connection = content.querySelector('.connected');
    connection.className = 'model-demo-note'; connection.textContent = '未连接真实模型';
    return content.outerHTML;
  }
  function body() {
    if (ui.route === 'feed' || ui.route === 'featured') return feedBody(ui.route === 'featured');
    if (ui.route === 'plan') return planBody();
    if (ui.route === 'memory') return memoryBody();
    if (ui.route === 'settings') return settingsBody();
    if (ui.route === 'personalization') return personalizationBody();
    if (ui.route === 'chat') return chatBody();
    if (ui.route === 'history') return historyBody();
    if (ui.route === 'growth') return `<section class="growth-timeline">${data.posts.filter(p => p.special).sort((a, b) => new Date(b.time) - new Date(a.time)).map(p => `<article><time>${timeLabel(p.time)}</time><h3>${p.id === 'dinner' ? '第一次一起做晚餐' : '共同经历'}</h3><p>${multiline(p.text)}</p></article>`).join('') || emptyBlock('还没有共同经历记录')}</section>`;
    if (ui.route === 'about') return staticVariant(aboutScreen(), root => { root.querySelector('.status').remove(); root.querySelector('.page-header').remove(); root.querySelector('.home-indicator').remove(); }).replace(/^<div[^>]*>|<\/div>$/g, '');
    if (ui.route === 'model') return modelBody();
    return '';
  }
  function render(chatMode = '') {
    const primary = ['feed', 'plan', 'chat', 'settings'].includes(ui.route);
    const oldScroll = ui.scroll[ui.route] || 0;
    app.className = `phone live-phone live-${ui.route} ${primary ? '' : 'subpage'}`;
    app.innerHTML = `<div class="live-base">${status()}${liveHeader()}${ui.route === 'chat' && ui.offline ? '<div class="live-network">当前离线，联网后按顺序发送</div>' : ''}<main class="live-main" tabindex="-1">${body()}</main>${ui.route === 'chat' ? chatInput() : ui.route === 'history' ? historyFooter() : ui.route === 'personalization' ? '<footer class="profile-save-footer"><button class="profile-save solid-action" type="submit" form="personal-form">保存</button></footer>' : ''}${primary ? liveNav(ui.route) : home()}</div><div id="modal-host"></div><div id="notification-host"></div>`;
    app.querySelectorAll('.avatar').forEach(el => { const who = el.textContent.trim() === '你' ? 'user' : 'role'; el.innerHTML = `<img src="${esc(data.profile[who + 'Avatar'])}" alt="" onerror="this.hidden=true" /><span>${who === 'user' ? '你' : '言'}</span>`; });
    const area = app.querySelector('.live-main');
    area.scrollTop = oldScroll;
    if (ui.route === 'chat') {
      if (jumpMessage) { const target = area.querySelector(`[data-message-id="${jumpMessage}"]`); target?.scrollIntoView({ block: 'center' }); target?.classList.add('located-message'); target?.querySelector('.live-bubble')?.focus({ preventScroll: true }); jumpMessage = null; }
      else if (ui.jump) { area.querySelector(`[data-day="${ui.jump}"]`)?.scrollIntoView({ block: 'start' }); ui.jump = null; }
      else if (chatMode === 'bottom' || (chatMode !== 'preserve' && !oldScroll)) area.scrollTop = area.scrollHeight;
    }
    area.addEventListener('scroll', () => { ui.scroll[ui.route] = area.scrollTop; }, { passive: true });
    renderModal(); refreshHistoryResults(); renderNotification();
  }

  function renderNotification() {
    const host = app.querySelector('#notification-host'); if (!host) return;
    const notice = ui.notification, message = notice && data.messages.find(m => m.id === notice.id);
    host.inert = !!ui.modal;
    host.innerHTML = message ? `<aside class="live-notification" aria-label="消息通知演示"><button type="button" class="notification-open" data-action="notification-open" data-id="${message.id}" aria-label="查看通知消息"><small>Only Us · ${notice.kind}通知示例</small><strong>李泽言</strong><p>${multiline(message.text)}</p></button>${button('×', 'notification-dismiss', 'aria-label="关闭通知示例"', 'notification-dismiss')}</aside>` : '';
  }
  function formModal(type, draft, extra = {}) { openModal({ type, draft, ...extra }); }
  function editComment(postId, commentId = null) {
    rememberScroll(); ui.expanded.add(postId); commentEditors.add(postId);
    if (commentId) commentDrafts.set(postId, { id: commentId, text: getPost(postId).comments.find(c => c.id === commentId).text });
    else if (!commentDrafts.has(postId) || commentDrafts.get(postId).id) commentDrafts.set(postId, { text: '' });
    render();
    const field = app.querySelector(`[data-post-id="${postId}"] .inline-response textarea`);
    field?.focus({ preventScroll: true }); field?.closest('form').scrollIntoView({ block: 'nearest' });
  }
  function submitComment(form) {
    const postId = form.dataset.post, post = getPost(postId), draft = commentDrafts.get(postId);
    if (!draft?.text.trim() || !post) return;
    rememberScroll();
    if (ui.failSave) {
      ui.failSave = false; document.getElementById('demo-save-fail').checked = false;
      draft.error = '未能保存，请重试'; render(); return;
    }
    if (draft.id) {
      const comment = post.comments.find(c => c.id === draft.id && c.author === 'you');
      if (!comment) return; comment.text = draft.text.trim();
    } else {
      if (post.next !== 'you' || post.turns.you >= 2) return;
      post.comments.push({ id: id('comment'), author: 'you', text: draft.text.trim() }); post.turns.you++; post.next = 'role';
    }
    commentEditors.delete(postId); commentDrafts.delete(postId); render();
  }
  function calendar(target, range = false, back = null) {
    const from = target === 'plan' ? back.draft.deadline : target === 'temporary' ? back.draft.from : target === 'featured' ? ui.featuredFrom : target === 'history' ? historyDate : '';
    const to = target === 'temporary' ? back.draft.to : target === 'featured' ? ui.featuredTo : target === 'history' ? historyDateEnd : '';
    if (target === 'history') range = true;
    const initial = from || day();
    openModal({ type: 'calendar', target, range, from: from || '', to: to || (range ? from : '') || '', month: initial.slice(0, 7), back, selectingEnd: false }, !!back);
  }
  function calendarHTML(m) {
    const [year, month] = m.month.split('-').map(Number);
    const offset = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
    const total = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const cells = 42;
    const grid = Array.from({ length: cells }, (_, i) => {
      const n = i - offset + 1;
      if (n < 1 || n > total) return '<span></span>';
      const d = `${m.month}-${String(n).padStart(2, '0')}`;
      return button(`<span>${n}</span>`, 'calendar-day', `data-date="${d}" aria-label="${d}" aria-pressed="${d === m.from || d === m.to}"`, `calendar-day ${d === m.from || d === m.to ? 'selected-day' : m.range && d > m.from && d < m.to ? 'in-range' : ''} ${m.range && m.to && d >= m.from && d <= m.to ? 'range-selected' : ''} ${m.range && d === m.from ? 'range-start' : ''} ${m.range && d === m.to ? 'range-end' : ''} ${i % 7 === 0 || n === 1 ? 'range-row-start' : ''} ${i % 7 === 6 || n === total ? 'range-row-end' : ''}`);
    }).join('');
    const titles = { plan: '选择截止日期', featured: '筛选日期范围', history: '筛选聊天日期', temporary: '选择适用日期' };

    return `${dialogHeader(titles[m.target])}<div class="calendar-month">${button('&lt;', 'month', 'data-step="-1" aria-label="上个月"' + (year === 1900 && month === 1 ? ' disabled' : ''))}${button(`${year}年${month}月`, 'month-picker', 'aria-label="选择年份和月份"', 'month-title')}${button('&gt;', 'month', 'data-step="1" aria-label="下个月"' + (year === 2100 && month === 12 ? ' disabled' : ''))}</div><div class="weekdays">${['一', '二', '三', '四', '五', '六', '日'].map(d => `<span>${d}</span>`).join('')}</div><div class="calendar-grid">${grid}</div><footer class="dialog-actions">${button(m.target === 'plan' ? '不设置' : '重置', 'calendar-reset')}${button(m.target === 'history' ? '查看记录' : '确定日期', 'calendar-apply', (!m.from || (m.range && !m.to)) && (m.target !== 'featured' || m.from) ? 'disabled' : '', 'solid-action')}</footer>`;
  }
  const wheelDays = m => new Date(Date.UTC(m.year, m.month, 0)).getUTCDate();
  const wheelOption = (part, n, value) => `<button type="button" role="option" tabindex="-1" data-action="wheel-select" data-part="${part}" data-value="${n}" aria-selected="${n === value}">${n}${{year: '年', month: '月', day: '日'}[part]}</button>`;
  function monthPickerHTML(m) {
    const full = m.type === 'date-picker';
    const column = (part, count, base) => `<div class="month-wheel" data-wheel="${part}" role="listbox" aria-label="${{year:'年份',month:'月份',day:'日期'}[part]}" tabindex="0">${Array.from({ length: count }, (_, i) => wheelOption(part, base + i, m[part])).join('')}</div>`;
    return `${dialogHeader(full ? (m.field === 'birthday' ? '选择生日' : '选择纪念日') : '选择年月')}<div class="month-wheels ${full ? 'date-wheels' : ''}">${column('year', 201, 1900)}${column('month', 12, 1)}${full ? column('day', wheelDays(m), 1) : ''}</div><footer class="dialog-actions">${button(full ? '不设置' : '取消', full ? 'date-clear' : 'modal-close')}${button('确定', full ? 'date-apply' : 'month-apply', '', 'solid-action')}</footer>`;
  }
  function initMonthWheels(host) {
    if (!['month-picker', 'date-picker'].includes(ui.modal?.type)) return;
    const m = ui.modal;
    const limit = part => part === 'year' ? 2100 : part === 'month' ? 12 : wheelDays(m);
    host.querySelectorAll('[data-wheel]').forEach(wheel => {
      const part = wheel.dataset.wheel, base = part === 'year' ? 1900 : 1;
      wheel.scrollTop = (m[part] - base) * 40;
      wheel.addEventListener('scroll', () => {
        m[part] = Math.min(limit(part), Math.max(base, base + Math.round(wheel.scrollTop / 40)));
        wheel.querySelectorAll('[role="option"]').forEach(option => option.setAttribute('aria-selected', String(Number(option.dataset.value) === m[part])));
        if (m.type === 'date-picker' && part !== 'day') {
          const days = wheelDays(m), dayWheel = host.querySelector('[data-wheel="day"]');
          m.day = Math.min(m.day, days);
          if (dayWheel.children.length !== days) {
            dayWheel.innerHTML = Array.from({ length: days }, (_, i) => wheelOption('day', i + 1, m.day)).join('');
            dayWheel.scrollTop = (m.day - 1) * 40;
          }
        }
      }, { passive: true });
      wheel.addEventListener('keydown', event => {
        const step = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[event.key];
        if (!step && !['Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const value = event.key === 'Home' ? base : event.key === 'End' ? limit(part) : m[part] + step;
        wheel.scrollTop = (Math.max(base, Math.min(limit(part), value)) - base) * 40;
      });
    });
  }
  function dialogHeader(title) { return `<header class="panel-heading"><h3 id="dialog-title">${title}</h3>${button('关闭', 'modal-close', 'aria-label="关闭浮窗"')}</header>`; }
  function modalHTML(m) {
    if (m.type === 'memory-source') {
      const messages = data.messages.filter(msg => msg.status === 'sent').slice(-20).reverse();
      return `${dialogHeader('指定重要记忆')}<p class="form-context">选择聊天内容，编辑确认后记住。</p><div class="memory-source-list">${messages.map(msg => { const saved = data.memories.some(memory => memory.sourceMessageId === msg.id); return button(`<small>${msg.author === 'you' ? '你' : '李泽言'} · ${msg.day}${saved ? ' · 已记住' : ''}</small><p>${multiline(historyText(msg))}</p>`, 'memory-from-message', `data-id="${msg.id}" ${saved ? 'disabled' : ''}`, 'memory-source-item'); }).join('') || '<p>还没有可选择的聊天记录。</p>'}</div>${button('直接填写', 'memory-write', '', 'text-action')}`;
    }
    if (m.type === 'calendar') return calendarHTML(m);
    if (m.type === 'month-picker' || m.type === 'date-picker') return monthPickerHTML(m);
    if (m.type === 'post-menu' || m.type === 'comment-menu') return `${dialogHeader('管理我的内容')}<div class="live-menu-actions">${button('编辑', m.type === 'post-menu' ? 'post-edit' : 'comment-edit', `data-id="${m.id}" data-post="${m.post || ''}"`)}${button('删除', m.type === 'post-menu' ? 'post-delete' : 'comment-delete', `data-id="${m.id}" data-post="${m.post || ''}"`, 'danger')}</div>`;
    if (m.type === 'message-menu') return `${dialogHeader('消息')}<div class="live-menu-actions">${button('复制', 'copy-message', `data-id="${m.id}"`)}${button('引用', 'quote-message', `data-id="${m.id}"`)}</div>`;
    if (m.type === 'confirm' && m.kind === 'plan') return `<header class="panel-heading"><h3 id="dialog-title">${esc(m.title)}</h3></header><footer class="dialog-actions">${button('取消', 'modal-close', '', 'cancel-action')}${button('删除', 'confirm-action', '', 'solid-action')}</footer>`;
    if (m.type === 'confirm') return `${dialogHeader(m.title)}<footer class="dialog-actions">${button('取消', 'modal-close')}${button(m.label || '删除', 'confirm-action', '', 'solid-action')}</footer>`;
    if (m.type === 'discard') return `${dialogHeader('放弃未保存内容？')}<footer class="dialog-actions">${button('继续编辑', 'discard-cancel')}${button('放弃', 'discard-confirm', '', 'solid-action')}</footer>`;
    if (m.type === 'model-picker') return `${dialogHeader('选择模型')}${m.failed ? `<p class="dialog-error">暂时无法获取模型列表</p>${button('重试', 'model-retry')}` : ['模型 A', '模型 B'].map(name => button(`<span>${name}</span><i class="radio ${data.model === name ? 'chosen' : ''}"></i>`, 'model-select', `data-model="${name}" aria-pressed="${data.model === name}"`, 'model-option')).join('')}`;
    if (m.type === 'recommend') {
      const post = getPost(data.recommendations[0]);
      return post ? `${dialogHeader('精选推荐')}<div class="recommend-preview"><strong>${post.author === 'you' ? '你' : '李泽言'}</strong><p>${multiline(post.text)}</p></div><footer class="dialog-actions">${button('暂不加入', 'recommend-skip', `data-id="${post.id}"`)}${button('加入精选', 'recommend-accept', `data-id="${post.id}"`, 'solid-action')}</footer>` : `${dialogHeader('精选推荐')}<p>没有待确认推荐</p>`;
    }
    if (m.type === 'plan-detail') {
      const p = getPlan(m.id);
      return `<header class="panel-heading"><div class="plan-status-heading"><h3 id="dialog-title">${p.done ? '已完成' : '未完成'}</h3>${iconButton('trash', '删除计划', 'plan-delete', `data-id="${p.id}"`)}</div>${button('关闭', 'modal-close', 'aria-label="关闭浮窗"')}</header><div class="plan-detail-title-row"><h3 class="detail-title">${esc(p.title)}</h3>${iconButton('edit', '编辑计划', 'plan-edit', `data-id="${p.id}"`)}</div><p>${esc(p.description)}</p><p class="detail-date">${p.deadline ? `截止 ${esc(p.deadline)}` : '无截止日期'}</p><div class="thoughts-title"><strong>心得</strong>${button(p.thoughts ? '编辑' : '记录心得', 'thought-edit', `data-id="${p.id}"`)}</div><p class="detail-body">${multiline(p.thoughts || '暂无心得')}</p>${button(p.done ? '标记为未完成' : '标记为已完成', p.done ? 'plan-reopen' : 'plan-complete', `data-id="${p.id}"`, 'wide-action')}`;
    }
    if (m.type === 'memory-detail') {
      const memory = getMemory(m.id);
      return `${dialogHeader(memory.category)}<h3 class="detail-title">${esc(memory.title)}</h3><p class="detail-body">${multiline(memory.body)}</p>${memory.temporary ? `<div class="temporary-preview"><strong>临时偏好</strong><p>${esc(memory.temporary.text)}</p><small>${esc(memory.temporary.from)} — ${esc(memory.temporary.to)}</small></div>` : ''}<footer class="dialog-actions">${button('删除', 'memory-delete', `data-id="${memory.id}"`, 'danger')}${button('修改／纠正', 'memory-edit', `data-id="${memory.id}"`, 'solid-action')}</footer>`;
    }
    if (m.type === 'conflict') {
      const memory = getMemory('m1');
      return `${dialogHeader('确认这项偏好')}<small>原记忆</small><p>${esc(memory.body)}</p><hr /><small>待确认</small><p>现在喝咖啡会加一勺糖</p>${button('只是这段时间', 'temporary-edit', '', 'text-action')}<footer class="dialog-actions">${button('保留原记忆', 'modal-close')}${button('更新当前偏好', 'conflict-permanent', '', 'solid-action')}</footer>`;
    }
    if (m.draft) {
      const d = m.draft;
      const titles = { 'post-form': m.id ? '编辑动态' : '写一条动态', 'comment-form': m.id ? '编辑评论' : '写下回应', 'plan-form': m.id ? '编辑计划' : '添加共同计划', 'thought-form': '记录心得', 'memory-create': '确认重要记忆', 'memory-form': '修改记忆', 'temporary-form': '暂时偏好', 'queue-form': '编辑待发消息' };
      return `${dialogHeader(titles[m.type])}<form id="modal-form">${m.type === 'memory-create' && m.sourceMessageId ? '<p class="form-context">来自 Chat · 请确认要长期记住的内容</p>' : ''}${'title' in d ? `<label>${m.type === 'plan-form' ? '计划名称' : '记忆标题'}<input name="title" value="${esc(d.title)}" autocomplete="off" required /></label>` : ''}${m.type === 'thought-form' ? `<p class="form-context">${esc(getPlan(m.id).title)}</p>` : ''}<label>${m.type === 'plan-form' ? '补充说明' : '内容'}<textarea name="text" rows="4" ${m.type === 'plan-form' ? '' : 'required'}>${esc(d.text)}</textarea></label>${m.type === 'plan-form' ? button(`<span>截止日期（选填）</span><strong>${esc(d.deadline || '不设置')}</strong>`, 'form-date', '', 'form-date') : ''}${m.type === 'temporary-form' ? button(`<span>适用日期</span><strong>${esc(d.from || '开始日期')} — ${esc(d.to || '结束日期')}</strong>`, 'temporary-date', '', 'form-date') : ''}${m.error ? `<p class="dialog-error" role="alert">${esc(m.error)}</p>` : ''}<footer class="dialog-actions">${m.type === 'post-form' ? '<small>发布后双方可见</small>' : '<span></span>'}<button type="submit" class="solid-action">${m.type === 'post-form' && !m.id ? '发布' : m.type === 'comment-form' && !m.id ? '发送' : m.type === 'memory-create' ? '确认保存' : '保存'}</button></footer></form>`;
    }
    return dialogHeader('提示');
  }
  function renderModal() {
    const host = document.getElementById('modal-host');
    const base = app.querySelector('.live-base');
    base.inert = !!ui.modal;
    const notice = app.querySelector('#notification-host'); if (notice) notice.inert = !!ui.modal;
    app.querySelectorAll('.live-bubble.selected').forEach(el => el.classList.remove('selected'));
    if (!ui.modal) { host.innerHTML = ''; return; }
    const underlay = ui.modal.type === 'month-picker' ? `<section class="live-dialog floating calendar-dialog calendar-underlay" inert aria-hidden="true">${calendarHTML(ui.modal.back).replace('id="dialog-title"', 'id="calendar-underlay-title"')}</section>` : '';
    host.innerHTML = `${underlay}<div class="live-modal-scrim" data-action="modal-close"></div><section class="live-dialog floating ${ui.modal.type === 'confirm' && ui.modal.kind === 'plan' ? 'plan-delete-confirm' : ui.modal.type === 'calendar' ? 'calendar-dialog' : ['month-picker', 'date-picker'].includes(ui.modal.type) ? 'month-picker-dialog' : ''}" role="dialog" aria-modal="true" aria-labelledby="dialog-title" tabindex="-1">${modalHTML(ui.modal)}</section>`;
    if (ui.modal.type === 'message-menu') {
      const bubble = app.querySelector(`[data-message="${ui.modal.id}"]`);
      const dialog = host.querySelector('.live-dialog');
      bubble?.classList.add('selected');
      if (bubble) {
        dialog.classList.add('bubble-menu');
        const anchor = bubble.getBoundingClientRect(), frame = host.getBoundingClientRect();
        const height = dialog.getBoundingClientRect().height;
        dialog.style.left = `${Math.max(12, Math.min(anchor.left - frame.left, frame.width - 164))}px`;
        dialog.style.top = `${Math.max(8, Math.min(anchor.top - frame.top - height - 8, frame.height - height - 8))}px`;
      }
    }
    validateForm();
    initMonthWheels(host);
    requestAnimationFrame(() => host.querySelector('[role="dialog"] input,[role="dialog"] textarea,[role="dialog"] button')?.focus({ preventScroll: true }));
  }
  function validateForm() {
    const form = document.getElementById('modal-form');
    if (!form || !ui.modal?.draft) return;
    const d = ui.modal.draft;
    form.querySelector('[type="submit"]').disabled = !('title' in d ? d.title.trim() : true) || !(ui.modal.type === 'plan-form' || d.text.trim()) || (ui.modal.type === 'temporary-form' && (!d.from || !d.to));
  }
  function submitModal() {
    const m = ui.modal, d = m?.draft;
    if (closingModal || !d || document.querySelector('#modal-form [type="submit"]').disabled || !canSave()) return;
    if (m.type === 'post-form') {
      if (m.id) { const post = getPost(m.id); if (post?.author !== 'you') return; post.text = d.text.trim(); }
      else { data.posts.unshift({ id: id('post'), author: 'you', time: new Date().toISOString(), text: d.text.trim(), comments: [], reactions: {}, special: false, turns: { you: 0, role: 0 }, next: 'role' }); }
    }
    if (m.type === 'comment-form') {
      const post = getPost(m.post);
      if (m.id) { const c = post.comments.find(c => c.id === m.id); if (c?.author !== 'you') return; c.text = d.text.trim(); }
      else { if (post.next !== 'you' || post.turns.you >= 2) return; post.comments.push({ id: id('comment'), author: 'you', text: d.text.trim() }); post.turns.you++; post.next = 'role'; }
    }
    if (m.type === 'plan-form') {
      const fields = { title: d.title.trim(), description: d.text.trim(), deadline: d.deadline };
      if (m.id) Object.assign(getPlan(m.id), fields);
      else data.plans.unshift({ id: id('plan'), ...fields, thoughts: '', done: false });
    }
    if (m.type === 'thought-form') getPlan(m.id).thoughts = d.text.trim();
    if (m.type === 'memory-create') { if (!m.sourceMessageId || !data.memories.some(memory => memory.sourceMessageId === m.sourceMessageId)) data.memories.unshift({ id: id('memory'), category: '用户指定', pinned: true, title: d.title.trim(), body: d.text.trim(), sourceMessageId: m.sourceMessageId || null, history: [] }); }
    if (m.type === 'memory-form') { const memory = getMemory(m.id); memory.history.push({ title: memory.title, body: memory.body }); memory.title = d.title.trim(); memory.body = d.text.trim(); }
    if (m.type === 'temporary-form') getMemory('m1').temporary = { text: d.text.trim(), from: d.from, to: d.to };
    if (m.type === 'queue-form') { const message = data.messages.find(msg => msg.id === m.id); if (message?.status !== 'pending') return; message.text = d.text.trim(); }
    closeModal(true); toast('已保存到本页示例');
  }
  function confirmAction() {
    const m = ui.modal;
    if (closingModal || !canSave()) return;
    if (m.kind === 'post') {
      if (getPost(m.id)?.author !== 'you') return;
      data.posts = data.posts.filter(p => p.id !== m.id); data.memories = data.memories.filter(mem => mem.postId !== m.id); data.recommendations = data.recommendations.filter(key => key !== m.id);
    }
    if (m.kind === 'comment') { const p = getPost(m.post); p.comments = p.comments.filter(c => c.id !== m.id || c.author !== 'you'); }
    if (m.kind === 'plan') data.plans = data.plans.filter(plan => plan.id !== m.id);
    if (m.kind === 'memory') data.memories = data.memories.filter(mem => mem.id !== m.id);
    if (m.kind === 'chat') { data.messages = data.messages.filter(msg => msg.status === 'pending'); ui.generation = null; ui.notification = null; stopStream(); clearTimeout(generationTimer); ui.chatLimit = 10; }
    closeModal(true); toast('已更新本页示例');
  }
  function sendChat() {
    if (!ui.draft.trim() && !ui.attachment) return;
    if (ui.generation === 'preview') ui.generation = null;
    data.messages.push({ id: id('msg'), author: 'you', text: ui.draft.trim(), quote: ui.quote ? { ...ui.quote } : null, feedQuote: ui.attachment ? { ...ui.attachment } : null, day: day(), read: false, status: ui.offline ? 'pending' : 'sent' });
    if (streamRun && !ui.offline) streamRun.queued.push(data.messages.at(-1).id);
    ui.draft = ''; ui.quote = null; ui.attachment = null; render('bottom'); app.querySelector('#chat-input').focus();
  }
  function stopStream() {
    clearTimeout(streamTimer); streamTimer = null; streamRun = null;
  }
  function startStream(text = '书单慢慢整理，不用着急。\n先把饭吃好，等你收拾好了，我们再一起出门。', queued = []) {
    if (streamRun) { toast('示例回复正在生成，可以继续发送消息'); return; }
    if (ui.offline) { toast('当前离线，联网后再演示流式回复'); return; }
    clearTimeout(generationTimer);
    const message = { id: id('stream'), author: 'role', text: '', day: day(), read: ui.route === 'chat', status: 'streaming' };
    const run = { message, chars: Array.from(text), offset: 0, queued };
    streamRun = run; ui.generation = 'streaming'; data.messages.push(message);
    const area = ui.route === 'chat' ? app.querySelector('.live-main') : null;
    const follow = area && area.scrollHeight - area.clientHeight - area.scrollTop < 50;
    if (ui.route === 'chat') {
      const input = app.querySelector('#chat-input');
      const focused = document.activeElement === input, selection = [input?.selectionStart, input?.selectionEnd];
      rememberScroll(); render(follow ? 'bottom' : 'preserve');
      if (focused) { const field = app.querySelector('#chat-input'); field.focus({ preventScroll: true }); field.setSelectionRange(...selection); }
    }
    function tick() {
      if (streamRun !== run) return;
      if (ui.offline) { streamTimer = setTimeout(tick, 160); return; }
      const area = ui.route === 'chat' ? app.querySelector('.live-main') : null;
      const follow = area && area.scrollHeight - area.clientHeight - area.scrollTop < 50;
      run.offset = Math.min(run.chars.length, run.offset + 1);
      message.text = run.chars.slice(0, run.offset).join('');
      const bubble = area?.querySelector(`[data-message="${message.id}"]`);
      const paragraph = bubble?.querySelector('.stream-text');
      if (paragraph) paragraph.textContent = message.text;
      if (follow) { area.scrollTop = area.scrollHeight; ui.scroll.chat = area.scrollTop; }
      if (run.offset < run.chars.length) { streamTimer = setTimeout(tick, 65); return; }
      message.status = 'sent'; message.read = ui.route === 'chat';
      if (bubble) {
        bubble.classList.remove('is-streaming'); bubble.setAttribute('aria-busy', 'false');
        bubble.querySelector('.stream-cursor')?.remove();
        const read = document.createElement('span'); read.className = 'incoming-read'; read.textContent = message.read ? '已读' : '未读'; bubble.append(read);
      }
      const next = run.queued.filter(key => data.messages.some(m => m.id === key && m.status === 'sent'));
      stopStream(); ui.generation = null; refreshHistoryResults();
      if (ui.route !== 'chat') {
        const nav = app.querySelector('.live-nav');
        if (nav) nav.outerHTML = liveNav(ui.route).replace(home(), '');
      }
      if (next.length) startStream('刚才补充的消息我也看到了。先把这件事说完，接着听你说。');
    }
    streamTimer = setTimeout(tick, 300);
  }
  function exportTXT() {
    const messages = ui.route === 'history' ? historyMatches() : data.messages.filter(m => m.status === 'sent');
    if (!messages.length) return;
    const text = 'Only Us · 本地交互示例\n\n' + messages.map(m => `${m.day} ${m.author === 'you' ? '你' : '李泽言'}\n${m.quote ? `引用：${m.quote.text}\n` : ''}${m.feedQuote ? `来自 Feed：${m.feedQuote.text}\n` : ''}${m.text}`).join('\n\n');
    const blob = new Blob(['\ufeff', text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = 'OnlyUs-本地示例聊天.txt'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('已导出本页示例 TXT');
  }

  async function act(action, element) {
    if (closingModal) return;
    const key = element.dataset.id;
    if (action === 'navigate') return navigate(element.dataset.route);
    if (action === 'featured') return navigate('featured');
    if (action === 'compose') return formModal('post-form', { text: '' });
    if (action === 'modal-close') return closeModal();
    if (action === 'discard-cancel') { ui.modal = ui.modal.back; renderModal(); return; }
    if (action === 'discard-confirm') { const route = ui.modal.route; if (route) afterClose = () => navigate(route); closeModal(true); return; }
    if (action === 'post-menu') { ui.activePost = key; return openModal({ type: action, id: key }); }
    if (action === 'comment-menu') return openModal({ type: action, id: key, post: element.dataset.post });
    if (action === 'post-edit') return openModal({ type: 'post-form', id: key, draft: { text: getPost(key).text } }, true);
    if (action === 'post-delete') return openModal({ type: 'confirm', kind: 'post', id: key, title: getPost(key).special ? '删除这条共同经历？' : '删除这条动态？' }, true);
    if (action === 'comments') { rememberScroll(); ui.activePost = key; ui.expanded.has(key) ? ui.expanded.delete(key) : ui.expanded.add(key); render(); return; }
    if (action === 'comment-add') return editComment(key);
    if (action === 'comment-cancel') { rememberScroll(); commentEditors.delete(key); render(); return; }
    if (action === 'comment-edit') { const post = element.dataset.post; afterClose = () => editComment(post, key); closeModal(true); return; }
    if (action === 'comment-delete') return openModal({ type: 'confirm', kind: 'comment', post: element.dataset.post, id: key, title: '删除这条评论？' }, true);
    if (action === 'reactions') {
      const post = getPost(key); if (post?.author !== 'role') return;
      if (longHeartClick?.id === key && performance.now() < longHeartClick.until) { longHeartClick = null; return; }
      ui.activePost = key; post.reactions.you = post.reactions.you ? '' : '❤️';
      rememberScroll(); reactionPost = null; render(); return;
    }
    if (action === 'react') { const p = getPost(key); if (p.author !== 'role') return; const emoji = element.dataset.emoji; p.reactions.you = p.reactions.you === emoji ? '' : emoji; rememberScroll(); reactionPost = null; render(); app.querySelector(`[data-post-id="${key}"] [data-action="reactions"]`)?.focus({ preventScroll: true }); return; }
    if (action === 'share-post') { const p = getPost(key); ui.attachment = { id: p.id, author: p.author, text: p.text, time: p.time }; ui.quote = null; ui.activePost = key; navigate('chat'); return; }
    if (action === 'plan-add') return formModal('plan-form', { title: '', text: '', deadline: '' });
    if (action === 'plan-filter') { rememberScroll(); ui.filter = element.dataset.filter; render(); return; }
    if (action === 'plan-edit') { const p = getPlan(key); return openModal({ type: 'plan-form', id: key, draft: { title: p.title, text: p.description, deadline: p.deadline }, back: ui.modal }, true); }
    if (action === 'plan-delete') return openModal({ type: 'confirm', kind: 'plan', id: key, title: '删除这条计划？', label: '删除', back: ui.modal }, true);
    if (action === 'plan-detail') return openModal({ type: action, id: key });
    if (action === 'plan-complete' || action === 'plan-reopen') { getPlan(key).done = action === 'plan-complete'; rememberScroll(); render(); return; }
    if (action === 'thought-edit') return openModal({ type: 'thought-form', id: key, draft: { text: getPlan(key).thoughts } }, true);
    if (action === 'form-date') return calendar('plan', false, ui.modal);
    if (action === 'featured-date') return calendar('featured', true);
    if (action === 'history-date') return calendar('history');
    if (action === 'notification-dismiss') { ui.notification = null; renderNotification(); return; }
    if (action === 'notification-open') {
      const index = data.messages.findIndex(m => m.id === key); ui.notification = null;
      if (index < 0) { renderNotification(); toast('这条消息已不在聊天记录中'); return; }
      ui.chatLimit = Math.max(10, data.messages.length - index); jumpMessage = key; navigate('chat'); return;
    }
    if (action === 'memory-add') return openModal({ type: 'memory-source' });
    if (action === 'memory-write' || action === 'memory-from-message') {
      const msg = action === 'memory-from-message' ? data.messages.find(m => m.id === key && m.status === 'sent') : null;
      if (action === 'memory-from-message' && (!msg || data.memories.some(memory => memory.sourceMessageId === key))) return;
      const text = msg ? historyText(msg) : '';
      return openModal({ type: 'memory-create', sourceMessageId: msg?.id, draft: { title: Array.from(text).slice(0, 16).join(''), text }, back: ui.modal }, true);
    }
    if (action === 'memory-detail') return openModal({ type: action, id: key });
    if (action === 'memory-edit') return openModal({ type: 'memory-form', id: key, draft: { title: getMemory(key).title, text: getMemory(key).body } }, true);
    if (action === 'memory-delete') return openModal({ type: 'confirm', kind: 'memory', id: key, title: '删除这条记忆？' }, true);
    if (action === 'temporary-edit') return openModal({ type: 'temporary-form', draft: { text: '现在喝咖啡会加一勺糖', from: day(), to: day() } }, true);
    if (action === 'temporary-date') return calendar('temporary', true, ui.modal);
    if (action === 'conflict-permanent') { const memory = getMemory('m1'); memory.history.push({ title: memory.title, body: memory.body }); memory.title = '咖啡里加一勺糖'; memory.body = '现在喝咖啡会加一勺糖。'; closeModal(true); return; }
    if (action === 'confirm-action') return confirmAction();
    if (action === 'recommend') return openModal({ type: action });
    if (action === 'recommend-accept' || action === 'recommend-skip') {
      if (action === 'recommend-accept') getPost(key).special = true;
      data.recommendations = data.recommendations.filter(item => item !== key); closeModal(true); return;
    }
    if (action === 'model-picker') { const failed = ui.failModels; ui.failModels = false; return openModal({ type: action, failed }); }
    if (action === 'model-retry') { ui.modal.failed = false; renderModal(); return; }
    if (action === 'model-select') { data.model = element.dataset.model; closeModal(true); return; }

    if (action === 'profile-date') {
      ui.personalDraft = Object.fromEntries(new FormData(app.querySelector('#personal-form')));
      const field = element.dataset.field;
      const [year, month, date] = (ui.personalDraft[field] || day()).split('-').map(Number);
      openModal({ type: 'date-picker', field, year, month, day: date }); return;
    }
    if (action === 'date-apply' || action === 'date-clear') {
      const m = ui.modal;
      ui.personalDraft[m.field] = action === 'date-clear' ? '' : `${m.year}-${String(m.month).padStart(2, '0')}-${String(Math.min(m.day, wheelDays(m))).padStart(2, '0')}`;
      closeModal(true); return;
    }
    if (action === 'month-picker') { const [year, month] = ui.modal.month.split('-').map(Number); openModal({ type: 'month-picker', year, month, back: ui.modal }, true); return; }
    if (action === 'wheel-select') { const wheel = element.closest('[data-wheel]'); wheel.scrollTop = (Number(element.dataset.value) - (element.dataset.part === 'year' ? 1900 : 1)) * 40; return; }
    if (action === 'month-apply') { const m = ui.modal; m.back.month = `${m.year}-${String(m.month).padStart(2, '0')}`; ui.modal = m.back; renderModal(); return; }
    if (action === 'month') { const [year, month] = ui.modal.month.split('-').map(Number); const next = new Date(Date.UTC(year, month - 1 + Number(element.dataset.step), 1)); ui.modal.month = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}`; renderModal(); return; }
    if (action === 'calendar-day') {
      const m = ui.modal, d = element.dataset.date;
      if (!m.range) m.from = d;
      else if (!m.selectingEnd) { m.from = d; m.to = d; m.selectingEnd = true; }
      else { m.to = d < m.from ? m.from : d; m.from = d < m.from ? d : m.from; m.selectingEnd = false; }
      renderModal(); return;
    }
    if (action === 'calendar-reset') {
      const m = ui.modal;
      if (m.target === 'plan') { m.back.draft.deadline = ''; ui.modal = m.back; renderModal(); }
      else { m.from = ''; m.to = ''; m.selectingEnd = false; renderModal(); }
      return;
    }
    if (action === 'calendar-apply') {
      const m = ui.modal;
      if (m.target === 'plan') { m.back.draft.deadline = m.from; ui.modal = m.back; renderModal(); }
      if (m.target === 'temporary') { m.back.draft.from = m.from; m.back.draft.to = m.to; ui.modal = m.back; renderModal(); }
      if (m.target === 'featured') { ui.featuredFrom = m.from; ui.featuredTo = m.to; closeModal(true); }
      if (m.target === 'history') { historyDate = m.from; historyDateEnd = m.range ? m.to : ''; closeModal(true); }
      return;
    }
    if (action === 'history-reset') { historyQuery = ''; historyDate = ''; historyDateEnd = ''; ui.scroll.history = 0; render(); return; }
    if (action === 'history-message') { const index = data.messages.findIndex(m => m.id === key); if (index < 0) return; ui.chatLimit = Math.max(10, data.messages.length - index); jumpMessage = key; navigate('chat'); return; }
    if (action === 'history-jump') return jumpHistory(element.dataset.date);
    if (action === 'clear-chat') return openModal({ type: 'confirm', kind: 'chat', title: '清空全部聊天记录？', label: '清空记录' });
    if (action === 'export') return exportTXT();
    if (action === 'cancel-reference') { ui.quote = null; ui.attachment = null; rememberScroll(); render(); return; }
    if (action === 'older') { const area = app.querySelector('.live-main'), height = area.scrollHeight, top = area.scrollTop; ui.chatLimit = Math.max(10, ui.chatLimit) + 10; render('preserve'); areaAfter().scrollTop = areaAfter().scrollHeight - height + top; return; }
    if (action === 'queue-edit') { const msg = data.messages.find(m => m.id === key); if (msg?.status === 'pending') formModal('queue-form', { text: msg.text }, { id: key }); return; }
    if (action === 'queue-cancel') { data.messages = data.messages.filter(m => m.id !== key || m.status !== 'pending'); rememberScroll(); render('preserve'); return; }
    if (action === 'quote-message') { const msg = data.messages.find(m => m.id === key); ui.quote = { author: msg.author, text: msg.text || msg.feedQuote?.text || '' }; ui.attachment = null; closeModal(true); setTimeout(() => app.querySelector('#chat-input')?.focus(), 0); return; }
    if (action === 'copy-message') {
      const msg = data.messages.find(m => m.id === key), text = msg.text || msg.feedQuote?.text || '';
      try { await navigator.clipboard.writeText(text); closeModal(true); toast('已复制'); } catch { toast('浏览器未允许复制，请手动选择文字'); }
      return;
    }
    if (action === 'reply-retry') { ui.generation = null; addIncoming('这是一条重试成功后的示例消息。'); }
  }
  const areaAfter = () => app.querySelector('.live-main');
  function jumpHistory(date) {
    const first = data.messages.findIndex(m => m.day === date);
    if (first < 0) { toast(ui.offline ? '这一天的记录尚未缓存' : '这一天没有聊天记录'); return; }
    ui.chatLimit = Math.max(10, data.messages.length - first); ui.jump = date;
    if (ui.route === 'chat') render(); else navigate('chat');
  }
  function addIncoming(text) {
    const area = app.querySelector('.live-main');
    const keepPosition = ui.route === 'chat' && area && area.scrollHeight - area.clientHeight - area.scrollTop > 50;
    rememberScroll(); const message = { id: id('role'), author: 'role', text, day: day(), status: 'sent', read: ui.route === 'chat' }; data.messages.push(message);
    if (keepPosition) { ui.newMessages = true; render('preserve'); toast('有新消息，可滚动到最新查看'); }
    else render(ui.route === 'chat' ? 'bottom' : '');
    return message;
  }
  app.addEventListener('click', event => {
    const target = event.target.closest('[data-action]');
    if (target && !target.disabled) act(target.dataset.action, target);
  });
  app.addEventListener('submit', event => {
    event.preventDefault();
    if (event.target.matches('.inline-response')) submitComment(event.target);
    if (event.target.id === 'personal-form') {
      const fields = new FormData(event.target);
      const nickname = String(fields.get('nickname')).trim();
      if (!nickname) { toast('请填写昵称'); return; }
      if (ui.failSave) { ui.failSave = false; document.getElementById('demo-save-fail').checked = false; toast('未能保存，请重试'); return; }
      for (const key of ['nickname', 'anniversary', 'address', 'birthday']) data.profile[key] = String(fields.get(key)).trim();
      ui.personalDraft = null; rememberScroll(); render(); toast('已保存个性化资料');
    }
    if (event.target.id === 'chat-form') sendChat();
    if (event.target.id === 'modal-form') submitModal();
  });
  app.addEventListener('change', async event => {
    const who = event.target.dataset.avatar;
    if (!who) return;
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 5 * 1024 * 1024) { toast('请选择 5MB 以内的 PNG、JPG、WebP 或 GIF 图片'); event.target.value = ''; return; }
    const url = URL.createObjectURL(file);
    try { const image = new Image(); image.src = url; await image.decode(); }
    catch { URL.revokeObjectURL(url); toast('图片无法读取，请换一张'); return; }
    const old = data.profile[who + 'Avatar'];
    data.profile[who + 'Avatar'] = url;
    if (old.startsWith('blob:')) URL.revokeObjectURL(old);
    const preview = app.querySelector(`[data-avatar="${who}"]`)?.closest('label').querySelector('img');
    if (preview) { preview.src = url; preview.hidden = false; }
    toast('头像已更换');
  });
  app.addEventListener('input', event => {
    if (event.target.id === 'history-keyword') { historyQuery = event.target.value; refreshHistoryResults(); }
    const response = event.target.closest('.inline-response');
    if (response && event.target.matches('textarea')) {
      const draft = commentDrafts.get(response.dataset.post); draft.text = event.target.value; draft.error = '';
      response.querySelector('[type="submit"]').disabled = !draft.text.trim(); response.querySelector('[role="alert"]')?.remove();
    }
    if (event.target.id === 'chat-input') { ui.draft = event.target.value; app.querySelector('#chat-form [type="submit"]').disabled = !ui.draft.trim() && !ui.attachment; }
    if (event.target.closest('#modal-form') && ui.modal?.draft) { ui.modal.draft[event.target.name] = event.target.value; ui.modal.error = ''; validateForm(); }
  });
  app.addEventListener('keydown', event => {
    if (event.target.id === 'chat-input' && event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); sendChat(); }
    if (event.target.matches('[data-message]') && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); openMessageMenu(event.target.dataset.message); }
  });
  function openMessageMenu(key) {
    const msg = data.messages.find(m => m.id === key);
    if (msg && msg.status === 'sent') openModal({ type: 'message-menu', id: key });
  }
  let heartPress = null, longHeartClick = null;
  function cancelHeartPress() { if (heartPress) clearTimeout(heartPress.timer); heartPress = null; }
  function openHeartPicker(key) {
    ui.activePost = key; rememberScroll(); reactionPost = key; render();
    const picker = app.querySelector('.reaction-popover');
    if (picker) { const area = areaAfter(); area.scrollTop += Math.max(0, picker.getBoundingClientRect().bottom - area.getBoundingClientRect().bottom + 12); picker.querySelector('button')?.focus({ preventScroll: true }); }
  }
  app.addEventListener('pointerdown', event => {
    const heart = event.target.closest('[data-action="reactions"]');
    if (!heart || event.button !== 0) return;
    cancelHeartPress(); longHeartClick = null;
    const key = heart.dataset.id;
    heartPress = { id: key, x: event.clientX, y: event.clientY, timer: setTimeout(() => { heartPress = null; longHeartClick = { id: key, until: performance.now() + 1500 }; openHeartPicker(key); }, 500) };
  });
  document.addEventListener('pointermove', event => { if (heartPress && Math.hypot(event.clientX-heartPress.x,event.clientY-heartPress.y)>10) { longHeartClick = { id: heartPress.id, until: performance.now() + 1500 }; cancelHeartPress(); } });
  document.addEventListener('pointerup', cancelHeartPress);
  document.addEventListener('pointercancel', cancelHeartPress);
  app.addEventListener('scroll', cancelHeartPress, true);
  window.addEventListener('blur', cancelHeartPress);
  app.addEventListener('contextmenu', event => { const heart = event.target.closest('[data-action="reactions"]'); if (heart) { event.preventDefault(); cancelHeartPress(); openHeartPicker(heart.dataset.id); } });
  let press = null;
  const cancelPress = () => { if (press) clearTimeout(press.timer); press = null; };
  app.addEventListener('contextmenu', event => { const bubble = event.target.closest('[data-message]'); if (bubble) { event.preventDefault(); cancelPress(); openMessageMenu(bubble.dataset.message); } });
  app.addEventListener('pointerdown', event => { const bubble = event.target.closest('[data-message]'); if (!bubble || event.button !== 0) return; cancelPress(); press = { x: event.clientX, y: event.clientY, timer: setTimeout(() => { openMessageMenu(bubble.dataset.message); press = null; }, 500) }; });
  app.addEventListener('pointermove', event => { if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) cancelPress(); });
  app.addEventListener('pointerup', cancelPress); app.addEventListener('pointercancel', cancelPress);
  document.addEventListener('keydown', event => {
    if (document.body.classList.contains('mobile-preview') && event.key === 'Escape' && document.getElementById('demo-tools').open) { document.getElementById('demo-tools').open = false; return; }
    if (reactionPost && event.key === 'Escape') { const key = reactionPost; reactionPost = null; rememberScroll(); render(); app.querySelector(`[data-post-id="${key}"] [data-action="reactions"]`)?.focus({ preventScroll: true }); return; }
    if (!ui.modal) return;
    if (event.key === 'Escape') { event.preventDefault(); closeModal(); }
    if (event.key === 'Tab') {
      const focusable = [...app.querySelectorAll('[role="dialog"] button:not([disabled]),[role="dialog"] input,[role="dialog"] textarea,[role="dialog"] [role="listbox"]')].filter(el => el.tabIndex >= 0);
      if (!focusable.length) return;
      const index = focusable.indexOf(document.activeElement);
      if (event.shiftKey && index <= 0) { event.preventDefault(); focusable.at(-1).focus(); }
      else if (!event.shiftKey && index === focusable.length - 1) { event.preventDefault(); focusable[0].focus(); }
    }
  });
  document.addEventListener('pointerdown', event => {
    if (document.body.classList.contains('mobile-preview') && !event.target.closest('#demo-tools')) document.getElementById('demo-tools').open = false;
    if (reactionPost && !event.target.closest('.reaction-anchor')) { reactionPost = null; app.querySelector('.reaction-popover')?.remove(); app.querySelector('[data-action="reactions"][aria-expanded="true"]')?.setAttribute('aria-expanded', 'false'); }
  });
  document.getElementById('demo-offline').addEventListener('change', event => {
    ui.offline = event.target.checked;
    if (!ui.offline) data.messages.filter(m => m.status === 'pending').forEach(m => { m.status = 'sent'; if (streamRun) streamRun.queued.push(m.id); });
    rememberScroll(); render(ui.route === 'chat' ? 'bottom' : '');
  });
  document.getElementById('demo-save-fail').addEventListener('change', event => ui.failSave = event.target.checked);
  document.querySelector('.demo-controls').addEventListener('click', event => {
    const demo = event.target.closest('[data-demo]')?.dataset.demo;
    if (!demo) return;
    if (document.body.classList.contains('mobile-preview')) document.getElementById('demo-tools').open = false;
    if (ui.modal) { toast('请先关闭应用内浮窗'); return; }
    if (demo === 'post-reply') {
      const post = getPost(ui.activePost) || data.posts[0];
      if (!post || post.next !== 'role' || post.turns.role >= 2) { toast('当前动态正在等待你的回应，或已结束两轮'); return; }
      post.comments.push({ id: id('example'), author: 'role', text: '这是一条用于核对评论流程的示例回应。' }); post.turns.role++; post.next = 'you'; post.reactions.role = '😊'; rememberScroll(); render();
    }
    if (demo === 'streaming') { if (ui.route !== 'chat') navigate('chat'); startStream(); return; }
    if (streamRun && ['typing', 'incoming', 'reply-fail', 'reply-retry'].includes(demo)) { toast('请等当前流式演示结束再切换回复示例'); return; }
    if (demo === 'notification-proactive' || demo === 'notification-reply') {
      const form = app.querySelector('#personal-form'); if (form) ui.personalDraft = Object.fromEntries(new FormData(form));
      const proactive = demo === 'notification-proactive';
      const message = addIncoming(proactive ? '路过一家旧书店，看到你之前提过的那本书。等你有空，一起去看看。' : '你刚才说的那件事，我记下了。不用急着决定，等你想好了再告诉我。');
      ui.notification = { id: message.id, kind: proactive ? '主动私聊' : '消息回复' }; renderNotification(); return;
    }
    if (demo === 'typing') { ui.generation = ui.generation === 'preview' ? null : 'preview'; rememberScroll(); render('bottom'); }
    if (demo === 'incoming') addIncoming('这是一条用于交互演示的角色消息。');
    if (demo === 'read') { data.messages.filter(m => m.author === 'you' && m.status === 'sent').forEach(m => m.read = true); rememberScroll(); render('preserve'); toast('示例角色已批量读取当前消息'); }
    if (demo === 'reply-fail') { ui.generation = 'retrying'; render('preserve'); clearTimeout(generationTimer); generationTimer = setTimeout(() => { ui.generation = 'failed'; rememberScroll(); render('preserve'); }, 1000); }
    if (demo === 'model-fail') { ui.failModels = true; toast('下次打开模型列表会演示加载失败'); }
    if (demo === 'conflict') { if (!getMemory('m1')) { toast('咖啡偏好示例已被删除，可重置示例'); return; } navigate('memory'); openModal({ type: 'conflict' }); }
  });
  document.getElementById('reset-demo').addEventListener('click', () => {
    if (ui.modal) { toast('请先关闭应用内浮窗'); return; }
    stopStream(); ui.notification = null; data = seed(); ui.personalDraft = null; historyQuery = ''; historyDate = ''; historyDateEnd = ''; jumpMessage = null; commentDrafts.clear(); commentEditors.clear(); reactionPost = null; ui.draft = ''; ui.quote = null; ui.attachment = null; ui.expanded.clear(); ui.scroll = {}; ui.filter = 'all'; ui.featuredFrom = ''; ui.featuredTo = ''; ui.generation = 'preview'; clearTimeout(generationTimer); ui.chatLimit = 4; ui.offline = false; ui.failSave = false; ui.failModels = false; ui.activePost = 'bookstore'; ui.jump = null;
    document.getElementById('demo-offline').checked = false; document.getElementById('demo-save-fail').checked = false;
    navigate('feed'); toast('已重置本页示例');
  });
  window.addEventListener('popstate', onPop);
  window.addEventListener('hashchange', () => { if (!ui.modal) { const route = routeName(); if (routes.has(route) && route !== ui.route) { ui.route = route; render(); } } });
  function viewport() { if (window.innerWidth <= 760 || document.body.classList.contains('mobile-preview')) document.documentElement.style.setProperty('--live-height', `${window.visualViewport?.height || window.innerHeight}px`); }
  window.visualViewport?.addEventListener('resize', viewport); window.addEventListener('resize', viewport); viewport();
  ui.route = routes.has(routeName()) ? routeName() : 'feed';
  if (ui.route === 'chat') data.messages.filter(m => m.author === 'role').forEach(m => m.read = true);
  history.replaceState({ route: ui.route }, '', `#${ui.route}`);
  render();
})();
