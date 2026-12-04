import { continueSmallThings, type SmallThing } from './daily-continuity.js';
import { refineShares, type RecentShare } from './daily-shares.js';
import { randomUUID } from 'node:crypto';
import type { DailyKind, DailySettings } from '@bys/shared';
import { makeDailyPlan, departureText, type DailyPlan } from './daily-plan.js';

type LifeEvent = DailyPlan['events'][number];
export type Reading = NonNullable<LifeEvent['reading']>;
export interface LifeContext {
  reading?: Reading;
  recentShares?: RecentShare[];
  smallThings?: SmallThing[];
}
type Step = {
  title: string;
  text: string;
  moment?: string;
  chance?: number;
  activity?: string;
  reading?: Reading;
};
const steps = (...entries: Step[]) => entries;
const routes = [
  {
    id: 'books',
    place: '街角的青禾书店',
    stay: '在随笔书架前翻书',
    text: '在随笔书架前翻了几页书。',
    moment: '这一页的译法挺有意思。',
    purchase: '买了一枚书签',
    bought: '选了一枚纸质书签。',
    home: '把新书签放进书里',
    follow: '新书签夹在这里，省得再找。',
  },
  {
    id: 'coffee',
    place: '巷口的木窗咖啡馆',
    stay: '在咖啡馆坐一会儿',
    text: '坐在窗边，喝了一杯不加糖的咖啡。',
    moment: '这杯苦得很直接。',
    purchase: '收好杯子和随身物品',
    bought: '把杯子放回托盘，收好了随身物品。',
    home: '收好外出的随身物品',
    follow: '回家后把随身物品放回原处。',
  },
  {
    id: 'flowers',
    place: '路边的拾枝花店',
    stay: '在花店挑花',
    text: '在花架前挑了一小束花。',
    moment: '这束花的香味很淡。',
    purchase: '买好一小束花',
    bought: '选好一束花，请店员包好。',
    home: '把带回来的花插好',
    follow: '花插好了，比在店里看着精神。',
  },
  {
    id: 'fruit',
    place: '街边的鲜果小铺',
    stay: '在水果架前挑水果',
    text: '在水果架前挑了一袋橘子。',
    moment: '挑到一颗很圆的橘子。',
    purchase: '买好一袋橘子',
    bought: '买好橘子，收进袋子。',
    home: '把带回来的橘子洗好',
    follow: '刚剥的这个橘子挺甜。',
  },
  {
    id: 'groceries',
    place: '街角的小菜店',
    stay: '挑选晚餐要用的食材',
    text: '挑了些蘑菇，准备晚餐时用。',
    moment: '今天这盒蘑菇长得很整齐。',
    purchase: '买好晚餐用的蘑菇',
    bought: '买好蘑菇，收进袋子。',
    home: '把带回来的蘑菇放好',
    follow: '蘑菇下锅后，香味就出来了。',
  },
  {
    id: 'park',
    place: '街角的小公园',
    stay: '在公园长椅上坐一会儿',
    text: '沿小路走了一段，在长椅上坐了坐。',
    moment: '这边的树影刚好落在长椅上。',
    purchase: '准备从公园回家',
    bought: '起身收好随身物品，准备回家。',
    home: '收好外出的随身物品',
    follow: '坐下来才发现，刚才走得有点远。',
  },
];

export function makeLivingPlan(
  day: string,
  settings: DailySettings,
  context: LifeContext = {},
  random = Math.random,
): DailyPlan {
  const plan = evolveDailyLife(makeDailyPlan(day, settings), -Infinity, context, random);
  continueSmallThings(plan, -Infinity, context.smallThings ?? [], random);
  refineShares(plan, -Infinity, context.recentShares ?? [], random);
  return plan;
}

