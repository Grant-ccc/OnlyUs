import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';

export class IdentityError extends Error {}
export const tokenHash = (value: string) => createHash('sha256').update(value).digest('hex');
const secret = () => randomBytes(32).toString('base64url');
export type DevicePrincipal = { sessionId: string; relationshipId: string; userId: string };
export type DeviceCredentials = { access: string; refresh: string };
export interface DeviceIdentity {
  ready(): Promise<void>;
  activate(token: string): Promise<DeviceCredentials>;
  refresh(token: string): Promise<DeviceCredentials>;
  authenticate(token: string): Promise<DevicePrincipal>;
  revoke(sessionId: string): Promise<void>;
}

export class MysqlDeviceIdentity implements DeviceIdentity {
  constructor(
    private pool: Pool,
    private clock = () => new Date(),
  ) {}
  async ready() {
    await this.pool.query({ sql: 'SELECT 1', timeout: 3000 });
  }
  async issue(relationshipId: string) {
    const token = secret();
    // Only the local provisioning CLI calls this. No public enrollment endpoint.
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT id FROM relationships WHERE id=?',
      [relationshipId],
    );
    if (!rows.length) throw new IdentityError('RELATIONSHIP_NOT_FOUND');
    await this.pool.execute(
      'INSERT INTO device_activations(token_hash,relationship_id,expires_at) VALUES (?,?,?)',
      [tokenHash(token), relationshipId, new Date(this.clock().getTime() + 600000)],
    );
    return token;
  }
  private async credentials(c: PoolConnection, sessionId: string) {
    const access = secret(),
      refresh = secret();
    await c.execute('UPDATE device_sessions SET access_hash=?,access_expires_at=? WHERE id=?', [
      tokenHash(access),
      new Date(this.clock().getTime() + 900000),
      sessionId,
    ]);
    await c.execute('INSERT INTO device_refresh_tokens(token_hash,session_id) VALUES (?,?)', [
      tokenHash(refresh),
      sessionId,
    ]);
    return { access, refresh };
  }
  async activate(token: string) {
    const c = await this.pool.getConnection();
    try {
      await c.beginTransaction();
      const [rows] = await c.execute<RowDataPacket[]>(
        'SELECT * FROM device_activations WHERE token_hash=? FOR UPDATE',
        [tokenHash(token)],
      );
      const row = rows[0],
        now = this.clock();
      if (!row || row.used_at || new Date(row.expires_at) <= now)
        throw new IdentityError('ACTIVATION_INVALID');
      const id = randomUUID();
      await c.execute(
        'INSERT INTO device_sessions(id,relationship_id,access_hash,access_expires_at,expires_at) VALUES (?,?,?,?,?)',
        [
          id,
          row.relationship_id,
          tokenHash(secret()),
          now,
          new Date(now.getTime() + 30 * 86400000),
        ],
      );
      const credentials = await this.credentials(c, id);
      await c.execute('UPDATE device_activations SET used_at=? WHERE token_hash=?', [
        now,
        row.token_hash,
      ]);
      await c.commit();
      return credentials;
    } catch (e) {
      await c.rollback();
      throw e;
    } finally {
      c.release();
    }
  }
  async refresh(token: string) {
    const c = await this.pool.getConnection();
    try {
      await c.beginTransaction();
      // Always lock session before refresh row, including concurrent/replayed tokens.
      const [tokens] = await c.execute<RowDataPacket[]>(
        'SELECT session_id FROM device_refresh_tokens WHERE token_hash=?',
        [tokenHash(token)],
      );
      if (!tokens[0]) throw new IdentityError('SESSION_EXPIRED');
      const [sessions] = await c.execute<RowDataPacket[]>(
        'SELECT * FROM device_sessions WHERE id=? FOR UPDATE',
        [tokens[0].session_id],
      );
      const row = sessions[0],
        now = this.clock();
      if (!row || row.revoked_at || new Date(row.expires_at) <= now)
        throw new IdentityError('SESSION_EXPIRED');
      const [locked] = await c.execute<RowDataPacket[]>(
        'SELECT consumed_at FROM device_refresh_tokens WHERE token_hash=? FOR UPDATE',
        [tokenHash(token)],
      );
      if (locked[0]?.consumed_at) {
        await c.execute('UPDATE device_sessions SET revoked_at=? WHERE id=?', [now, row.id]);
        await c.commit();
        throw new IdentityError('REFRESH_REPLAYED');
      }
      await c.execute('UPDATE device_refresh_tokens SET consumed_at=? WHERE token_hash=?', [
        now,
        tokenHash(token),
      ]);
      const credentials = await this.credentials(c, row.id);
      await c.commit();
      return credentials;
    } catch (e) {
      await c.rollback();
      throw e;
    } finally {
      c.release();
    }
  }
  async authenticate(token: string): Promise<DevicePrincipal> {
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT s.id,s.relationship_id,r.user_id FROM device_sessions s JOIN relationships r ON r.id=s.relationship_id WHERE s.access_hash=? AND s.revoked_at IS NULL AND s.access_expires_at>? AND s.expires_at>?',
      [tokenHash(token), this.clock(), this.clock()],
    );
    if (!rows[0]) throw new IdentityError('SESSION_EXPIRED');
    return {
      sessionId: rows[0].id,
      relationshipId: rows[0].relationship_id,
      userId: rows[0].user_id,
    };
  }
  async revoke(sessionId: string) {
    await this.pool.execute('UPDATE device_sessions SET revoked_at=? WHERE id=?', [
      this.clock(),
      sessionId,
    ]);
  }
}
