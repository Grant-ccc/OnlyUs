import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import {
  DEFAULT_DAILY_SCHEDULE,
  DailySettingsSchema,
  type DailyEvent,
  type DailyReaction,
  type DailySettings,
  type DailySnapshot,
} from '@bys/shared';
import { continueSmallThings, smallThingsFromHistory } from './daily-continuity.js';
import { refineShares, shareScene, type RecentShare } from './daily-shares.js';
import { LOCAL_RELATIONSHIP, StoreError } from './store.js';
import {
  currentDailyState,
  refreshMomentStyle,
  enrichDailyPlan,
  departureText,
  nextDay,
  shanghaiDay,
  type DailyPlan,
} from './daily-plan.js';
import {
  evolveDailyLife,
  improveDaytimeSharing,
  makeLivingPlan,
  updateLivingItem,
  type LifeContext,
  type Reading,
} from './daily-life.js';

export interface DailyCompanion {
  advance(): Promise<void>;
  read(day?: string): Promise<DailySnapshot>;
  react(id: string, reaction: DailyReaction): Promise<DailySnapshot>;
  configure(input: DailySettings): Promise<DailySnapshot>;
}
function json<T>(value: T | string): T {
  return typeof value === 'string' ? JSON.parse(value) : value;
}
function toEvent(row: RowDataPacket): DailyEvent {
  return {
    id: row.id,
    day: row.day,
    kind: row.kind,
    title: row.title,
    text: row.text,
    occurredAt: new Date(row.occurred_at).toISOString(),
    item: row.item,
    reaction: row.reaction,
    detail: !!row.is_detail,
  };
}
export class MysqlDailyCompanion implements DailyCompanion {
  constructor(
    private pool: Pool,
    private relationshipId = LOCAL_RELATIONSHIP,
    private clock: () => Date = () => new Date(),
  ) {}
  private async lifeContext(db: PoolConnection, today: string): Promise<LifeContext> {
    const [plans] = await db.execute<RowDataPacket[]>(
      'SELECT plan FROM daily_days WHERE relationship_id=? AND day_key<? ORDER BY day_key DESC LIMIT 7',
      [this.relationshipId, today],
    );
    const [published] = await db.execute<RowDataPacket[]>(
      'SELECT id FROM daily_events WHERE relationship_id=? AND day_key<? AND day_key>=DATE_SUB(?,INTERVAL 14 DAY)',
      [this.relationshipId, today, today],
    );
    const ids = new Set(published.map((row) => row.id));
    const recentShares: RecentShare[] = [];
    let lastReading: Reading | undefined;
    const pastEvents: DailyPlan['events'] = [];
    for (const row of plans) {
      const plan = json<DailyPlan>(row.plan);
      pastEvents.push(...plan.events.filter((event) => ids.has(event.id)));
      recentShares.push(
        ...plan.events
          .filter((event) => ids.has(event.id) && event.moment !== null)
          .map((event) => ({
            day: event.day,
            text: event.moment ?? event.text,
            topic: event.shareTopic ?? shareScene(event)?.topic,
          })),
      );
      const latest = [...plan.events].reverse().find((event) => ids.has(event.id) && event.reading);
      const reading: Reading | undefined = latest?.reading;
      if (
        reading &&
        typeof reading.book === 'string' &&
        reading.book.length <= 40 &&
        Number.isSafeInteger(reading.page) &&
        reading.page >= 0 &&
        reading.page < 100000
      )
        lastReading ??= reading;
    }
    return { reading: lastReading, recentShares, smallThings: smallThingsFromHistory(pastEvents) };
  }
  private async transactionOnce<T>(
    action: (db: PoolConnection, now: Date, plan: DailyPlan, settings: DailySettings) => Promise<T>,
  ) {
    const db = await this.pool.getConnection();
    try {
      await db.execute(
        'INSERT IGNORE INTO daily_settings (relationship_id,next_item,schedule) VALUES (?,?,?)',
        [this.relationshipId, null, JSON.stringify(DEFAULT_DAILY_SCHEDULE)],
      );
      // Commit initialization before taking the exclusive lock: INSERT IGNORE in
      // the same transaction would allow concurrent shared-lock upgrades to deadlock.
      await db.beginTransaction();
      // One lock per relationship serializes ticks, reads, item choices and reactions across processes.
      const [settingsRows] = await db.execute<RowDataPacket[]>(
        'SELECT * FROM daily_settings WHERE relationship_id=? FOR UPDATE',
        [this.relationshipId],
      );
      const row = settingsRows[0]!;
      const settings = DailySettingsSchema.parse({
        version: row.version,
        nextItem: row.next_item,
        schedule: json(row.schedule),
      });
      const now = this.clock(),
        today = shanghaiDay(now);
      const [existing] = await db.execute<RowDataPacket[]>(
        'SELECT plan FROM daily_days WHERE relationship_id=? AND day_key=?',
        [this.relationshipId, today],
      );
      let todayPlan: DailyPlan;
      const savedPlan = existing[0] ? json<DailyPlan>(existing[0].plan) : undefined;
      // Recover older days before choosing new content, without replaying today's
      // INSERT IGNORE loop twice on every regular poll.
      if (!savedPlan?.lifeVersion) await this.publishSavedPlans(db, now, settings, true);
      if (savedPlan) {
        todayPlan = savedPlan;
        let changed = false;
        if (!todayPlan.detailsVersion) {
          enrichDailyPlan(todayPlan, now.getTime());
          changed = true;
        }
        if (!todayPlan.momentVersion && !todayPlan.lifeVersion) {
          refreshMomentStyle(todayPlan, now.getTime());
          changed = true;
        }
        if (!todayPlan.momentVersion) {
          todayPlan.momentVersion = 1;
          changed = true;
        }
        if (!todayPlan.lifeVersion) {
          evolveDailyLife(todayPlan, now.getTime(), await this.lifeContext(db, today));
          changed = true;
        }
        if (improveDaytimeSharing(todayPlan, now.getTime())) changed = true;
        if (
          !todayPlan.continuityVersion &&
          continueSmallThings(
            todayPlan,
            now.getTime(),
            (await this.lifeContext(db, today)).smallThings ?? [],
          )
        )
          changed = true;
        if (
          !todayPlan.shareStyleVersion &&
          refineShares(todayPlan, now.getTime(), (await this.lifeContext(db, today)).recentShares)
        )
          changed = true;
        if (changed) {
          await db.execute(
            'UPDATE daily_days SET plan=?,completed=FALSE WHERE relationship_id=? AND day_key=?',
            [JSON.stringify(todayPlan), this.relationshipId, today],
          );
        }
      } else {
        todayPlan = makeLivingPlan(today, settings, await this.lifeContext(db, today));
        await db.execute('INSERT INTO daily_days (relationship_id,day_key,plan) VALUES (?,?,?)', [
          this.relationshipId,
          today,
          JSON.stringify(todayPlan),
        ]);
      }
      await this.publishSavedPlans(db, now, settings);
      const result = await action(db, now, todayPlan, settings);
      await db.commit();
      return result;
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
  }
  private async publishSavedPlans(
    db: PoolConnection,
    now: Date,
    settings: DailySettings,
    previousOnly = false,
  ) {
    const [unfinished] = await db.execute<RowDataPacket[]>(
      `SELECT DATE_FORMAT(day_key,'%Y-%m-%d') AS day,plan FROM daily_days WHERE relationship_id=? AND day_key${previousOnly ? '<' : '<='}? AND completed=FALSE ORDER BY day_key`,
      [this.relationshipId, shanghaiDay(now)],
    );
    for (const day of unfinished) {
      const plan = json<DailyPlan>(day.plan);
      const due = plan.events.filter((event) => Date.parse(event.occurredAt) <= now.getTime());
      for (const event of due) {
        const [inserted] = await db.execute<import('mysql2/promise').ResultSetHeader>(
          `INSERT IGNORE INTO daily_events (id,relationship_id,day_key,kind,title,text,occurred_at,item,is_detail)
             VALUES (?,?,?,?,?,?,?,?,?)`,
          [
            event.id,
            this.relationshipId,
            event.day,
            event.kind,
            event.title,
            event.text,
            new Date(event.occurredAt),
            event.item,
            event.detail ?? false,
          ],
        );
        if (
          inserted.affectedRows &&
          event.kind === 'outing' &&
          !event.detail &&
          event.item &&
          settings.nextItem === event.item
        ) {
          settings.nextItem = null;
          settings.version++;
          await db.execute(
            'UPDATE daily_settings SET next_item=NULL,version=? WHERE relationship_id=?',
            [settings.version, this.relationshipId],
          );
        }
      }
      if (due.length === plan.events.length)
        await db.execute(
          'UPDATE daily_days SET completed=TRUE WHERE relationship_id=? AND day_key=?',
          [this.relationshipId, day.day],
        );
    }
  }
  private async transaction<T>(
    action: (db: PoolConnection, now: Date, plan: DailyPlan, settings: DailySettings) => Promise<T>,
  ): Promise<T> {
    // MySQL can deadlock when independent relationships insert nearby secondary-index keys.
    // Only retry fully rolled-back database work; this path never calls a model.
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.transactionOnce(action);
      } catch (e) {
        if ((e as { code?: string }).code !== 'ER_LOCK_DEADLOCK' || attempt >= 2) throw e;
      }
    }
  }
  async advance() {
    await this.transaction(async () => {});
  }
  private async snapshot(
    db: PoolConnection,
    now: Date,
    plan: DailyPlan,
    settings: DailySettings,
    day = shanghaiDay(now),
  ): Promise<DailySnapshot> {
    const today = shanghaiDay(now);
    const [events] = await db.execute<RowDataPacket[]>(
      "SELECT *,DATE_FORMAT(day_key,'%Y-%m-%d') AS day FROM daily_events WHERE relationship_id=? AND day_key=? AND occurred_at<=? ORDER BY occurred_at,id",
      [this.relationshipId, day, now],
    );
    const [days] = await db.execute<RowDataPacket[]>(
      "SELECT DATE_FORMAT(day_key,'%Y-%m-%d') AS day FROM daily_days WHERE relationship_id=? AND day_key<=? ORDER BY day_key DESC LIMIT 14",
      [this.relationshipId, today],
    );
    return {
      serverTime: now.toISOString(),
      today,
      day,
      current: currentDailyState(plan, today, now),
      events: events.map(toEvent),
      days: days.map((r) => r.day),
      settings,
      nextOutingDay:
        Date.parse(plan.events.find((e) => e.kind === 'outing')!.occurredAt) > now.getTime()
          ? today
          : nextDay(today),
    };
  }
  async read(day?: string) {
    return this.transaction((db, now, plan, settings) =>
      this.snapshot(db, now, plan, settings, day),
    );
  }
  async react(id: string, reaction: DailyReaction) {
    return this.transaction(async (db, now, plan, settings) => {
      const [rows] = await db.execute<RowDataPacket[]>(
        "SELECT DATE_FORMAT(day_key,'%Y-%m-%d') AS day FROM daily_events WHERE id=? AND relationship_id=? AND occurred_at<=?",
        [id, this.relationshipId, now],
      );
      if (!rows[0]) throw new StoreError('NOT_FOUND', '这条动态暂时无法回应，请先刷新日常。');
      await db.execute('UPDATE daily_events SET reaction=? WHERE id=? AND relationship_id=?', [
        reaction,
        id,
        this.relationshipId,
      ]);
      return this.snapshot(db, now, plan, settings, rows[0].day);
    });
  }
  async configure(input: DailySettings) {
    return this.transaction(async (db, now, plan, settings) => {
      if (settings.version !== input.version)
        throw new StoreError('REQUEST_CONFLICT', '安排已在别处更新，请刷新日常后再选一次。');
      const updated = { ...input, version: settings.version + 1 };
      await db.execute(
        'UPDATE daily_settings SET version=?,next_item=?,schedule=? WHERE relationship_id=?',
        [updated.version, updated.nextItem, JSON.stringify(updated.schedule), this.relationshipId],
      );
      // Today's timetable is fixed. Only an outing that has not started may take the new item.
      const outing = plan.events.find((e) => e.kind === 'outing')!;
      if (Date.parse(outing.occurredAt) > now.getTime()) {
        const text = departureText(input.nextItem);
        Object.assign(outing, { title: '出门走走', text, item: input.nextItem });
        plan.item = input.nextItem;
        if (plan.lifeVersion) updateLivingItem(plan, now.getTime());
        else {
          plan.events = plan.events.filter((e) => !(e.kind === 'outing' && e.detail));
          enrichDailyPlan(plan, now.getTime(), Math.random, 'outing');
          refreshMomentStyle(plan, now.getTime());
        }
        await db.execute('UPDATE daily_days SET plan=? WHERE relationship_id=? AND day_key=?', [
          JSON.stringify(plan),
          this.relationshipId,
          shanghaiDay(now),
        ]);
      }
      return this.snapshot(db, now, plan, updated);
    });
  }
}