// Draw once under the daily_settings lock, then persist the result in daily_days.
// The author's document supplies ideas only; these are original application templates.
export function evolveDailyLife(
  plan: DailyPlan,
  after: number,
  context: LifeContext = {},
  random = Math.random,
): DailyPlan {
  if (plan.lifeVersion) return plan;
  const pick = <T>(values: T[]) =>
    values[Math.min(values.length - 1, Math.floor(random() * values.length))]!;
  const day = plan.events[0]!.day;
  const weekday = new Date(`${day}T12:00:00+08:00`).getUTCDay();
  const weekend = weekday === 0 || weekday === 6;
  const cores = plan.events.filter((event) => !event.detail);
  const core = (kind: DailyKind) => cores.find((event) => event.kind === kind)!;
  const mutable = (event: LifeEvent) => Date.parse(event.occurredAt) > after;
  // Keep an outing already in progress intact. A new route is chosen only before departure.
  const newOuting = mutable(core('outing'));
  const canVisit =
    newOuting &&
    Date.parse(core('dinner').occurredAt) - Date.parse(core('outing').occurredAt) >= 30 * 60000;
  const route =
    plan.item === 'book'
      ? pick(routes.filter((r) => ['books', 'coffee', 'park'].includes(r.id)))
      : pick(routes);
  plan.lifeRoute = canVisit ? route.id : newOuting ? 'walk' : undefined;
  const priorReading = context.reading;
  const book = priorReading?.book ?? pick(['随笔集', '音乐随笔', '摄影集']);
  let page = priorReading?.page ?? 0;
  const read = (title: string): Step => {
    page += pick([4, 6, 8]);
    return {
      title,
      text: `${priorReading ? '接着看' : '翻看'}${book}，读到第${page}页。`,
      moment: '看到这里，想再翻一页。',
      chance: 0.4,
      reading: { book, page },
    };
  };
  const homeMorning = weekend && mutable(core('work'));
  const homeAfternoon = weekend && mutable(core('afternoon'));
  const activity: Partial<Record<DailyKind, Step[]>> = {
    wake: pick([
      steps({ title: '收好早餐餐具', text: '洗好餐具，擦干厨房台面。' }),
      steps({
        title: '把明天要用的咖啡豆收好',
        text: '收好咖啡豆，擦了擦台面。',
        moment: '袋口一开，咖啡的香味就出来了。',
        chance: 0.25,
      }),
    ]),
    work: homeMorning
      ? steps({ ...read('在家翻几页书'), activity: '在家看书' })
      : pick([
          steps(
            { title: '审阅项目资料', text: '把待确认的几页资料摊开。' },
            { title: '核对项目进度', text: '核对项目记录，标出需要跟进的部分。' },
          ),
          steps(
            { title: '准备会议资料', text: '整理会议要用的资料。' },
            {
              title: '开会',
              text: '按安排参加上午的会议。',
              moment: '会议室的空调有点冷。',
              chance: 0.2,
            },
            { title: '整理会议记录', text: '会议结束，把后续事项记好。' },
          ),
          steps(
            { title: '处理工作邮件', text: '处理需要回复的工作邮件。' },
            {
              title: '工作间隙',
              text: '暂时放下工作，喝了点水。',
              moment: '这杯水已经凉了。',
              chance: 0.2,
            },
          ),
        ]),
    lunch: pick([
      steps({ title: '收拾午餐餐具', text: '洗好午餐用过的餐具。' }),
      steps({
        title: '午餐后休息一会儿',
        text: '收好餐具，留一点休息时间。',
        activity: '休息一会儿',
      }),
      [],
    ]),
    afternoon: homeAfternoon
      ? pick([
          steps({
            title: '在家听完一首曲子',
            text: '把音量调低，听完一首钢琴曲。',
            moment: '刚才那一段，想再听一次。',
            chance: 0.4,
            activity: '在家休息',
          }),
          steps({
            title: '在家整理书架',
            text: '把书架上几本书放回原位。',
            moment: '找到了夹在书里的旧书签。',
            chance: 0.3,
            activity: '在家休息',
          }),
          [],
        ])
      : pick([
          steps(
            { title: '整理文件', text: '把修改过的文件逐一收好。' },
            { title: '准备收工', text: '保存工作，把明天要处理的事项记好。' },
          ),
          steps(
            { title: '核对明天的会议安排', text: '核对已有的会议安排。' },
            {
              title: '留一段工作间隙',
              text: '暂时没有会议，留一点空闲时间。',
              activity: '工作间隙',
            },
          ),
          steps({ title: '跟进项目资料', text: '核对项目资料的更新。' }),
        ]),
    outing: canVisit
      ? steps(
          {
            title: `走进${route.place}`,
            text: `走进${route.place}。`,
            moment: route.id === 'park' ? '这边比街上安静一点。' : '推门时，铃铛响了一下。',
            chance: 0.3,
          },
          {
            title: route.stay,
            text: route.text,
            moment: route.moment,
            chance: 0.5,
            activity: route.id === 'park' ? '在公园休息' : undefined,
          },
          { title: route.purchase, text: route.bought },
          { title: `离开${route.place}`, text: `离开${route.place}，往家走。` },
          { title: '回到家', text: '回到家，把外出的物品放好。' },
        )
      : [],
    dinner: steps(
      ...(canVisit && ['flowers', 'fruit', 'books'].includes(route.id)
        ? [
            {
              title: route.home,
              text: route.id === 'fruit' ? '洗好橘子，剥开尝了一个。' : `${route.home}。`,
              moment: route.follow,
              chance: 0.4,
            },
          ]
        : []),
      { title: pick(['收拾厨房', '擦干厨房台面']), text: '把用过的厨具洗净，收拾好厨房。' },
    ),
    rest: pick([
      steps(read('接着看一会儿书')),
      steps({
        title: '听一段钢琴曲',
        text: '把音量调低，听完一段钢琴曲。',
        moment: '这个地方的停顿，挺有意思。',
        chance: 0.35,
      }),
      [],
    ]),
  };
  // Only retain published details, or the remainder of an outing already underway.
  plan.events = plan.events.filter(
    (event) => !event.detail || !mutable(event) || (event.kind === 'outing' && !newOuting),
  );
  const body: Record<DailyKind, Step> = {
    wake: pick([
      {
        title: '早晨的厨房',
        text: '煎好鸡蛋，给自己倒了杯咖啡。',
        moment: '蛋黄煎得刚好。',
        chance: 0.2,
      },
      {
        title: '吃早餐',
        text: '烤好面包，吃完早餐。',
        moment: '这片面包烤得有点脆。',
        chance: 0.2,
      },
    ]),
    work: homeMorning
      ? {
          title: '在家留一段自己的时间',
          text: '上午留在家里，暂时没有工作安排。',
          activity: '在家休息',
        }
      : { title: '开始今天的工作', text: '开始处理今天的工作。', activity: '在工作' },
    lunch: pick([
      { title: '吃午餐', text: '给自己做了一份番茄意面。', moment: '番茄酱有点酸。', chance: 0.3 },
      {
        title: '吃午餐',
        text: '做了一份蘑菇烩饭当午餐。',
        moment: '蘑菇的味道很香。',
        chance: 0.3,
      },
    ]),
    afternoon: homeAfternoon
      ? { title: '在家慢慢安排下午', text: '下午留在家里，没有另排事情。', activity: '在家休息' }
      : { title: '继续下午的工作', text: '继续处理下午的工作。', activity: '在工作' },
    outing: {
      title: '出门走走',
      text: departureText(plan.item),
      moment: departureMoment(plan.item),
      chance: 0.25,
      activity: '出门走走',
    },
    dinner:
      canVisit && route.id === 'groceries'
        ? {
            title: '用买回来的蘑菇做晚餐',
            text: '用外出时买回来的蘑菇做晚餐。',
            moment: route.follow,
            chance: 0.5,
          }
        : pick([
            {
              title: '准备晚餐',
              text: '煮了汤，准备吃晚餐。',
              moment: '锅里的汤还在冒热气。',
              chance: 0.3,
            },
            {
              title: '厨房里的晚餐',
              text: '准备好晚餐，收好剩余食材。',
              moment: '刚试了一口酱汁。还不错。',
              chance: 0.3,
            },
          ]),
    rest: { title: '晚间休息', text: '坐下来休息，暂时没有别的安排。', activity: '休息一会儿' },
    sleep: {
      title: '准备睡觉',
      text: '收好手边的东西，关灯休息。',
      moment: '灯关了，有点困。',
      chance: 0.15,
      activity: '睡觉了',
    },
  };
  for (let i = 0; i < cores.length; i++) {
    const anchor = cores[i]!;
    if (mutable(anchor)) {
      const entry = body[anchor.kind];
      Object.assign(anchor, {
        title: entry.title,
        text: entry.text,
        activity: entry.activity,
        moment: chooseMoment(entry, random),
      });
    }
    if (anchor.kind === 'outing' && !newOuting) continue;
    const next = cores[i + 1];
    if (!next || !mutable(anchor)) continue;
    const entries = activity[anchor.kind] ?? [];
    const start = Date.parse(anchor.occurredAt),
      end = Date.parse(next.occurredAt);
    if (end - start < (entries.length + 1) * 60000) continue;
    entries.forEach((entry, n) => {
      const time = start + ((n + 0.65 + random() * 0.3) / (entries.length + 1)) * (end - start);
      if (time <= after) return;
      plan.events.push({
        id: randomUUID(),
        day,
        kind: anchor.kind,
        title: entry.title,
        text: entry.text,
        occurredAt: new Date(time).toISOString(),
        item: anchor.kind === 'outing' ? plan.item : null,
        reaction: null,
        detail: true,
        activity: entry.activity,
        reading: entry.reading,
        moment: chooseMoment(entry, random),
      });
    });
  }
  plan.events.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  let lastShared = -Infinity;
  for (const event of plan.events) {
    if (!mutable(event)) {
      if (event.moment !== null) lastShared = Date.parse(event.occurredAt);
      continue;
    }
    if (event.moment && Date.parse(event.occurredAt) - lastShared < 45 * 60000) event.moment = null;
    if (event.moment) lastShared = Date.parse(event.occurredAt);
  }
  plan.lifeVersion = 1;
  improveDaytimeSharing(plan, after, random);
  return plan;
}

