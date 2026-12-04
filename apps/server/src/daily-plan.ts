import { randomUUID } from 'node:crypto';
import { activityLabel } from './daily-grounding.js';
import {
  DAILY_SLOTS,
  type DailyEvent,
  type DailyItem,
  type DailySettings,
  type DailyKind,
} from '@bys/shared';

// Original fictional life events for this app, not official story or real-world tracking.
export const dailyLabels: Record<DailyKind, string> = {
  wake: '吃早餐',
  work: '在工作',
  lunch: '吃午餐',
  afternoon: '在工作',
  outing: '出门走走',
  dinner: '准备晚餐',
  rest: '休息一会儿',
  sleep: '睡觉了',
};
export function shanghaiDay(now: Date) {
  return new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10);
}
export function nextDay(day: string) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
}
export function atTime(day: string, time: string) {
  return new Date(`${day}T${time}:00+08:00`).toISOString();
}
const outings: Record<string, [string, string][]> = {
  umbrella: [
    ['带着伞出门', '你选的伞放在包里了。沿着街走了一段，买到了晚餐要用的蘑菇。'],
    ['路过花店', '带着你选的伞出门，路过花店时停了一会儿。那束白色的花开得不错。'],
    ['顺路买些东西', '伞带上了。去买了些水果，挑到一盒不错的草莓。'],
  ],
  book: [
    ['翻到折角的那页', '带了你选的书。等咖啡的时候翻了几页，正好接上上次没看完的地方。'],
    ['书店里待了一会儿', '带着书出门，顺路进了书店。看见一个书签，和这本书很配。'],
    ['把这一章读完', '找了个安静的位置，把带来的书读完一章。倒是比预想的多坐了一会儿。'],
  ],
  camera: [
    ['留下一点傍晚', '带了你选的相机。路上看见光落在窗边，停下来拍了一张。'],
    ['橱窗里的小东西', '相机带上了。路过一家店，拍了橱窗里摆在一起的两个杯子。'],
    ['沿途的颜色', '拿着相机走了一段。树叶的颜色比前些天深了，留了几张。'],
  ],
};
export function outingText(day: string, item: DailyItem | null) {
  if (!item) return ['出门走走', '沿着街走一段，看看今天的风景。'] as [string, string];
  const variant = Number(day.replaceAll('-', '')) % 3;
  if (outings[item]) return outings[item]![variant]!;
  const extras: Record<string, [string, string]> = {
    pen: ['带上钢笔', '你选的钢笔带上了。路上想到一件事，顺手写在纸上。'],
    earphones: ['听一段音乐', '耳机带上了。等候时听完了上次那首曲子。'],
    bag: ['顺路带些东西', '你准备的折叠袋用上了，顺路买了些晚餐要用的东西。'],
    wipes: ['沿途坐一会儿', '湿巾放在包里了。沿着街走了一段，在路边坐了一会儿。'],
    scarf: ['带着围巾出门', '围巾带上了。外面有些风，走到街角再回来。'],
  };
  return extras[item]!;
}
export interface DailyPlan {
  schedule: DailySettings['schedule'];
  item: DailyItem | null;
  events: (DailyEvent & {
    moment?: string | null;
    shareTopic?: string;
    followup?: { sourceId: string; sourceDay: string; kind: 'flowers' | 'fruit' };
    activity?: string;
    reading?: { book: string; page: number };
  })[];
  lifeVersion?: number;
  daytimeShareVersion?: number;
  shareStyleVersion?: number;
  continuityVersion?: number;
  lifeRoute?: string;
  detailsVersion?: number;
  momentVersion?: number;
}
export function makeDailyPlan(day: string, settings: DailySettings): DailyPlan {
  const variant = Number(day.replaceAll('-', '')) % 3;
  const lunch = [
    '午餐做了番茄意面，酱汁收得刚好。',
    '中午做了蘑菇烩饭。比起赶着吃，还是想慢慢吃完。',
    '给自己煎了一份鱼排，配了些蔬菜。',
  ][variant]!;
  const dinner = [
    '烤箱里放了布丁，冷藏后再吃。今晚先尝了一小勺焦糖。',
    '晚餐煮了汤，厨房里还留着一点热气。',
    '试了个新的酱汁。味道不错，下次可以做给你尝尝。',
  ][variant]!;
  const [outingTitle, outingBody] = outingText(day, settings.nextItem);
  const content: Record<DailyKind, [string, string]> = {
    wake: ['早晨的厨房', '早餐做好了。咖啡放在手边，趁热吃完再出门。'],
    work: ['开始今天的工作', '资料放到桌上了，先处理上午的工作。'],
    lunch: ['给午餐留点时间', lunch],
    afternoon: ['回到桌前', '把上午剩下的部分收好，下午继续。'],
    outing: [outingTitle, outingBody],
    dinner: ['厨房里的晚餐', dinner],
    rest: ['把时间慢下来', '手边的事忙完了。坐一会儿，今晚没有别的安排。'],
    sleep: ['今天先到这里', '灯关了。晚安，明天见。'],
  };
  const plan: DailyPlan = {
    schedule: settings.schedule,
    item: settings.nextItem,
    events: DAILY_SLOTS.map(([kind]) => ({
      id: randomUUID(),
      day,
      kind,
      title: kind === 'outing' ? '出门走走' : content[kind][0],
      text: kind === 'outing' ? departureText(settings.nextItem) : content[kind][1],
      occurredAt: atTime(day, settings.schedule[kind]),
      item: kind === 'outing' ? settings.nextItem : null,
      reaction: null,
    })),
  };
  return refreshMomentStyle(enrichDailyPlan(plan));
}
export function currentDailyState(plan: DailyPlan, day: string, now: Date) {
  const last = plan.events.filter((e) => Date.parse(e.occurredAt) <= now.getTime()).at(-1);
  const next = plan.events.find((e) => Date.parse(e.occurredAt) > now.getTime());
  return {
    kind: last?.kind ?? ('sleep' as DailyKind),
    label: last?.activity ?? activityLabel(last, dailyLabels[last?.kind ?? 'sleep']),
    since: last?.occurredAt ?? atTime(day, '00:00'),
    nextAt: next?.occurredAt ?? atTime(nextDay(day), plan.schedule.wake),
  };
}

