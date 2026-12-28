import { useEditorBack } from './useEditorBack';
import { useEffect, useRef, useState } from 'react';
import { PlanListSchema, PlanFieldsSchema, PlanSchema, type Plan } from '@bys/shared';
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
  const [discard, setDiscard] = useState(false);
  const [reflection, setReflection] = useState<string | null>(null);
  const [calendar, setCalendar] = useState(false);
  const [monthPicker, setMonthPicker] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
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
    setDetail(plan ?? null);
    setDraft(
      plan
        ? { ...plan, dueDate: plan.dueDate ?? '' }
        : { id: crypto.randomUUID(), title: '', description: '', dueDate: '' },
    );
  }
  async function mutate(path: string, body: object) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await request(path, body);
      if (response.status !== 200)
        throw new Error(response.data?.error?.message || '保存失败，请重试。');
      const saved = path.endsWith('/delete') ? null : PlanSchema.parse(response.data.plan);
      const id = saved?.id ?? detail?.id;
      setPlans((current) => {
        const others = (current ?? []).filter((item) => item.id !== id);
        if (!saved) return others;
        return [saved, ...others].sort(
          (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id.localeCompare(a.id),
        );
      });
      setDraft(null);
      setDetail(null);
      setConfirm(false);
      try {
        await load();
      } catch {
        setError('更改已保存，列表刷新失败。请重试加载列表。');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作失败，请重试。');
    } finally {
      setBusy(false);
    }
  }
  async function updatePlan(plan: Plan, kind: 'complete' | 'reflection', body: object) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await request(`/plans/${plan.id}/${kind}`, {
        version: plan.version,
        ...body,
      });
      if (response.status !== 200)
        throw new Error(response.data?.error?.message || '保存失败，请重试。');
      const updated = PlanSchema.parse(response.data.plan);
      setPlans((old) => old?.map((item) => (item.id === updated.id ? updated : item)) ?? null);
      setDetail((old) => (old?.id === updated.id ? updated : old));
      if (kind === 'reflection') {
        setReflection(null);
        setDetail(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败，请重试。');
    } finally {
      setBusy(false);
    }
  }
  const { cancelNavigation, discardAndLeave } = useEditorBack(
    !!draft || reflection !== null,
    dismiss,
  );
  function dismiss() {
    if (busy) return;
    if (monthPicker) {
      setMonthPicker(false);
      return;
    }
    if (calendar) {
      setCalendar(false);
      return;
    }
    if (confirm) {
      setConfirm(false);
      return;
    }
    if (discard) {
      cancelNavigation();
      setDiscard(false);
      return;
    }
    if (reflection !== null) {
      if (reflection !== (detail?.reflection ?? '')) {
        setDiscard(true);
        return;
      }
      setReflection(null);
      setError('');
      return;
    }
    if (draft) {
      if (
        draft.title !== (detail?.title ?? '') ||
        draft.description !== (detail?.description ?? '') ||
        draft.dueDate !== (detail?.dueDate ?? '')
      ) {
        setDiscard(true);
        return;
      }
      setDraft(null);
      setError('');
      return;
    }
    setDetail(null);
    setError('');
  }
  useEffect(() => {
    if (!draft && !detail) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) dismiss();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [draft, detail, busy, calendar, monthPicker, confirm, discard, reflection]);
  const modal = monthPicker
    ? 'month'
    : calendar
      ? 'calendar'
      : discard
        ? 'discard'
        : confirm
          ? 'confirm'
          : reflection !== null
            ? 'reflection'
            : draft
              ? 'form'
              : detail
                ? 'detail'
                : '';
  useEffect(() => {
    if (modal) {
      if (!returnFocus.current && document.activeElement instanceof HTMLElement)
        returnFocus.current = document.activeElement;
      dialogRef.current?.querySelector<HTMLElement>('[role="dialog"]:not([inert])')?.focus();
    } else {
      returnFocus.current?.focus();
      returnFocus.current = null;
    }
  }, [modal]);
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
            重新加载列表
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
        <article key={plan.id} className={`ou-plan-card${plan.completed ? ' is-done' : ''}`}>
          <header>
            <button
              className="ou-plan-circle"
              aria-label={`${plan.completed ? '已完成' : '标记完成'}：${plan.title}`}
              disabled={busy || plan.completed}
              onClick={() => void updatePlan(plan, 'complete', { completed: true })}
            >
              {plan.completed && <ShellIcon name="check" />}
            </button>
            <strong>{plan.title}</strong>
          </header>
          {plan.description && <p>{plan.description}</p>}
          {plan.reflection && <p className="ou-plan-thought-summary">心得「{plan.reflection}」</p>}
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
      {modal && (
        <div
          className="ou-plan-overlay"
          ref={dialogRef}
          onClick={(e) => {
            if (e.target === e.currentTarget) dismiss();
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Tab') return;
            const panel = dialogRef.current?.querySelector<HTMLElement>(
              '[role="dialog"]:not([inert])',
            );
            const items = panel
              ? Array.from(
                  panel.querySelectorAll<HTMLElement>(
                    'button:not(:disabled),input:not(:disabled),textarea:not(:disabled),[tabindex="0"]',
                  ),
                ).filter((x) => x.getClientRects().length > 0)
              : [];
            const first = items[0],
              last = items[items.length - 1];
            if (
              e.shiftKey &&
              (document.activeElement === first || document.activeElement === panel)
            ) {
              e.preventDefault();
              last?.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first?.focus();
            }
          }}
        >
          {calendar && draft ? (
            <PlanDatePicker
              value={draft.dueDate}
              monthPicker={monthPicker}
              onMonthPickerChange={setMonthPicker}
              onCancel={() => setCalendar(false)}
              onApply={(date) => {
                setDraft({ ...draft, dueDate: date });
                setCalendar(false);
              }}
            />
          ) : discard && (draft || reflection !== null) ? (
            <section
              role="dialog"
              aria-modal="true"
              aria-label="放弃未保存内容？"
              tabIndex={-1}
              className="ou-plan-dialog"
            >
              <header className="ou-plan-panel-heading">
                <h3>放弃未保存内容？</h3>
                <button
                  className="ou-plan-close"
                  aria-label="关闭浮窗"
                  onClick={() => {
                    cancelNavigation();
                    setDiscard(false);
                  }}
                >
                  关闭
                </button>
              </header>
              <footer className="ou-plan-actions">
                <button
                  onClick={() => {
                    cancelNavigation();
                    setDiscard(false);
                  }}
                >
                  继续编辑
                </button>
                <button
                  className="ou-plan-solid"
                  onClick={() => {
                    discardAndLeave();
                    setDiscard(false);
                    setDraft(null);
                    setReflection(null);
                    setError('');
                  }}
                >
                  放弃
                </button>
              </footer>
            </section>
          ) : confirm && detail ? (
            <section
              role="dialog"
              aria-modal="true"
              aria-label="删除这条计划？"
              tabIndex={-1}
              className="ou-plan-dialog ou-plan-confirm"
            >
              <header className="ou-plan-panel-heading">
                <h3>删除这条计划？</h3>
              </header>
              <footer className="ou-plan-actions">
                <button
                  className="ou-plan-cancel"
                  disabled={busy}
                  onClick={() => {
                    setConfirm(false);
                    setError('');
                  }}
                >
                  取消
                </button>
                <button
                  className="ou-plan-solid"
                  aria-label="确认删除"
                  disabled={busy}
                  onClick={() =>
                    void mutate(`/plans/${detail.id}/delete`, { version: detail.version })
                  }
                >
                  删除
                </button>
              </footer>
              {error && (
                <p className="ou-plan-dialog-error" role="alert">
                  {error}
                </p>
              )}
            </section>
          ) : reflection !== null && detail ? (
            <section
              role="dialog"
              aria-modal="true"
              aria-label="记录心得"
              tabIndex={-1}
              className="ou-plan-dialog"
            >
              <header className="ou-plan-panel-heading">
                <h3>记录心得</h3>
                <button
                  className="ou-plan-close"
                  aria-label="关闭浮窗"
                  onClick={dismiss}
                  disabled={busy}
                >
                  关闭
                </button>
              </header>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void updatePlan(detail, 'reflection', { reflection: reflection.trim() });
                }}
              >
                <p className="ou-plan-detail-date">{detail.title}</p>
                <label>
                  内容
                  <textarea
                    rows={4}
                    maxLength={300}
                    value={reflection}
                    disabled={busy}
                    onChange={(e) => setReflection(e.target.value)}
                  />
                </label>
                {error && (
                  <p className="ou-plan-dialog-error" role="alert">
                    {error}
                  </p>
                )}
                <footer className="ou-plan-actions">
                  <span />
                  <button
                    className="ou-plan-solid"
                    type="submit"
                    disabled={busy || !reflection.trim()}
                  >
                    保存
                  </button>
                </footer>
              </form>
            </section>
          ) : draft ? (
            <section
              role="dialog"
              aria-modal="true"
              aria-label={draft.version ? '编辑计划' : '添加共同计划'}
              tabIndex={-1}
              className="ou-plan-dialog"
            >
              <header className="ou-plan-panel-heading">
                <h3>{draft.version ? '编辑计划' : '添加共同计划'}</h3>
                <button
                  type="button"
                  disabled={busy}
                  aria-label="关闭浮窗"
                  className="ou-plan-close"
                  onClick={dismiss}
                >
                  关闭
                </button>
              </header>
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
                    autoComplete="off"
                    value={draft.title}
                    disabled={busy}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  />
                </label>
                <label>
                  补充说明
                  <textarea
                    rows={4}
                    maxLength={2000}
                    value={draft.description}
                    disabled={busy}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  />
                </label>
                <button
                  type="button"
                  className="ou-plan-date"
                  disabled={busy}
                  onClick={() => setCalendar(true)}
                >
                  <span>截止日期（选填）</span>
                  <strong>{draft.dueDate || '不设置'}</strong>
                </button>
                {error && (
                  <p className="ou-plan-dialog-error" role="alert">
                    {error}
                  </p>
                )}
                <footer className="ou-plan-actions">
                  <span />
                  <button
                    className="ou-plan-solid"
                    disabled={busy || !draft.title.trim()}
                    type="submit"
                  >
                    保存
                  </button>
                </footer>
              </form>
            </section>
          ) : (
            detail && (
              <section
                role="dialog"
                aria-modal="true"
                aria-label="计划详情"
                tabIndex={-1}
                className="ou-plan-dialog"
              >
                <header className="ou-plan-panel-heading">
                  <div className="ou-plan-status">
                    <h3>{detail.completed ? '已完成' : '未完成'}</h3>
                    <button
                      className="ou-plan-icon"
                      aria-label="删除计划"
                      onClick={() => {
                        setConfirm(true);
                        setError('');
                      }}
                    >
                      <ShellIcon name="trash" />
                    </button>
                  </div>
                  <button className="ou-plan-close" aria-label="关闭浮窗" onClick={dismiss}>
                    关闭
                  </button>
                </header>
                <div className="ou-plan-detail-title">
                  <h3>{detail.title}</h3>
                  <button
                    className="ou-plan-icon"
                    aria-label="编辑计划"
                    onClick={() => edit(detail)}
                  >
                    <ShellIcon name="edit" />
                  </button>
                </div>
                {detail.description && <p>{detail.description}</p>}
                <p className="ou-plan-detail-date">
                  {detail.dueDate ? `截止 ${detail.dueDate}` : '无截止日期'}
                </p>
                <div className="ou-plan-thoughts">
                  <strong>心得</strong>
                  <button
                    disabled={busy}
                    onClick={() => {
                      setError('');
                      setReflection(detail.reflection ?? '');
                    }}
                  >
                    {detail.reflection ? '编辑' : '记录心得'}
                  </button>
                </div>
                <p className="ou-plan-detail-body">{detail.reflection || '暂无心得'}</p>
                <button
                  disabled={busy}
                  className="ou-plan-solid ou-plan-wide"
                  onClick={() =>
                    void updatePlan(detail, 'complete', { completed: !detail.completed })
                  }
                >
                  {detail.completed ? '标记为未完成' : '标记为已完成'}
                </button>
                {error && (
                  <p className="ou-plan-dialog-error" role="alert">
                    {error}
                  </p>
                )}
              </section>
            )
          )}
        </div>
      )}
    </>
  );
}