// Supplement only suitable, not-yet-shared daytime observations. Run once under
// the plan lock; polling must never reroll a saved choice or rewrite past events.
export function improveDaytimeSharing(plan: DailyPlan, after: number, random = Math.random) {
  if (plan.daytimeShareVersion) return false;
  const candidates: Record<string, string> = {
    早晨的厨房: '蛋黄煎得刚好。',
    吃早餐: '这片面包烤得有点脆。',
    把明天要用的咖啡豆收好: '袋口一开，咖啡的香味就出来了。',
    开会: '会议室的空调有点冷。',
    工作间隙: '这杯水已经凉了。',
    午餐后休息一会儿: '坐一会儿，感觉舒服多了。',
    在家听完一首曲子: '刚才那一段，想再听一次。',
    在家整理书架: '找到了夹在书里的旧书签。',
    整理文件: '文件的边角有点卷了。',
    留一段工作间隙: '暂时清静了一会儿。',
  };
  const selected = plan.events
    .filter((e) => e.moment !== null)
    .map((e) => Date.parse(e.occurredAt));
  for (const event of plan.events) {
    const time = Date.parse(event.occurredAt);
    const hour = new Date(time).getUTCHours();
    // Stored timestamps are UTC; the intended daytime is 07:00–18:00 Shanghai.
    const localHour = (hour + 8) % 24;
    if (time <= after || event.moment !== null || localHour < 7 || localHour >= 18) continue;
    const candidate = event.reading
      ? '看到这里，想再翻一页。'
      : event.title === '吃午餐'
        ? event.text.includes('蘑菇')
          ? '蘑菇的味道很香。'
          : '番茄酱有点酸。'
        : candidates[event.title];
    if (!candidate || selected.some((saved) => Math.abs(saved - time) < 45 * 60000)) continue;
    if (random() < 0.55) {
      event.moment = candidate;
      selected.push(time);
    }
  }
  plan.daytimeShareVersion = 1;
  return true;
}
function chooseMoment(step: Step, random: () => number) {
  return step.moment && random() < (step.chance ?? 0) ? step.moment : null;
}
function departureMoment(item: DailyPlan['item']) {
  return item
    ? {
        book: '带了书，包比平时沉一点。',
        camera: '相机的背带滑下来了。',
        umbrella: '伞柄握在手里，有点凉。',
        scarf: '围巾带上了，风有点大。',
        pen: '钢笔握在手里，有点凉。',
        earphones: '耳机刚好放到喜欢的那段。',
        bag: '折叠袋塞进口袋，鼓了一小块。',
        wipes: '湿巾放进口袋，鼓了一小块。',
      }[item]
    : '外面有一点风。';
}
export function updateLivingItem(plan: DailyPlan, after: number) {
  for (const event of plan.events) {
    if (event.kind !== 'outing' || Date.parse(event.occurredAt) <= after) continue;
    event.item = plan.item;
    if (!event.detail) {
      event.text = departureText(plan.item);
      if (event.moment) event.moment = departureMoment(plan.item);
    }
  }
}
export function publishedLifeMoment(
  plan: DailyPlan | undefined,
  event: { id: string; text: string },
): string | null {
  const selected = plan?.events.find((entry) => entry.id === event.id)?.moment;
  return selected === undefined ? event.text : selected;
}