// A moment is a small observation shared with one person, not a polished post or
// a summary of the day. Titles/times/items continue to carry schedule facts.
export function refreshMomentStyle(plan: DailyPlan, after = -Infinity): DailyPlan {
  const variant = Number(plan.events[0]!.day.replaceAll('-', '')) % 3;
  const core: Record<DailyKind, string> = {
    wake: '咖啡有点烫。',
    work: '这份资料的字，实在有点小。',
    lunch: ['番茄酱有点酸。', '蘑菇的味道很香。', '这块鱼煎得还行。'][variant]!,
    afternoon: '手边的咖啡凉了。',
    outing: plan.item
      ? {
          scarf: '围巾带上了，风有点大。',
          book: '带了书，包比平时沉一点。',
          camera: '相机的背带滑下来了。',
          umbrella: '伞柄握在手里，有点凉。',
          pen: '钢笔握在手里，有点凉。',
          earphones: '耳机里刚好放到喜欢的那段。',
          bag: '折叠袋塞进口袋，鼓了一小块。',
          wipes: '湿巾放进口袋，鼓了一小块。',
        }[plan.item]
      : '外面有一点风。',
    dinner: ['焦糖刚好有一点苦。', '锅里的汤还在冒热气。', '刚试了一口酱汁。还不错。'][variant]!,
    rest: '窗外安静下来了。',
    sleep: '灯关了，有点困。',
  };
  const snippets: Record<string, string> = {
    收好早餐餐具: '水溅到袖口了。',
    出门前整理: '钥匙刚才还在桌上。',
    翻看工作资料: '有一页纸，怎么翻都粘在一起。',
    核对会议安排: '这张便签上，写满了会议时间。',
    工作间隙: '这杯水已经凉了。',
    收拾午餐: '窗边照进来一小块太阳。',
    整理文件: '笔帽掉到桌子下面了。',
    结束一场会议: '会议室的空调有点冷。',
    准备出门: '外面的天还亮着。',
    回到家: '门一关，屋里一下安静了。',
    整理厨房: '袖口沾了一点水。',
    晚餐之后: '杯子捧在手里，温度刚好。',
    翻几页书: '看到一句话，停了一会儿。',
    听完一首曲子: '刚才那段钢琴，挺好听。',
    准备休息: '有点困了。',
  };
  const shop = plan.events.find((e) => e.title.startsWith('走进'))?.title ?? '';
  for (const e of plan.events) {
    if (Date.parse(e.occurredAt) <= after) continue;
    if (!e.detail) e.text = core[e.kind];
    else if (snippets[e.title]) e.text = snippets[e.title]!;
    else if (e.title.startsWith('走进')) e.text = '推门时，铃铛响了一下。';
    else if (e.title === '在店里停留')
      e.text = /咖啡/.test(shop)
        ? '这杯有点苦。'
        : /书店/.test(shop)
          ? '这本书边上还有铅笔印。'
          : /花店/.test(shop)
            ? '这束花的香味很淡。'
            : '挑到一颗很圆的橘子。';
    else if (e.title === '准备离店')
      e.text = /咖啡/.test(shop) ? '杯底只剩一点咖啡渍。' : '收银台旁边有只猫。';
    else if (e.title.startsWith('离开')) e.text = '一出门，风就吹过来了。';
  }
  plan.momentVersion = 1;
  return plan;
}

