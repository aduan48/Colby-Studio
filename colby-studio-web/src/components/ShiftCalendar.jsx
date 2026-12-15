import '../styles/ShiftCalendar.css';

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** 15 -> "3 pm", 0 or 24 -> "12 am" */
export const hourLabel = (h) => `${h % 12 || 12} ${h % 24 < 12 ? 'am' : 'pm'}`;

/**
 * The weekly shift schedule as a calendar: one column per day, one row per hour.
 * Click a shift to edit it, or an empty hour to add a shift there.
 */
export default function ShiftCalendar({ shifts, selectedId, onEdit, onAdd }) {
  // show 8 am to 10 pm, stretched to fit any shift outside that
  const first = Math.min(8, ...shifts.map((s) => s.start_hour));
  const last = Math.max(22, ...shifts.map((s) => s.start_hour + s.length));
  const hours = Array.from({ length: last - first }, (_, k) => first + k);
  const row = (h) => h - first + 2; // row 1 is the day names

  return (
    <div className="shift-cal-wrap">
      <div className="shift-cal" style={{ gridTemplateRows: `auto repeat(${hours.length}, 40px)` }}>
        {DAYS.map((d, i) => (
          <div key={d} className="shift-cal__day" style={{ gridColumn: i + 2, gridRow: 1 }}>{d.slice(0, 3)}</div>
        ))}

        {hours.map((h) => (
          <div key={h} className="shift-cal__hour" style={{ gridColumn: 1, gridRow: row(h) }}>{hourLabel(h)}</div>
        ))}

        {hours.flatMap((h) => DAYS.map((d, i) => (
          <button key={`${d}-${h}`} type="button" className="shift-cal__cell"
                  style={{ gridColumn: i + 2, gridRow: row(h) }}
                  aria-label={`Add a shift on ${d} at ${hourLabel(h)}`}
                  onClick={() => onAdd(i, h)} />
        )))}

        {shifts.map((s) => (
          <button key={s.id} type="button"
                  className={`shift-cal__shift ${s.id === selectedId ? 'is-selected' : ''}`}
                  style={{ gridColumn: s.day + 2, gridRow: `${row(s.start_hour)} / span ${s.length}` }}
                  onClick={() => onEdit(s)}>
            <strong>{s.engineer}</strong>{' '}{/* so screen readers don't run the name into the day */}
            <span>{DAYS[s.day]} {hourLabel(s.start_hour)}–{hourLabel(s.start_hour + s.length)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
