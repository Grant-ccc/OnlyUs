import { useEffect, useState } from 'react';
import { PlanListSchema, PlanFieldsSchema, type Plan } from '@bys/shared';
import { ShellIcon } from './shell-icons';
import { PlanDatePicker } from './PlanDatePicker';

type Request = (path: string, body?: object) => Promise<{ status: number; data: any }>;
type Draft = { id: string; title: string; description: string; dueDate: string; version?: number };
export function PlanPage({ request }: { request: Request }) {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [filter, setFilter] = useState('全部');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [detail, setDetail] = useState<Plan | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [calendar, setCalendar] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function load() {
    const response = await request('/plans');
    if (response.status !== 200) throw new Error('加载计划失败，请检查连接后重试。');
    setPlans(PlanListSchema.parse(response.data).plans);
  }
  async function refresh() {
    setBusy(true);
    setError('');
    try {
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  function edit(plan?: Plan) {
    setError('');
    setDetail(null);
    setDraft(
      plan
        ? { ...plan, dueDate: plan.dueDate ?? '' }
        : { id: crypto.randomUUID(), title: '', description: '', dueDate: '' },
    );
  }
  async function mutate(path: string, body: object) {
    setBusy(true);
    setError('');
    try {
      const response = await request(path, body);
      if (response.status !== 200)
        throw new Error(response.data?.error?.message || '保存失败，请重试。');
      setDraft(null);
      setDetail(null);
      setConfirm(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作失败，请重试。');
    } finally {
      setBusy(false);
    }
  }
  function dismiss() {
    if (busy) return;
    if (calendar) {
      setCalendar(false);
      return;
    }
    if (confirm) {
      setConfirm(false);
      return;
    }
    setDraft(null);
    setDetail(null);
    setError('');
  }
  useEffect(() => {
    if (!draft && !detail) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [draft, detail, busy, calendar, confirm]);
  const done = plans?.filter((p) => p.completed).length ?? 0;
  const visible = plans?.filter((p) => filter === '全部' || p.completed === (filter === '已完成'));
  return (
    <>
      <section className="ou-plan-intro">
        <div>
          <h2>把「以后」写进生活。</h2>
          <button
            className="ou-icon-action ou-add"
            aria-label="添加计划"
            disabled={busy || !plans}
            onClick={() => edit()}
          >
            <ShellIcon name="plus" />
          </button>
        </div>
        <p>不赶进度，一起把想做的事慢慢完成。</p>
      </section>
      <div className="ou-plan-filters" aria-label="计划筛选">
        {['全部', '未完成', '已完成'].map((value, i) => (
          <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>
            {value}
            {plans ? ` · ${[plans.length, plans.length - done, done][i]}` : ''}
          </button>
        ))}
      </div>
      {error && !draft && !detail && (
        <p role="alert" className="ou-error">
          {error}{' '}
          <button onClick={() => void refresh()} disabled={busy}>
            重试
          </button>
        </p>
      )}
      {!plans && !error && (
        <p className="ou-empty" role="status">
          正在加载计划…
        </p>
      )}
      {visible?.length === 0 && (
        <section className="ou-empty">
          <h2>这里还没有计划</h2>
        </section>
      )}
      {visible?.map((plan) => (
        <article key={plan.id} className="ou-plan-card">
          <header>
            <span className="ou-plan-circle" aria-label={plan.completed ? '已完成' : '未完成'}>
              {plan.completed ? '✓' : ''}
            </span>
            <strong>{plan.title}</strong>
          </header>
          {plan.description && <p>{plan.description}</p>}
          {plan.reflection && <p>心得「{plan.reflection}」</p>}
          <footer>
            <span>{plan.dueDate ? `截止 ${plan.dueDate}` : '无截止日期'}</span>
            <button
              onClick={() => {
                setDetail(plan);
                setError('');
              }}
            >
              查看计划 ›
            </button>
          </footer>
        </article>
      ))}
      {(draft || detail) && (
        <div
          className="ou-plan-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) dismiss();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={draft ? '编辑共同计划' : '计划详情'}
            className="ou-plan-dialog"
          >
            <header>
              <h2>{draft ? (draft.version ? '编辑计划' : '添加共同计划') : '计划详情'}</h2>
              <button
                disabled={busy}
                aria-label="关闭"
                onClick={() => {
                  dismiss();
                }}
              >
                ×
              </button>
            </header>
            {draft ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const result = PlanFieldsSchema.safeParse({
                    title: draft.title,
                    description: draft.description,
                    dueDate: draft.dueDate || null,
                  });
                  if (!result.success) {
                    setError('请填写有效的计划名称、说明和日期。');
                    return;
                  }
                  void mutate(draft.version ? `/plans/${draft.id}/edit` : '/plans', {
                    ...result.data,
                    ...(draft.version ? { version: draft.version } : { id: draft.id }),
                  });
                }}
              >
                <label>
                  计划名称
                  <input
                    required
                    maxLength={120}
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  />
                </label>
                <label>
                  补充说明
                  <textarea
                    rows={4}
                    maxLength={2000}
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  />
                </label>
                <button type="button" className="ou-plan-date" onClick={() => setCalendar(true)}>
                  截止日期（选填） <strong>{draft.dueDate || '不设置'}</strong>
                </button>
                {calendar && (
                  <PlanDatePicker
                    value={draft.dueDate}
                    onCancel={() => setCalendar(false)}
                    onApply={(date) => {
                      setDraft({ ...draft, dueDate: date });
                      setCalendar(false);
                    }}
                  />
                )}
                <button className="ou-plan-solid" disabled={busy} type="submit">
                  保存
                </button>
              </form>
            ) : (
              detail && (
                <>
                  <h3>{detail.title}</h3>
                  <p>{detail.description}</p>
                  <p>{detail.dueDate ? `截止 ${detail.dueDate}` : '无截止日期'}</p>
                  <p>{detail.completed ? '已完成' : '未完成'}</p>
                  {detail.reflection && <p>心得：{detail.reflection}</p>}
                  {confirm ? (
                    <>
                      <p>确定删除此计划？</p>
                      <button disabled={busy} onClick={() => setConfirm(false)}>
                        取消
                      </button>
                      <button
                        className="ou-plan-solid"
                        disabled={busy}
                        onClick={() =>
                          void mutate(`/plans/${detail.id}/delete`, { version: detail.version })
                        }
                      >
                        确认删除
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => edit(detail)}>编辑计划</button>
                      <button onClick={() => setConfirm(true)}>删除计划</button>
                    </>
                  )}
                </>
              )
            )}
            {error && (
              <p className="ou-error" role="alert">
                {error}
              </p>
            )}
          </section>
        </div>
      )}
    </>
  );
}
