import { useState } from 'react';

export function PlanDatePicker({
  value,
  onApply,
  onCancel,
}: {
  value: string;
  onApply: (value: string) => void;
  onCancel: () => void;
}) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
  const [month, setMonth] = useState((value || today).slice(0, 7));
  const [selected, setSelected] = useState(value);
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const start = (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  function move(step: number) {
    setMonth(new Date(Date.UTC(year, monthNumber - 1 + step, 1)).toISOString().slice(0, 7));
  }
  return (
    <section className="ou-plan-calendar" aria-label="选择截止日期">
      <header>
        <button
          type="button"
          aria-label="上个月"
          disabled={month === '1900-01'}
          onClick={() => move(-1)}
        >
          ‹
        </button>
        <input
          type="month"
          aria-label="选择年份和月份"
          min="1900-01"
          max="2100-12"
          value={month}
          onChange={(e) => {
            if (/^(19\d\d|20\d\d|2100)-(0[1-9]|1[0-2])$/.test(e.target.value))
              setMonth(e.target.value);
          }}
        />
        <button
          type="button"
          aria-label="下个月"
          disabled={month === '2100-12'}
          onClick={() => move(1)}
        >
          ›
        </button>
      </header>
      <div className="ou-calendar-grid">
        {['一', '二', '三', '四', '五', '六', '日'].map((day) => (
          <span key={day}>{day}</span>
        ))}
        {Array.from({ length: start }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`;
          return (
            <button
              key={date}
              type="button"
              aria-label={date}
              aria-pressed={date === selected}
              onClick={() => setSelected(date)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <footer>
        <button type="button" onClick={onCancel}>
          取消
        </button>
        <button type="button" onClick={() => onApply('')}>
          不设置
        </button>
        <button type="button" disabled={!selected} onClick={() => onApply(selected)}>
          确定日期
        </button>
      </footer>
    </section>
  );
}
