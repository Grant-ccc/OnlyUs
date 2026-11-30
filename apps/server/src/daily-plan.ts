import { randomUUID } from 'node:crypto';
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
export function outingText(day: string, item: DailyItem) {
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
  item: DailyItem;
  events: DailyEvent[];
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
  return {
    schedule: settings.schedule,
    item: settings.nextItem,
    events: DAILY_SLOTS.map(([kind]) => ({
      id: randomUUID(),
      day,
      kind,
      title: content[kind][0],
      text: content[kind][1],
      occurredAt: atTime(day, settings.schedule[kind]),
      item: kind === 'outing' ? settings.nextItem : null,
      reaction: null,
    })),
  };
}
export function currentDailyState(plan: DailyPlan, day: string, now: Date) {
  const last = plan.events.filter((e) => Date.parse(e.occurredAt) <= now.getTime()).at(-1);
  const next = plan.events.find((e) => Date.parse(e.occurredAt) > now.getTime());
  return {
    kind: last?.kind ?? ('sleep' as DailyKind),
    label: dailyLabels[last?.kind ?? 'sleep'],
    since: last?.occurredAt ?? atTime(day, '00:00'),
    nextAt: next?.occurredAt ?? atTime(nextDay(day), plan.schedule.wake),
  };
}