export function departureText(item: DailyItem | null) {
  if (!item) return '出门走走，沿着街走一段。';
  const names = {
    umbrella: '折叠伞',
    book: '书',
    camera: '相机',
    pen: '钢笔',
    earphones: '耳机',
    bag: '折叠袋',
    wipes: '湿巾',
    scarf: '围巾',
  };
  return `带着你选的${names[item]}出门了，沿着街走一段。`;
}
// Draw once and save the full route in daily_days. The same route feeds the journal and chat.
export function enrichDailyPlan(
  plan: DailyPlan,
  after = -Infinity,
  random = Math.random,
  onlyKind?: DailyKind,
): DailyPlan {
  const pick = <T>(choices: T[]) =>
    choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))]!;
  const routes = [
    ['街角的青禾书店', '走到文学书架旁，翻了几页新书。', '在收银台买了一枚书签。'],
    [
      '巷口的木窗咖啡馆',
      '挑了靠窗的位置，点了一杯不加糖的咖啡。',
      '把杯子放回托盘，收好了随身物品。',
    ],
    ['路边的拾枝花店', '停在白色花束前，看了一会儿。', '选了一小束花，请店员包好。'],
    ['街边的鲜果小铺', '在水果架前挑了些当季水果。', '结好账，把水果装进袋子。'],
  ];
  const route = plan.item === 'book' ? routes[0]! : pick(routes);
  const detail: Partial<Record<DailyKind, string[][]>> = {
    wake: [
      ['收好早餐餐具', '把餐具洗好，擦了擦厨房台面。'],
      ['出门前整理', '整理好衣领，把钥匙收进了口袋。'],
    ],
    work: [
      pick([
        ['翻看工作资料', '把今天要看的资料逐页摊开。'],
        ['核对会议安排', '在桌前核对了今天的会议时间。'],
      ]),
      ['工作间隙', '放下笔，喝了口水，再接着看下一页。'],
    ],
    lunch: [['收拾午餐', '收好了餐具，在窗边站了一会儿。']],
    afternoon: [
      pick([
        ['整理文件', '把改好的几页文件放进文件夹。'],
        ['结束一场会议', '合上会议记录，把需要继续处理的事记在一旁。'],
      ]),
      ['准备出门', '保存了手边的工作，把桌面收整齐。'],
    ],
    outing: [
      [`走进${route[0]}`, `推门走进${route[0]}。`],
      ['在店里停留', route[1]!],
      ['准备离店', route[2]!],
      [`离开${route[0]}`, `从${route[0]}出来，沿原路慢慢往回走。`],
      ['回到家', '开门进屋，把随身物品放好，洗了手。'],
    ],
    dinner: [
      ['整理厨房', '把用过的厨具洗好，擦干放回原处。'],
      ['晚餐之后', '给自己倒了杯温水，把餐桌收干净。'],
    ],
    rest: [
      pick([
        ['翻几页书', '坐到灯下，接着翻上次没看完的几页。'],
        ['听完一首曲子', '把音量调低，安静地听完一首曲子。'],
      ]),
      ['准备休息', '合上手边的东西，把明天要用的物品放好。'],
    ],
  };
  const cores = plan.events.filter((e) => !e.detail);
  const additions: DailyEvent[] = [];
  for (let i = 0; i < cores.length; i++) {
    const parent = cores[i]!;
    if ((onlyKind && parent.kind !== onlyKind) || Date.parse(parent.occurredAt) <= after) continue;
    if (parent.kind === 'outing') {
      parent.title = '出门走走';
      parent.text = departureText(plan.item);
    }
    const next = cores[i + 1];
    if (!next) continue;
    const start = Date.parse(parent.occurredAt),
      end = Date.parse(next.occurredAt),
      steps = detail[parent.kind] ?? [];
    if (end - start < (steps.length + 1) * 60000) continue;
    steps.forEach(([title, text], n) => {
      const fraction = (n + 0.7 + random() * 0.5) / (steps.length + 1);
      additions.push({
        id: randomUUID(),
        day: parent.day,
        kind: parent.kind,
        title: title!,
        text: text!,
        occurredAt: new Date(start + (end - start) * fraction).toISOString(),
        item: parent.kind === 'outing' ? plan.item : null,
        reaction: null,
        detail: true,
      });
    });
  }
  plan.events = [...plan.events, ...additions].sort((a, b) =>
    a.occurredAt.localeCompare(b.occurredAt),
  );
  plan.detailsVersion = 1;
  return plan;
}
