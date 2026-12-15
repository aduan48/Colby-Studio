import { useEffect, useState } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { DAYS } from './ShiftCalendar';
import '../styles/AdminOverview.css';

const MAJORS = {
  major: 'Music majors', minor: 'Music minors', undecided: 'Undecided', neither: 'Not music majors or minors',
};
const PAGES = {
  '/': 'Home', '/booking': 'Book', '/studio-booking': 'Book a session', '/special-request': 'Live recording request',
  '/privacy-policy': 'Privacy policy', '/about': 'About', '/archive': 'Archive',
};

const hours = (n) => `${n} hr${n === 1 ? '' : 's'}`;
const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '—');

/** One headline number */
function Stat({ label, value, note }) {
  return (
    <div className="ov-stat">
      <p className="ov-stat__label">{label}</p>
      <p className="ov-stat__value">{value}</p>
      {note && <p className="ov-stat__note">{note}</p>}
    </div>
  );
}

/** A name, a bar and its number on each row; the bars share one scale */
function BarList({ title, rows }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className="ov-card">
      <h3>{title}</h3>
      {rows.length === 0 ? <p className="ov-empty">Nothing in this range.</p> : (
        <ul className="ov-bars">
          {rows.map((r) => (
            <li key={r.label}>
              <span className="ov-bars__label">{r.label}</span>
              <span className="ov-bars__track">
                <span className="ov-bars__bar" style={{ width: `${(r.value / max) * 100}%` }} />
              </span>
              <span className="ov-bars__value">{r.value}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** One column per week; hover or focus a week for its number */
function WeekColumns({ title, weeks, field, unit }) {
  const max = Math.max(...weeks.map((w) => w[field]));
  return (
    <section className="ov-card ov-card--wide">
      <h3>{title}</h3>
      {max === 0 ? <p className="ov-empty">Nothing in this range.</p> : (
        <>
          <p className="ov-axis">Peak week: {max} {unit}</p>
          <ul className="ov-cols">
            {weeks.map((w) => {
              const tip = `Week of ${format(parseISO(w.week), 'MMM d')}: ${w[field]} ${unit}`;
              return (
                <li key={w.week} className="ov-cols__col" tabIndex={0} aria-label={tip} data-tip={tip}>
                  <span className="ov-cols__bar" style={{ height: `${(w[field] / max) * 100}%` }} />
                </li>
              );
            })}
          </ul>
          <div className="ov-axis ov-axis--x">
            <span>{format(parseISO(weeks[0].week), 'MMM d')}</span>
            <span>{format(parseISO(weeks.at(-1).week), 'MMM d')}</span>
          </div>
        </>
      )}
    </section>
  );
}

/**
 * The admin Overview tab: how much the studio is used, by whom and when, and site visits,
 * for a date range (default: the last 120 days). Numbers come from GET /api/admin/stats.
 */
export default function AdminOverview() {
  const [to, setTo] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [from, setFrom] = useState(() => format(subDays(new Date(), 119), 'yyyy-MM-dd'));
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!from || !to) return;
    fetch(`/api/admin/stats?from=${from}&to=${to}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not load the overview');
        setStats(data);
        setError('');
      })
      .catch((e) => setError(e.message));
  }, [from, to]);

  return (
    <div className="ov">
      <form className="ov-range" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="ov-from">From</label>
        <input id="ov-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        <label htmlFor="ov-to">To</label>
        <input id="ov-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
      </form>

      {error && <p className="admin-error" role="alert">{error}</p>}

      {stats && (
        <>
          <div className="ov-stats">
            <Stat label="Booked hours" value={stats.totals.hours} note={`${stats.totals.sessions} sessions`} />
            <Stat label="Students" value={stats.totals.students}
                  note={`${stats.totals.returning} came back (${percent(stats.totals.returning, stats.totals.students)})`} />
            <Stat label="Schedule filled" value={percent(stats.totals.hours, stats.totals.offeredHours)}
                  note={`${hours(stats.totals.hours)} of ${hours(stats.totals.offeredHours)} on offer`} />
            <Stat label="Booked ahead" value={hours(stats.upcoming.hours)} note={`${stats.upcoming.sessions} upcoming sessions`} />
            <Stat label="Site visits" value={stats.traffic.visits} note={`${stats.traffic.views} page views`} />
          </div>

          <div className="ov-grid">
            <WeekColumns title="Booked hours per week" weeks={stats.byWeek} field="hours" unit="hrs" />
            <WeekColumns title="Site visits per week" weeks={stats.byWeek} field="visits" unit="visits" />
            <BarList title="Booked hours by day of the week"
                     rows={stats.byWeekday.map((d) => ({ label: DAYS[d.day], value: d.hours }))} />
            <BarList title="Students by music major or minor"
                     rows={stats.byMajor.map((m) => ({ label: MAJORS[m.major] ?? m.major, value: m.students }))} />

            <section className="ov-card ov-card--wide">
              <h3>Students booking the most</h3>
              {stats.topStudents.length === 0 ? <p className="ov-empty">Nothing in this range.</p> : (
                <table className="admin-table">
                  <thead>
                    <tr><th>Name</th><th>Email</th><th>Sessions</th><th>Hours</th></tr>
                  </thead>
                  <tbody>
                    {stats.topStudents.map((s) => (
                      <tr key={s.email}><td>{s.name}</td><td>{s.email}</td><td>{s.sessions}</td><td>{s.hours}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <BarList title="Page views by page"
                     rows={stats.traffic.byPage.map((p) => ({ label: PAGES[p.path] ?? p.path, value: p.views }))} />
          </div>
          <p className="ov-footnote">
            &ldquo;On offer&rdquo; uses the current weekly shifts, up to the last bookable day. Visits are
            anonymous daily counts: the first page of each browser session counts as one visit.
          </p>
        </>
      )}
    </div>
  );
}
