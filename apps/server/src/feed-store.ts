import { randomUUID } from 'node:crypto';
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import {
  FeedPageSchema,
  FeedPostCreateSchema,
  type FeedPage,
  type FeedPost,
  type FeedPostCreate,
  type FeedPublishResult,
} from '@bys/shared';
import { StoreError } from './store.js';

const fields = `p.id,p.author_type,p.text,p.created_at,p.version,j.state AS response_state`;
const cursorSchema = z.tuple([z.iso.datetime(), z.uuid()]);

const encodeCursor = (createdAt: string, id: string) =>
  Buffer.from(JSON.stringify([createdAt, id]), 'utf8').toString('base64url');

function decodeCursor(cursor: string) {
  let value: unknown;
  try {
    value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw new StoreError('INVALID_REQUEST', '动态分页游标无效。');
  }
  const parsed = cursorSchema.safeParse(value);
  if (!parsed.success) throw new StoreError('INVALID_REQUEST', '动态分页游标无效。');
  return { createdAt: parsed.data[0], id: parsed.data[1] };
}

function toPost(row: RowDataPacket): FeedPost {
  return {
    id: row.id,
    author: row.author_type,
    text: row.text,
    createdAt: new Date(row.created_at).toISOString(),
    version: row.version,
    responseState: row.response_state ?? null,
  };
}

async function findJoinedPost(
  connection: Pool | PoolConnection,
  relationship: string,
  id: string,
): Promise<FeedPost | null> {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT ${fields}
     FROM feed_posts p
     LEFT JOIN feed_response_jobs j
       ON j.relationship_id=p.relationship_id AND j.post_id=p.id
     WHERE p.relationship_id=? AND p.id=? AND p.deleted_at IS NULL`,
    [relationship, id],
  );
  return rows[0] ? toPost(rows[0]) : null;
}

async function joinedPost(connection: Pool | PoolConnection, relationship: string, id: string) {
  const post = await findJoinedPost(connection, relationship, id);
  if (!post) throw new StoreError('NOT_FOUND', '动态不存在。');
  return post;
}

function isDuplicate(error: unknown) {
  return error instanceof Error && 'code' in error && error.code === 'ER_DUP_ENTRY';
}

export class MysqlFeedStore {
  constructor(
    private pool: Pool,
    private relationship: string,
    private nextJobId: () => string = randomUUID,
  ) {}

  async list(input: { cursor?: string; limit: number }): Promise<FeedPage> {
    const cursor = input.cursor ? decodeCursor(input.cursor) : null;
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      `SELECT ${fields}
       FROM feed_posts p
       LEFT JOIN feed_response_jobs j
         ON j.relationship_id=p.relationship_id AND j.post_id=p.id
       WHERE p.relationship_id=? AND p.deleted_at IS NULL
       ${cursor ? 'AND (p.created_at < ? OR (p.created_at = ? AND p.id < ?))' : ''}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT ?`,
      cursor
        ? [this.relationship, cursor.createdAt, cursor.createdAt, cursor.id, input.limit + 1]
        : [this.relationship, input.limit + 1],
    );
    const hasMore = rows.length > input.limit;
    const pageRows = rows.slice(0, input.limit);
    const posts = pageRows.map(toPost);
    const last = posts.at(-1);
    return FeedPageSchema.parse({
      posts,
      nextCursor: hasMore && last ? encodeCursor(last.createdAt, last.id) : null,
      hasMore,
    });
  }

  async publishUser(input: FeedPostCreate): Promise<FeedPublishResult> {
    return this.publish(input, 'user');
  }

  async publishCharacter(input: FeedPostCreate): Promise<FeedPublishResult> {
    return this.publish(input, 'character');
  }

  private async publish(
    raw: FeedPostCreate,
    author: 'user' | 'character',
  ): Promise<FeedPublishResult> {
    const input = FeedPostCreateSchema.parse(raw);
    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();
      const [existing] = await connection.execute<RowDataPacket[]>(
        `SELECT author_type,text FROM feed_posts
         WHERE relationship_id=? AND id=? AND deleted_at IS NULL FOR UPDATE`,
        [this.relationship, input.id],
      );
      if (existing[0]) {
        if (existing[0].author_type !== author || existing[0].text !== input.text)
          throw new StoreError('REQUEST_CONFLICT', '这条动态已使用相同标识保存了其他内容。');
        const post = await joinedPost(connection, this.relationship, input.id);
        await connection.commit();
        return { post, duplicate: true };
      }
      await connection.execute(
        `INSERT INTO feed_posts(relationship_id,id,author_type,text,created_at,updated_at)
         VALUES (?,?,?,?,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`,
        [this.relationship, input.id, author, input.text],
      );
      if (author === 'user')
        await connection.execute(
          `INSERT INTO feed_response_jobs(
             relationship_id,id,post_id,post_version,kind,state,available_at,created_at,updated_at
           ) VALUES (?,?,?,1,'feed.respond','queued',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`,
          [this.relationship, this.nextJobId(), input.id],
        );
      const post = await joinedPost(connection, this.relationship, input.id);
      await connection.commit();
      return { post, duplicate: false };
    } catch (error) {
      await connection.rollback();
      if (!isDuplicate(error)) throw error;
      const existing = await findJoinedPost(this.pool, this.relationship, input.id);
      if (!existing) throw error;
      if (existing.author !== author || existing.text !== input.text)
        throw new StoreError('REQUEST_CONFLICT', '这条动态已使用相同标识保存了其他内容。');
      return { post: existing, duplicate: true };
    } finally {
      connection.release();
    }
  }

  async responseTask(postId: string) {
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      `SELECT id,post_id,post_version,kind,state,available_at,lease_owner,lease_expires_at,
              attempt_id,attempt_count,result_id,last_error_code,finished_at
       FROM feed_response_jobs WHERE relationship_id=? AND post_id=?`,
      [this.relationship, postId],
    );
    if (!rows[0]) return null;
    const row = rows[0];
    return {
      id: row.id as string,
      postId: row.post_id as string,
      postVersion: row.post_version as number,
      kind: row.kind as 'feed.respond',
      state: row.state as FeedPost['responseState'],
      availableAt: new Date(row.available_at).toISOString(),
      leaseOwner: row.lease_owner as string | null,
      leaseExpiresAt: row.lease_expires_at ? new Date(row.lease_expires_at).toISOString() : null,
      attemptId: row.attempt_id as string | null,
      attemptCount: row.attempt_count as number,
      resultId: row.result_id as string | null,
      lastErrorCode: row.last_error_code as string | null,
      finishedAt: row.finished_at ? new Date(row.finished_at).toISOString() : null,
    };
  }
}
