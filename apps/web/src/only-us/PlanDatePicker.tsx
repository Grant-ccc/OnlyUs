import { useLayoutEffect, useRef, useState } from 'react';

function MonthWheel({
  label,
  values,
  selected,
  onSelect,
}: {
  label: string;
  values: number[];
  selected: number;
  onSelect: (value: number) => void;
}) {
  const wheel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (wheel.current) wheel.current.scrollTop = values.indexOf(selected) * 40;
  }, []);
  function choose(value: number) {
    onSelect(value);
    wheel.current?.scrollTo({ top: values.indexOf(value) * 40, behavior: 'instant' });
  }
  return (
    <div
      className="ou-month-wheel"
      role="listbox"
      aria-label={label}
      tabIndex={0}
      ref={wheel}
      onScroll={(e) => {
        const value = values[Math.round(e.currentTarget.scrollTop / 40)];
        if (value !== undefined) onSelect(value);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const next = values[values.indexOf(selected) + (e.key === 'ArrowUp' ? -1 : 1)];
          if (next !== undefined) choose(next);
        }
      }}
    >
      {values.map((value) => (
        <button
          key={value}
          type="button"
          role="option"
          tabIndex={-1}
          aria-selected={value === selected}
          onClick={() => choose(value)}
        >
          {value}
          {label}
        </button>
      ))}
    </div>
  );
}
const years = Array.from({ length: 201 }, (_, i) => 1900 + i);
const months = Array.from({ length: 12 }, (_, i) => i + 1);
export function PlanDatePicker({
  value,
  monthPicker,
  onMonthPickerChange,
  onApply,
  onCancel,
}: {
  value: string;
  monthPicker: boolean;
  onMonthPickerChange: (open: boolean) => void;
  onApply: (value: string) => void;
  onCancel: () => void;
}) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
  const [month, setMonth] = useState((value || today).slice(0, 7));
  const [selected, setSelected] = useState(value);
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const [pickedYear, setPickedYear] = useState(year);
  const [pickedMonth, setPickedMonth] = useState(monthNumber);
  const start = (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  function move(step: number) {
    setMonth(new Date(Date.UTC(year, monthNumber - 1 + step, 1)).toISOString().slice(0, 7));
  }
  return (
    <>
      <section
        className={`ou-plan-dialog ou-plan-calendar${monthPicker ? ' ou-calendar-underlay' : ''}`}
        role="dialog"
        aria-label="选择截止日期"
        aria-modal={!monthPicker}
        aria-hidden={monthPicker || undefined}
        inert={monthPicker}
        tabIndex={-1}
      >
        <header className="ou-plan-panel-heading">
          <h3>选择截止日期</h3>
          <button className="ou-plan-close" aria-label="关闭浮窗" onClick={onCancel}>
            关闭
          </button>
        </header>
        <div className="ou-calendar-month">
          <button aria-label="上个月" disabled={month === '1900-01'} onClick={() => move(-1)}>
            &lt;
          </button>
          <button
            className="ou-month-title"
            aria-label="选择年份和月份"
            onClick={() => {
              setPickedYear(year);
              setPickedMonth(monthNumber);
              onMonthPickerChange(true);
            }}
          >
            {year}年{monthNumber}月
          </button>
          <button aria-label="下个月" disabled={month === '2100-12'} onClick={() => move(1)}>
            &gt;
          </button>
        </div>
        <div className="ou-calendar-weekdays">
          {['一', '二', '三', '四', '五', '六', '日'].map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        <div className="ou-calendar-grid">
          {Array.from({ length: 42 }, (_, i) => {
            const day = i - start + 1;
            if (day < 1 || day > days) return <span key={`empty-${i}`} />;
            const date = `${month}-${String(day).padStart(2, '0')}`;
            return (
              <button
                type="button"
                key={date}
                aria-label={date}
                aria-pressed={date === selected}
                onClick={() => setSelected(date)}
              >
                <span>{day}</span>
              </button>
            );
          })}
        </div>
        <footer className="ou-plan-actions">
          <button type="button" onClick={() => onApply('')}>
            不设置
          </button>
          <button
            className="ou-plan-solid"
            type="button"
            disabled={!selected}
            onClick={() => onApply(selected)}
          >
            确定日期
          </button>
        </footer>
      </section>
      {monthPicker && (
        <section
          role="dialog"
          aria-modal="true"
          aria-label="选择年月"
          tabIndex={-1}
          className="ou-plan-dialog ou-month-picker"
        >
          <header className="ou-plan-panel-heading">
            <h3>选择年月</h3>
            <button
              className="ou-plan-close"
              aria-label="关闭浮窗"
              onClick={() => onMonthPickerChange(false)}
            >
              关闭
            </button>
          </header>
          <div className="ou-month-wheels">
            <MonthWheel label="年" values={years} selected={pickedYear} onSelect={setPickedYear} />
            <MonthWheel
              label="月"
              values={months}
              selected={pickedMonth}
              onSelect={setPickedMonth}
            />
          </div>
          <footer className="ou-plan-actions">
            <button type="button" onClick={() => onMonthPickerChange(false)}>
              取消
            </button>
            <button
              type="button"
              className="ou-plan-solid"
              onClick={() => {
                setMonth(`${pickedYear}-${String(pickedMonth).padStart(2, '0')}`);
                onMonthPickerChange(false);
              }}
            >
              确定
            </button>
          </footer>
        </section>
      )}
    </>
  );
}
