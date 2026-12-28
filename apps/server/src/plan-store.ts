import type { Pool, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import type { Plan, PlanCreate, PlanEdit, PlanCompletion, PlanReflection } from '@bys/shared';
import { StoreError } from './store.js';

const fields = `id, title, description, DATE_FORMAT(due_date, '%Y-%m-%d') AS dueDate,
  completed, completed_at, reflection, created_at, version, deleted_at`;
function toPlan(row: RowDataPacket): Plan {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    dueDate: row.dueDate,
    completed: Boolean(row.completed),
    completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
    reflection: row.reflection,
    createdAt: new Date(row.created_at).toISOString(),
    version: row.version,
  };
}
export class MysqlPlanStore {
  constructor(
    private pool: Pool,
    private relationship: string,
  ) {}
  async list() {
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      `SELECT ${fields} FROM shared_plans WHERE relationship_id=? AND deleted_at IS NULL ORDER BY created_at DESC,id DESC`,
      [this.relationship],
    );
    return rows.map(toPlan);
  }
  private async row(id: string) {
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      `SELECT ${fields} FROM shared_plans WHERE relationship_id=? AND id=?`,
      [this.relationship, id],
    );
    if (!rows[0] || rows[0].deleted_at) throw new StoreError('NOT_FOUND', '计划不存在。');
    return rows[0];
  }
  async create(input: PlanCreate) {
    try {
      await this.pool.execute(
        `INSERT INTO shared_plans(relationship_id,id,title,description,due_date,created_at,updated_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`,
        [this.relationship, input.id, input.title, input.description, input.dueDate],
      );
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ER_DUP_ENTRY'))
        throw error;
      const existing = toPlan(await this.row(input.id));
      if (
        existing.title !== input.title ||
        existing.description !== input.description ||
        existing.dueDate !== input.dueDate
      )
        throw new StoreError('REQUEST_CONFLICT', '此计划已发生变化，请刷新列表。');
      return existing;
    }
    return toPlan(await this.row(input.id));
  }
  async edit(id: string, input: PlanEdit) {
    const [result] = await this.pool.execute<ResultSetHeader>(
      `UPDATE shared_plans SET title=?,description=?,due_date=?,version=version+1,updated_at=UTC_TIMESTAMP(3) WHERE relationship_id=? AND id=? AND version=? AND deleted_at IS NULL`,
      [input.title, input.description, input.dueDate, this.relationship, id, input.version],
    );
    const plan = toPlan(await this.row(id));
    if (
      !result.affectedRows &&
      !(
        plan.version === input.version + 1 &&
        plan.title === input.title &&
        plan.description === input.description &&
        plan.dueDate === input.dueDate
      )
    )
      throw new StoreError('REQUEST_CONFLICT', '计划已发生变化，请刷新列表。');
    return plan;
  }
  async complete(id: string, input: PlanCompletion) {
    const [result] = await this.pool.execute<ResultSetHeader>(
      `UPDATE shared_plans SET completed_at=CASE WHEN ? THEN COALESCE(completed_at,UTC_TIMESTAMP(3)) ELSE NULL END,completed=?,version=version+1,updated_at=UTC_TIMESTAMP(3) WHERE relationship_id=? AND id=? AND version=? AND deleted_at IS NULL`,
      [input.completed, input.completed, this.relationship, id, input.version],
    );
    const plan = toPlan(await this.row(id));
    if (
      !result.affectedRows &&
      !(plan.version === input.version + 1 && plan.completed === input.completed)
    )
      throw new StoreError('REQUEST_CONFLICT', '计划已发生变化，请刷新列表。');
    return plan;
  }
  async reflect(id: string, input: PlanReflection) {
    const [result] = await this.pool.execute<ResultSetHeader>(
      `UPDATE shared_plans SET reflection=?,version=version+1,updated_at=UTC_TIMESTAMP(3) WHERE relationship_id=? AND id=? AND version=? AND deleted_at IS NULL`,
      [input.reflection, this.relationship, id, input.version],
    );
    const plan = toPlan(await this.row(id));
    if (
      !result.affectedRows &&
      !(plan.version === input.version + 1 && plan.reflection === input.reflection)
    )
      throw new StoreError('REQUEST_CONFLICT', '计划已发生变化，请刷新列表。');
    return plan;
  }
  async delete(id: string, version: number) {
    const [result] = await this.pool.execute<ResultSetHeader>(
      `UPDATE shared_plans SET deleted_at=UTC_TIMESTAMP(3),updated_at=UTC_TIMESTAMP(3),version=version+1 WHERE relationship_id=? AND id=? AND version=? AND deleted_at IS NULL`,
      [this.relationship, id, version],
    );
    if (!result.affectedRows) {
      const [rows] = await this.pool.execute<RowDataPacket[]>(
        `SELECT version, deleted_at FROM shared_plans WHERE relationship_id=? AND id=?`,
        [this.relationship, id],
      );
      if (rows[0]?.deleted_at && rows[0].version === version + 1) return;
      if (!rows[0] || rows[0].deleted_at) throw new StoreError('NOT_FOUND', '计划不存在。');
      throw new StoreError('REQUEST_CONFLICT', '计划已发生变化，请刷新列表。');
    }
  }
}
