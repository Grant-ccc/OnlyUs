import { randomUUID, createHash, randomInt } from 'node:crypto';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import {
  JournalStateSchema,
  type JournalState,
  type JournalCommand,
  type JournalSnapshot,
} from '@bys/shared';
import { LOCAL_RELATIONSHIP, StoreError } from './store.js';
import type { DailyCompanion } from './daily.js';
import { shanghaiDay, type DailyPlan } from './daily-plan.js';
import { publishedLifeMoment } from './daily-life.js';

export class MysqlJournal {
  constructor(
    private pool: Pool,
    private daily: DailyCompanion,
    private relationship = LOCAL_RELATIONSHIP,
    private clock = () => new Date(),
  ) {}
  async read(): Promise<JournalSnapshot> {
    const daily = await this.daily.read();
    const initial: JournalState = {
      avatar: 'forest',
      posts: [],
      replies: {},
      habits: ['喝水', '运动', '睡觉'].map((name) => ({ id: randomUUID(), name })),
      checks: [],
      memos: [],
    };
    await this.pool.execute(
      'INSERT IGNORE INTO journal_states (relationship_id,state) VALUES (?,?)',
      [this.relationship, JSON.stringify(initial)],
    );
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT version,state FROM journal_states WHERE relationship_id=?',
      [this.relationship],
    );
    const row = rows[0]!;
    const [reads] = await this.pool.execute<RowDataPacket[]>(
      'SELECT event_id FROM journal_reads WHERE relationship_id=?',
      [this.relationship],
    );
    const [replyReads] = await this.pool.execute<RowDataPacket[]>(
      'SELECT post_id FROM journal_reply_reads WHERE relationship_id=?',
      [this.relationship],
    );
    const [events] = await this.pool.execute<RowDataPacket[]>(
      "SELECT id,text,occurred_at,DATE_FORMAT(day_key,'%Y-%m-%d') AS day FROM daily_events WHERE relationship_id=? AND occurred_at<=? ORDER BY occurred_at DESC,id DESC LIMIT 200",
      [this.relationship, this.clock()],
    );
    const days = [...new Set(events.map((event) => event.day))];
    const [plans] = days.length
      ? await this.pool.execute<RowDataPacket[]>(
          `SELECT DATE_FORMAT(day_key,'%Y-%m-%d') AS day,plan FROM daily_days WHERE relationship_id=? AND day_key IN (${days.map(() => '?').join(',')})`,
          [this.relationship, ...days],
        )
      : [[]];
    const byDay = new Map<string, DailyPlan>(
      plans.map((entry) => [
        entry.day,
        typeof entry.plan === 'string' ? JSON.parse(entry.plan) : entry.plan,
      ]),
    );
    const state = JournalStateSchema.parse(
      typeof row.state === 'string' ? JSON.parse(row.state) : row.state,
    );
    const [jobs] = await this.pool.execute<RowDataPacket[]>(
      'SELECT post_id,state,reply_text,finished_at FROM journal_reply_jobs WHERE relationship_id=?',
      [this.relationship],
    );
    for (const post of state.posts) {
      const job = jobs.find((j) => j.post_id === post.id);
      if (job) {
        post.replyStatus = job.state;
        if (job.state === 'succeeded' && job.reply_text)
          post.characterReply = {
            text: job.reply_text,
            createdAt: new Date(job.finished_at).toISOString(),
          };
      }
    }
    return {
      readIds: reads.map((r) => r.event_id),
      replyReadIds: replyReads.map((r) => r.post_id),
      version: row.version,
      state,
      daily,
      published: events.flatMap((e) => {
        const text = publishedLifeMoment(byDay.get(e.day), e as { id: string; text: string });
        return text === null
          ? []
          : [
              {
                id: e.id,
                text,
                day: e.day,
                createdAt: new Date(e.occurred_at).toISOString(),
              },
            ];
      }),
    };
  }
  async markRead(ids: string[], replyIds: string[] = []) {
    // Read receipts do not change the journal write version or block a reply.
    for (const id of ids)
      await this.pool.execute(
        `INSERT IGNORE INTO journal_reads(relationship_id,event_id)
         SELECT relationship_id,id FROM daily_events WHERE id=? AND relationship_id=? AND occurred_at<=?`,
        [id, this.relationship, this.clock()],
      );
    // Viewing an original post cannot acknowledge a later character reply.
    for (const id of replyIds)
      await this.pool.execute(
        `INSERT IGNORE INTO journal_reply_reads(relationship_id,post_id)
         SELECT relationship_id,post_id FROM journal_reply_jobs
         WHERE post_id=? AND relationship_id=? AND state='succeeded' AND finished_at<=? AND reply_text IS NOT NULL`,
        [id, this.relationship, this.clock()],
      );
    return { ok: true };
  }
  async act(input: JournalCommand) {
    await this.read();
    const db = await this.pool.getConnection();
    try {
      await db.beginTransaction();
      const [rows] = await db.execute<RowDataPacket[]>(
        'SELECT version,state FROM journal_states WHERE relationship_id=? FOR UPDATE',
        [this.relationship],
      );
      const hash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
      const [seen] = await db.execute<RowDataPacket[]>(
        'SELECT body_hash FROM journal_requests WHERE relationship_id=? AND request_id=?',
        [this.relationship, input.requestId],
      );
      if (seen[0]) {
        if (seen[0].body_hash !== hash)
          throw new StoreError('REQUEST_CONFLICT', '请求标识已用于其他操作，请刷新后重试。');
        await db.commit();
      } else {
        if (rows[0]!.version !== input.version)
          throw new StoreError('REQUEST_CONFLICT', '手账已更新，请刷新后再操作。');
        const state = JournalStateSchema.parse(
          typeof rows[0]!.state === 'string' ? JSON.parse(rows[0]!.state) : rows[0]!.state,
        );
        const now = this.clock(),
          day = shanghaiDay(now),
          createdAt = now.toISOString(),
          a = input.action;
        const conflict = (message: string): never => {
          throw new StoreError('REQUEST_CONFLICT', message);
        };
        switch (a.type) {
          case 'avatar':
            state.avatar = a.theme;
            break;
          case 'post': {
            if (state.posts.length >= 5000) conflict('记录较多，请先导出整理后再新增。');
            if (
              a.mood !== undefined &&
              state.posts.some((p) => p.day === day && p.mood !== undefined)
            )
              conflict('今天已经记录过心情。');
            const postId = randomUUID();
            state.posts.unshift({
              id: postId,
              text: a.text,
              ...(a.mood === undefined ? {} : { mood: a.mood }),
              createdAt,
              day,
            });
            await db.execute(
              'INSERT INTO journal_reply_jobs (post_id,relationship_id,due_at) VALUES (?,?,?)',
              [postId, this.relationship, new Date(now.getTime() + randomInt(30, 91) * 1000)],
            );
            break;
          }
          case 'reply': {
            const [events] = await db.execute<RowDataPacket[]>(
              'SELECT id FROM daily_events WHERE id=? AND relationship_id=? AND occurred_at<=?',
              [a.eventId, this.relationship, now],
            );
            if (!events[0]) throw new StoreError('NOT_FOUND', '这条内容不存在或尚未发生。');
            if (state.replies[a.eventId]) conflict('这条内容已经回复过了。');
            state.replies[a.eventId] = { text: a.text, createdAt };
            await db.execute(
              'INSERT IGNORE INTO journal_reads(relationship_id,event_id) VALUES (?,?)',
              [this.relationship, a.eventId],
            );
            break;
          }
          case 'habit-add':
            if (state.habits.length >= 30) conflict('最多保留 30 项习惯。');
            if (state.habits.some((h) => h.name === a.name)) conflict('已经有这项习惯了。');
            state.habits.push({ id: randomUUID(), name: a.name, icon: a.icon });
            break;
          case 'habit-remove':
            state.habits = state.habits.filter((h) => h.id !== a.id);
            break;
          case 'habit-check': {
            const habit = state.habits.find((h) => h.id === a.id);
            if (!habit) throw new StoreError('NOT_FOUND', '这项习惯已移除。');
            if (!state.checks.some((c) => c.habitId === a.id && c.day === day))
              state.checks.push({
                id: randomUUID(),
                habitId: a.id,
                characterReaction: (['heart', 'like', 'cheer', 'highfive'] as const)[
                  Math.floor(Math.random() * 4)
                ],
                name: habit.name,
                day,
                createdAt,
              });
            break;
          }
          case 'memo-add':
            if (state.memos.length >= 1000) conflict('约定较多，请先整理。');
            state.memos.unshift({
              id: randomUUID(),
              text: a.text,
              done: false,
              createdAt,
              dueDate: a.dueDate,
            });
            break;
          case 'memo-check': {
            const memo = state.memos.find((m) => m.id === a.id);
            if (!memo) throw new StoreError('NOT_FOUND', '这条约定已不存在。');
            if (a.done && !memo.done) memo.completedAt = createdAt;
            if (!a.done) delete memo.completedAt;
            memo.done = a.done;
            break;
          }
          case 'memo-reflection': {
            const memo = state.memos.find((m) => m.id === a.id);
            if (!memo) throw new StoreError('NOT_FOUND', '这条约定已不存在。');
            if (!memo.done) conflict('完成约定后再写心得。');
            memo.reflection = a.reflection;
            break;
          }
        }
        await db.execute(
          'UPDATE journal_states SET state=?,version=version+1 WHERE relationship_id=?',
          [JSON.stringify(state), this.relationship],
        );
        await db.execute(
          'INSERT INTO journal_requests (relationship_id,request_id,body_hash) VALUES (?,?,?)',
          [this.relationship, input.requestId, hash],
        );
        await db.commit();
      }
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
    return this.read();
  }
}
