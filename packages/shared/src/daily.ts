import { z } from 'zod';

export const DAILY_SLOTS = [
  ['wake', '起床'],
  ['work', '上午工作'],
  ['lunch', '午餐'],
  ['afternoon', '下午工作'],
  ['outing', '外出走走'],
  ['dinner', '晚餐'],
  ['rest', '晚间休息'],
  ['sleep', '睡觉'],
] as const;
export const DailyKindSchema = z.enum([
  'wake',
  'work',
  'lunch',
  'afternoon',
  'outing',
  'dinner',
  'rest',
  'sleep',
]);
export type DailyKind = z.infer<typeof DailyKindSchema>;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const DailyScheduleSchema = z
  .object({
    wake: time,
    work: time,
    lunch: time,
    afternoon: time,
    outing: time,
    dinner: time,
    rest: time,
    sleep: time,
  })
  .strict()
  .refine(
    (value) =>
      DAILY_SLOTS.every(([key], i) => i === 0 || value[key] > value[DAILY_SLOTS[i - 1]![0]]),
    '作息需要按一天中的先后顺序排列',
  );
export const DEFAULT_DAILY_SCHEDULE = {
  wake: '07:30',
  work: '09:00',
  lunch: '12:15',
  afternoon: '13:30',
  outing: '17:30',
  dinner: '19:00',
  rest: '21:30',
  sleep: '23:30',
};
export const DAILY_ITEMS = [
  { id: 'umbrella', name: '折叠伞', note: '出门时多带一份从容' },
  { id: 'book', name: '一本书', note: '等候时，翻几页也不错' },
  { id: 'camera', name: '相机', note: '把沿途的一点小事留下' },
  { id: 'pen', name: '钢笔', note: '随手记下想到的事' },
  { id: 'earphones', name: '耳机', note: '听一段喜欢的旋律' },
  { id: 'bag', name: '折叠袋', note: '装下顺路带回的小东西' },
  { id: 'wipes', name: '湿巾', note: '出门随手带上' },
  { id: 'scarf', name: '围巾', note: '风起时照顾好领口' },
] as const;
export const DailyItemSchema = z.enum([
  'umbrella',
  'book',
  'camera',
  'pen',
  'earphones',
  'bag',
  'wipes',
  'scarf',
]);
export type DailyItem = z.infer<typeof DailyItemSchema>;
export const DailyReactionSchema = z
  .enum(['heart', 'wave', 'hug', 'like', 'highfive', 'cheer', 'nice', 'wow'])
  .nullable();
export type DailyReaction = z.infer<typeof DailyReactionSchema>;
export const DailySettingsSchema = z.object({
  version: z.number().int().positive(),
  nextItem: DailyItemSchema.nullable(),
  schedule: DailyScheduleSchema,
});
export const DailySettingsInputSchema = DailySettingsSchema.strict();
export const DailyEventSchema = z.object({
  id: z.uuid(),
  day: z.iso.date(),
  kind: DailyKindSchema,
  title: z.string(),
  text: z.string(),
  occurredAt: z.iso.datetime(),
  item: DailyItemSchema.nullable(),
  reaction: DailyReactionSchema,
  detail: z.boolean().optional(),
});
export type DailyEvent = z.infer<typeof DailyEventSchema>;
export const DailySnapshotSchema = z.object({
  serverTime: z.iso.datetime(),
  today: z.iso.date(),
  day: z.iso.date(),
  current: z.object({
    kind: DailyKindSchema,
    label: z.string(),
    since: z.iso.datetime(),
    nextAt: z.iso.datetime().nullable(),
  }),
  events: z.array(DailyEventSchema),
  days: z.array(z.iso.date()),
  settings: DailySettingsSchema,
  nextOutingDay: z.iso.date(),
});
export type DailySnapshot = z.infer<typeof DailySnapshotSchema>;
export type DailySettings = z.infer<typeof DailySettingsSchema>;
