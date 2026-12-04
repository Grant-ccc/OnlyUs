import type { DailyPlan } from './daily-plan.js';
export interface RecentShare {
  day: string;
  text: string;
  topic?: string;
}
type Event = DailyPlan['events'][number];
type Scene = { topic: string; captions: string[] };
const scene = (topic: string, ...captions: string[]): Scene => ({ topic, captions });

// Captions describe the same persisted event, with a personal response rather
// than a status report. No extra people, places, purchases, weather or promises.
export function shareScene(event: Event): Scene | undefined {
  if (event.followup) return scene(`followup-${event.followup.kind}`, event.moment ?? event.text);
  const text = event.text,
    title = event.title;
  if (
    title.startsWith('走进') ||
    title.startsWith('离开') ||
    title === '出门走走' ||
    event.kind === 'sleep'
  )
    return;
  if (event.reading)
    return scene(
      'reading',
      `${event.reading.book}读到第${event.reading.page}页。先夹个书签，剩下的慢慢看。`,
      `这次翻的是${event.reading.book}。不急着读完，停在第${event.reading.page}页也不错。`,
    );
  if (text.includes('番茄意面'))
    return scene(
      'pasta',
      '午餐做了番茄意面。酱汁偏酸，倒是挺开胃。',
      '今天这份番茄意面，酸味比想象中明显。这个口味可以留着。',
    );
  if (text.includes('蘑菇烩饭'))
    return scene(
      'risotto',
      '午餐是蘑菇烩饭。还是喜欢食材本来的香味，不用放太多东西。',
      '给自己做了份蘑菇烩饭。简单一点，吃着也舒服。',
    );
  if (title === '用买回来的蘑菇做晚餐')
    return scene(
      'mushroom-dinner',
      '傍晚带回来的蘑菇，晚餐正好用上。买菜时挑的东西，还是自己做最合口味。',
    );
  if (text.includes('煮了汤'))
    return scene(
      'soup',
      '晚饭煮了汤。还是趁热喝舒服，别的事等吃完再说。',
      '今天的晚餐留了一锅热汤。慢慢喝，晚一点收拾也无妨。',
    );
  if (title === '厨房里的晚餐')
    return scene(
      'dinner',
      '晚饭准备好了，试了口酱汁，还不错。今天可以安心坐下来吃了。',
      '做完晚餐，把剩下的食材也收好了。厨房这点事，亲手来反倒轻松。',
    );
  if (text.includes('煎好鸡蛋'))
    return scene(
      'eggs',
      '煎蛋、咖啡。早餐这样就够了，蛋黄的火候今天刚好。',
      '早上给自己煎了个蛋，再配杯咖啡。简单的东西，做好了也很满足。',
    );
  if (text.includes('烤好面包'))
    return scene(
      'toast',
      '早餐的面包烤得脆了些。咬起来倒不错，下次还可以这样。',
      '早饭吃了烤面包。喜欢这种脆一点的口感。',
    );
  if (title === '把明天要用的咖啡豆收好')
    return scene('coffee-beans', '收咖啡豆的时候闻了一会儿。还没冲，就已经有点期待下一杯了。');
  if (title === '在咖啡馆坐一会儿')
    return scene(
      'coffee-shop',
      '窗边，一杯不加糖的咖啡。先把这一点时间留给自己。',
      '在咖啡馆坐了一会儿。咖啡还是选了不加糖，苦得很直接。',
    );
  if (title === '在随笔书架前翻书')
    return scene(
      'bookshop',
      '在随笔书架前翻了几页。挑书的时候，总比预计多停留一会儿。',
      '书店的随笔架值得慢慢看。翻到喜欢的段落，反而舍不得急着往下读。',
    );
  if (title === '在花店挑花')
    return scene(
      'flowers',
      '挑了一小束花。香味很淡，放在身边应该正好。',
      '在花架前挑了一会儿。比起浓烈的香味，还是喜欢淡一点的。',
    );
  if (title === '在水果架前挑水果')
    return scene('oranges', '在水果架前挑橘子。挑到一颗格外圆的，倒让人多看了两眼。');
  if (title === '挑选晚餐要用的食材')
    return scene('groceries', '晚餐的食材挑好了。这盒蘑菇看着不错，等回去再慢慢做。');
  if (title === '在公园长椅上坐一会儿')
    return scene(
      'park',
      '沿小路走了走，在长椅上坐了一会儿。不赶时间，才有闲心看树影。',
      '走累了就在公园坐一会儿。这里比街上安静，适合把步子放慢。',
    );
  if (title === '把带回来的花插好')
    return scene('flowers-home', '花插好了。比在店里看着精神，带回来果然是对的。');
  if (title === '把带回来的橘子洗好')
    return scene('oranges-home', '带回来的橘子洗好了，剥开尝了一个。挺甜，这次没挑错。');
  if (title === '把新书签放进书里')
    return scene('bookmark', '新书签放进书里了。小东西用在合适的地方，看着也顺眼。');
  if (text.includes('钢琴曲'))
    return scene(
      'music',
      '把音量调低，听完了一段钢琴曲。喜欢这种不必急着做什么的时间。',
      '听了会儿钢琴曲。有些停顿比旋律更让人舍不得切走。',
    );
  if (title === '在家整理书架')
    return scene('shelf', '整理书架时找到了旧书签。顺手夹回书里，这些小东西还是留着有用。');
  if (title === '留一段工作间隙')
    return scene('break', '难得留出一点空档。先不碰工作，让脑子安静一会儿。');
}

export function refineShares(
  plan: DailyPlan,
  after: number,
  recent: RecentShare[] = [],
  random = Math.random,
) {
  if (plan.shareStyleVersion) return false;
  const day = plan.events[0]!.day;
  const usedText = new Set(recent.map((share) => share.text));
  const topics = new Set(
    recent
      .filter((share) => Date.parse(day) - Date.parse(share.day) < 3 * 86400000)
      .map((share) => share.topic)
      .filter(Boolean),
  );
  for (const event of plan.events) {
    if (Date.parse(event.occurredAt) > after || !event.moment) continue;
    usedText.add(event.moment);
    const topic = event.shareTopic ?? shareScene(event)?.topic;
    if (topic) topics.add(topic);
  }
  for (const event of plan.events) {
    if (Date.parse(event.occurredAt) <= after || !event.moment) continue;
    const candidate = shareScene(event);
    const options = candidate?.captions.filter((text) => !usedText.has(text)) ?? [];
    if (!candidate || topics.has(candidate.topic) || !options.length) {
      event.moment = null;
      continue;
    }
    event.moment = options[Math.min(options.length - 1, Math.floor(random() * options.length))]!;
    event.shareTopic = candidate.topic;
    usedText.add(event.moment);
    topics.add(candidate.topic);
  }
  plan.shareStyleVersion = 1;
  return true;
}
