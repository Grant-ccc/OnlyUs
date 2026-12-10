'use strict';

// Approved companion screens. All content is synthetic; no in-app actions are wired.
const companionIcons = {
  edit: '<path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15Z"/>',
  trash: '<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  comment: '<path d="M21 11a9 9 0 0 1-9 9H3l1-6a9 9 0 1 1 17-3Z"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z M11 13 22 2"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
};
function companionIcon(name, className = '') {
  return `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${companionIcons[name]}</svg>`;
}
const brand = () => '<img class="brand-mark" src="brand.svg" alt="Only Us" width="95" height="36" />';
const feedHeader = () => `<div class="feed-header">${brand()}<div>${companionIcon('bookmark')}<span class="round-plus">${companionIcon('plus')}</span></div></div>`;
const lightShade = () => '<div class="companion-shade"></div>';
function smallMenu(top) {
  return `<div class="own-menu floating" style="top:${top}px"><span>编辑</span><span class="danger">删除</span></div>`;
}
function deleteConfirmation(title) {
  return `<section class="delete-confirm floating"><h3>${title}</h3><div class="confirm-actions"><span>取消</span><strong>删除</strong></div></section>`;
}
function textEditor({ title, subject = '', body, note = '', empty = false, className = '' }) {
  return `<section class="text-editor floating ${className}"><header><h3>${title}</h3><span>取消</span></header>${subject ? `<div class="editor-subject">${subject}</div>` : ''}<div class="editor-body ${empty ? 'placeholder' : ''}">${body}</div><footer><small>${note}</small><strong class="solid-action ${empty ? 'disabled-look' : ''}">${title === '写一条动态' ? '发布' : title === '回复李泽言' ? '发送' : '保存'}</strong></footer></section>`;
}
function feedPost(own = false, compact = false) {
  return `<article class="timeline-post ${own ? 'own-post' : ''} ${compact ? 'compact-post' : ''}"><header><div class="avatar">${own ? '你' : '言'}</div><strong>${own ? '你' : '李泽言'}</strong><time>· 今天 ${own ? '16:12' : '18:40'}</time>${own ? companionIcon('more', 'post-more') : ''}</header><p class="post-body">${own ? '终于把搁置很久的那本书读完了。<br />比起结局，更喜欢一起读书的下午。' : compact ? '路过那家你说想去的书店，<br />还没打烊。吃完饭，陪你去。' : '路过那家你说想去的书店，<br />还没打烊。<br /><br />吃完饭，陪你去。'}</p><div class="post-actions">${companionIcon('heart', own ? 'received-heart' : '')}${companionIcon('comment')}<span>${own ? '1' : ''}</span>${companionIcon('send')}</div>${own ? '<div class="received-reaction">❤️ 李泽言回应了</div><p class="comment-preview"><strong>李泽言</strong> 下次不用等到读完，随时可以说给我听。</p>' : ''}</article>`;
}
const feedComments = [
  ['你', '你', '18:43', '好呀，我想看看那本一直没找到的书。'],
  ['言', '李泽言', '18:45', '书名发我。到了之后一起找。'],
  ['你', '你', '18:46', '那说好了，找到以后一起读。'],
  ['言', '李泽言', '18:47', '嗯。别急，先把晚饭吃好。'],
];
function commentList(closed = false) {
  return `<section class="inline-comments"><header><strong>评论</strong><small>${closed ? 4 : 2} 条</small><span>收起</span></header>${feedComments.slice(0, closed ? 4 : 2).map(([initial, author, time, body]) => `<article class="inline-comment"><div class="avatar">${initial}</div><div><header><strong>${author}</strong><time>${time}</time>${author === '你' ? companionIcon('more') : ''}</header><p>${body}</p></div></article>`).join('')}</section>`;
}
function reactionPanel(selected) {
  return `<section class="reaction-panel floating"><small>${selected ? '你的回应 · ❤️' : '回应这条动态'}</small><div class="reaction-options">${['❤️', '😊', '😂', '😮', '😢', '👍'].map((emoji, i) => `<span class="${selected && i === 0 ? 'chosen-reaction' : ''}">${emoji}</span>`).join('')}</div><footer><small>${selected ? '点其他表情更换，再点已选表情取消' : '每条动态选择一个表情'}</small>${selected ? '<span>取消回应</span>' : ''}</footer></section>`;
}
function feedScreen(state = 'home') {
  const inline = ['comments', 'comments-end', 'reply', 'comment-menu', 'comment-edit', 'delete-comment'].includes(state);
  let timeline = inline ? `${feedPost(false, true)}${commentList(state === 'comments-end')}${feedPost(true)}` : `${feedPost()}${feedPost(true)}`;
  let overlay = '';
  if (state === 'compose') overlay = textEditor({ title: '写一条动态', body: '有什么想和他分享的？', note: '发布后双方可见', empty: true, className: 'compose-editor' });
  if (state === 'reply') overlay = textEditor({ title: '回复李泽言', subject: '书名发我。到了之后一起找。', body: '我把书名发你，<br />别笑我记了满满一页。', className: 'reply-editor' });
  if (state === 'post-menu') overlay = smallMenu(406);
  if (state === 'comment-menu') overlay = smallMenu(408);
  if (state === 'post-edit') overlay = lightShade() + textEditor({ title: '编辑动态', body: '终于把搁置很久的那本书读完了。<br />比起结局，更喜欢一起读书的下午。', note: '双方可见', className: 'post-editor' });
  if (state === 'comment-edit') overlay = lightShade() + textEditor({ title: '编辑评论', body: '好呀，我想看看那本一直没找到的书。<br />书名我发给你。', className: 'comment-editor' });
  if (state.startsWith('delete-')) overlay = lightShade() + deleteConfirmation(state === 'delete-special' ? '删除这条共同经历？' : state === 'delete-comment' ? '删除这条评论？' : '删除这条动态？');
  if (state === 'reactions' || state === 'reaction-selected') overlay = reactionPanel(state === 'reaction-selected');
  return `<div class="phone feed-phone">${status()}${feedHeader()}<div class="feed-timeline">${timeline}</div>${nav('feed')}${overlay}</div>`;
}
function planHeader() {
  return `<div class="plan-header">${brand()}<div><h2>共同计划</h2><span class="square-plus">${companionIcon('plus')}</span></div></div>`;
}
function planCard(title, description, deadline) {
  return `<article class="plan-card"><header><i class="completion-circle"></i><strong>${title}</strong></header><p>${description}</p><footer><span>截止 ${deadline}</span><strong>查看计划 ›</strong></footer></article>`;
}
function planContent() {
  return `<div class="plan-content"><section class="plan-intro"><h3>把「以后」写进生活。</h3><p>不赶进度，一起把想做的事慢慢完成。</p></section><div class="plan-filters"><span class="current">全部 · 3</span><span>未完成 · 2</span><span>已完成 · 1</span></div>${planCard('一起去旧书店', '找一本彼此想推荐的书。', '12月12日')}${planCard('试着做一次焦糖布丁', '这次换我来，你负责指导。', '12月20日')}<article class="completed-plan"><strong>✓ 做一顿不看菜谱的晚餐</strong><time>已完成 · 12月3日</time><p>心得「盐放多了一点，但我们都吃完了。」</p></article></div>`;
}
function planDetail(saved = false) {
  return `<section class="plan-detail floating ${saved ? 'saved-detail' : ''}"><header><span>${saved ? '已完成 · 12月3日' : '未完成'}</span><span>关闭</span></header><h3>${saved ? '做一顿不看菜谱的晚餐' : '试着做一次焦糖布丁'}</h3>${saved ? '' : '<div class="deadline-line"><span>截止日期</span><strong>12月20日</strong></div><p class="plan-description">这次换我来，你负责指导。</p>'}<div class="thoughts-title"><strong>心得</strong><span>${saved ? '编辑' : '记录心得'}</span></div><p class="thoughts-content ${saved ? '' : 'placeholder'}">${saved ? '盐放多了一点，但我们都吃完了。<br />下次先尝一口，再决定要不要加盐。' : '暂无心得'}</p>${saved ? '' : '<div class="wide-action">标记为完成</div>'}</section>`;
}
function addPlan() {
  return '<section class="add-plan floating"><header><h3>添加共同计划</h3><span>取消</span></header><label>计划名称</label><p class="field-value placeholder">一起想做什么？</p><label>补充说明</label><p class="field-value placeholder">写下这件事的小细节……</p><label>截止日期（选填）</label><p class="field-value">不设置</p><div class="wide-action disabled-look">添加计划</div></section>';
}
function planScreen(state = 'home') {
  let overlay = '';
  if (state !== 'home') overlay = lightShade();
  if (state === 'detail' || state === 'thought-saved') overlay += planDetail(state === 'thought-saved');
  if (state === 'add') overlay += addPlan();
  if (state === 'thought-empty' || state === 'thought-edit') overlay += textEditor({ title: state === 'thought-empty' ? '记录心得' : '编辑心得', subject: state === 'thought-empty' ? '试着做一次焦糖布丁' : '做一顿不看菜谱的晚餐', body: state === 'thought-empty' ? '写下这次的小心得……' : '盐放多了一点，但我们都吃完了。<br />下次先尝一口，再决定要不要加盐。', empty: state === 'thought-empty', className: 'thought-editor' });
  return `<div class="phone plan-phone">${status()}${planHeader()}${planContent()}${nav('plan')}${overlay}</div>`;
}
const memoryEntries = [
  ['偏好', '咖啡里不放糖', '你说，比起甜味，更喜欢咖啡原本的味道。'],
  ['共同经历', '第一次一起做晚餐', '12月3日，你们一起做了一顿不太完美、但很认真准备的晚餐。'],
  ['关于彼此', '想分享的不只是好消息', '你希望开心或疲惫的时候，都能把真实的想法说出来。'],
];
function memoryContent() {
  return `<div class="memory-content"><section class="memory-intro"><h2>被记住的，<br />不只是发生过的事。</h2><p>你可以查看、纠正、修改或删除重要记忆。</p></section><div class="growth-entry"><strong>成长记录</strong><small>在共同经历中，看到细微的改变</small>${companionIcon('right')}</div><div class="memory-list-title"><strong>重要记忆</strong><span>3 条</span></div>${memoryEntries.map(([category, title, body]) => `<article class="memory-card"><header><small>${category}</small>${companionIcon('right')}</header><h3>${title}</h3><p>${body}</p></article>`).join('')}</div>`;
}
function memoryDetail() {
  return '<section class="memory-detail floating"><header><small>偏好</small><span>关闭</span></header><h3>咖啡里不放糖</h3><p>你说，比起甜味，<br />更喜欢咖啡原本的味道。</p><footer><span class="danger">删除</span><strong class="solid-action">修改／纠正</strong></footer></section>';
}
function memoryConflict() {
  return '<section class="memory-conflict floating"><header><h3>确认这项偏好</h3><span>关闭</span></header><small>原记忆</small><p>喝咖啡不加糖</p><hr /><small>待确认</small><p>现在喝咖啡会加一勺糖</p><div class="temporary-choice">只是这段时间</div><footer><span>保留原记忆</span><strong class="solid-action">更新当前偏好</strong></footer></section>';
}
function memoryScreen(state = 'home') {
  let overlay = state === 'home' ? '' : lightShade();
  if (state === 'detail') overlay += memoryDetail();
  if (state === 'edit') overlay += textEditor({ title: '修改记忆', subject: '咖啡里不放糖', body: '喝咖啡时不加糖，<br />更喜欢咖啡原本的味道。', className: 'memory-editor' });
  if (state === 'delete') overlay += deleteConfirmation('删除这条记忆？');
  if (state === 'conflict') overlay += memoryConflict();
  return `<div class="phone memory-phone">${status()}${titleHeader('记忆管理中心')}${memoryContent()}${home()}${overlay}</div>`;
}
const companionStates = [
  ...[
    ['feed-home', '共享时间线', 'home'],
    ['feed-compose', '发布文字动态', 'compose'],
    ['feed-comments', '原地展开评论', 'comments'],
    ['feed-comments-end', '两轮评论结束', 'comments-end'],
    ['feed-reply', '评论输入浮窗', 'reply'],
    ['feed-post-menu', '自己的动态菜单', 'post-menu'],
    ['feed-post-edit', '编辑自己的动态', 'post-edit'],
    ['feed-comment-menu', '自己的评论菜单', 'comment-menu'],
    ['feed-comment-edit', '编辑自己的评论', 'comment-edit'],
    ['feed-delete-special', '删除特殊共同经历', 'delete-special'],
    ['feed-delete-post', '删除自己的动态', 'delete-post'],
    ['feed-delete-comment', '删除自己的评论', 'delete-comment'],
    ['feed-reactions', '固定六种表情', 'reactions'],
    ['feed-reaction-selected', '已选表情与取消', 'reaction-selected'],
  ].map(([id, title, state]) => ({ id, title, group: 'feed', render: () => feedScreen(state) })),
  ...[
    ['plan-home', '共同计划列表', 'home'],
    ['plan-detail', '查看计划', 'detail'],
    ['plan-add', '添加计划', 'add'],
    ['plan-thought-empty', '记录心得 · 空白', 'thought-empty'],
    ['plan-thought-edit', '编辑已有心得', 'thought-edit'],
    ['plan-thought-saved', '保存后的心得', 'thought-saved'],
  ].map(([id, title, state]) => ({ id, title, group: 'plan', render: () => planScreen(state) })),
  ...[
    ['memory-home', '重要记忆列表', 'home'],
    ['memory-detail', '记忆条目展开', 'detail'],
    ['memory-edit', '修改／纠正记忆', 'edit'],
    ['memory-delete', '删除记忆', 'delete'],
    ['memory-conflict', '冲突偏好确认', 'conflict'],
  ].map(([id, title, state]) => ({ id, title, group: 'memory', render: () => memoryScreen(state) })),
];
