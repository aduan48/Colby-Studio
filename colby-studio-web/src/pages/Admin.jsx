import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import ShiftCalendar, { DAYS, hourLabel } from '../components/ShiftCalendar';
import AdminOverview from '../components/AdminOverview';
import '../styles/Admin.css';

/** fetch wrapper: sends JSON, throws on errors so callers can show them */
const api = async (url, options = {}) => {
  const res = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Request failed'), { status: res.status });
  return data;
};

/** Which tabs each admin page shows: /admin runs the studio, /admin/archive edits the Archive page */
const SECTIONS = {
  studio: ['overview', 'sessions', 'engineers', 'shifts'], // the first tab is what /admin opens on
  archive: ['news', 'playlists'],
};

const show = (v) => (v === null || v === undefined || v === '' ? '—' : String(v));

/**
 * What each tab shows: the table columns, and the fields of its create/edit form.
 * Field keys are the API's column names. options: [value, label] pairs (a function gets the engineer list).
 */
const TABS = {
  sessions: {
    columns: ['start_time', 'length', 'name', 'email', 'music_major', 'to_accomplish'],
    fields: [
      { key: 'start_time', label: 'Date and time', type: 'datetime-local' },
      { key: 'length', label: 'Length', hint: 'Leave empty to use the shift at that time (1 hour if there is none).',
        options: Array.from({ length: 12 }, (_, k) => [k + 1, `${k + 1} hour${k ? 's' : ''}`]) },
      { key: 'name', label: 'Name' },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'music_major', label: 'Music major/minor',
        options: ['major', 'minor', 'undecided', 'neither'].map((m) => [m, m]) },
      { key: 'to_accomplish', label: 'Goal', textarea: true },
      { key: 'equipment', label: 'Equipment', textarea: true },
      { key: 'reference_tracks', label: 'Reference tracks', textarea: true },
    ],
  },
  engineers: {
    columns: ['name', 'year', 'email'],
    fields: [
      { key: 'name', label: 'Name' },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'year', label: 'Class year' },
      { key: 'bio', label: 'About page bio', textarea: 8,
        hint: 'Shown on the About page. Leave empty to keep them off it.' },
    ],
  },
  shifts: {
    fields: [
      { key: 'engineer_id', label: 'Engineer', options: (engineers) => engineers.map((e) => [e.id, e.name]) },
      { key: 'day', label: 'Day', options: DAYS.map((d, i) => [i, d]) },
      { key: 'start_hour', label: 'Start time', options: Array.from({ length: 24 }, (_, h) => [h, hourLabel(h)]) },
      { key: 'length', label: 'Length',
        options: Array.from({ length: 12 }, (_, k) => [k + 1, `${k + 1} hour${k ? 's' : ''}`]) },
    ],
  },
  news: {
    noun: 'story', // for "New story"; other tabs drop the plural s
    columns: ['date', 'title', 'source'],
    fields: [
      { key: 'title', label: 'Headline' },
      { key: 'source', label: 'Published in', hint: 'e.g. Colby Echo' },
      { key: 'author', label: 'Author' },
      { key: 'date', label: 'Date published', type: 'date' },
      { key: 'link', label: 'Link to the story', type: 'url' },
      { key: 'summary', label: 'Summary', textarea: 8, hint: 'Shown under "Read more" on the Archive page.' },
    ],
  },
  playlists: {
    columns: ['title', 'link'],
    fields: [
      { key: 'title', label: 'Title', hint: 'e.g. Studio Fall 2026' },
      { key: 'link', label: 'Samply link', type: 'url', hint: 'The share link from Samply (samply.app/p/…).' },
      { key: 'embed', label: 'Player link (optional)', type: 'url',
        hint: 'Leave empty for Samply: the player is made from the share link.' },
    ],
  },
};

function Admin({ section = 'studio' }) {
  const [authed, setAuthed] = useState(null); // null = checking
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const types = SECTIONS[section];
  const [type, setType] = useState(types[0]);
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(null); // the row being edited, or {} for a new one
  const [draft, setDraft] = useState({});
  const [engineers, setEngineers] = useState([]); // for the shift form's engineer picker
  const [lastDay, setLastDay] = useState('');
  const [lastDayStatus, setLastDayStatus] = useState('');

  // am I already signed in?
  useEffect(() => {
    api('/api/admin/auth/session').then((d) => setAuthed(d.ok)).catch(() => setAuthed(false));
  }, []);

  // once signed in, load the booking cutoff
  useEffect(() => {
    if (authed && section === 'studio') api('/api/availability/last-day').then((d) => setLastDay(d.lastDay ?? ''));
  }, [authed, section]);

  const load = () =>
    api(`/api/admin/${type}`)
      .then(setRows)
      .catch((e) => (e.status === 401 ? setAuthed(false) : setError(e.message)));

  // load rows whenever the tab changes
  useEffect(() => {
    if (!authed || !type) return;
    setSelected(null);
    setError('');
    if (type === 'overview') return; // AdminOverview loads its own numbers
    load();
    if (type === 'shifts') api('/api/admin/engineers').then(setEngineers);
  }, [authed, type]);

  const login = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api('/api/admin/auth/login', { method: 'POST', body: JSON.stringify({ password }) });
      setPassword('');
      setAuthed(true);
    } catch (err) {
      setError(err.message);
    }
  };

  const logout = async () => {
    await api('/api/admin/auth/logout', { method: 'POST' });
    setAuthed(false);
  };

  const open = (row) => {
    setError('');
    setSelected(row);
    setDraft(row);
  };

  const save = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const isNew = selected.id === undefined;
      await api(isNew ? `/api/admin/${type}` : `/api/admin/${type}/${selected.id}`, {
        method: isNew ? 'POST' : 'PUT',
        body: JSON.stringify(draft),
      });
      setSelected(null);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const remove = async (row) => {
    const what = type === 'engineers' ? `${row.name}? Their shifts and About page bio will be deleted too.`
      : type === 'shifts' ? `${row.engineer}'s ${DAYS[row.day]} ${hourLabel(row.start_hour)} shift?`
      : type === 'sessions' ? `${row.name}'s booking on ${row.start_time?.replace('T', ' at ')}?`
      : `"${row.title}"? It comes off the Archive page.`;
    if (!window.confirm(`Delete ${what} This can't be undone.`)) return;
    try {
      await api(`/api/admin/${type}/${row.id}`, { method: 'DELETE' });
      setRows((r) => r.filter((x) => x.id !== row.id));
      setSelected(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const saveLastDay = async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/last-day', { method: 'PUT', body: JSON.stringify({ lastDay }) });
      setLastDayStatus('Saved');
    } catch (err) {
      setLastDayStatus(err.message);
    }
  };

  if (authed === null) return null;

  if (!authed) {
    return (
      <main className="admin admin--login">
        <form className="admin-card" onSubmit={login}>
          <p className="admin-kicker">Admin</p>
          <h1>Sign in</h1>
          <label htmlFor="admin-pw">Password</label>
          <input id="admin-pw" type="password" value={password}
                 onChange={(e) => setPassword(e.target.value)} autoFocus />
          {error && <p className="admin-error" role="alert">{error}</p>}
          <button type="submit" className="admin-btn">Enter</button>
        </form>
      </main>
    );
  }

  const tab = TABS[type] ?? { columns: [], fields: [] };

  return (
    <main className="admin">
      <header className="admin-head">
        <h1>Admin</h1>
        <nav className="admin-pages" aria-label="Admin pages">
          <NavLink to="/admin" end>Studio</NavLink>
          <NavLink to="/admin/archive">Archive</NavLink>
        </nav>
        <button className="admin-btn admin-btn--ghost" onClick={logout}>Sign out</button>
      </header>

      {section === 'studio' && (
      <form className="admin-setting" onSubmit={saveLastDay}>
        <label htmlFor="admin-last-day">Students can book up to</label>
        <input id="admin-last-day" type="date" value={lastDay}
               onChange={(e) => { setLastDay(e.target.value); setLastDayStatus(''); }} />
        <button type="submit" className="admin-btn admin-btn--ghost">Save date</button>
        {lastDayStatus && <span role="status">{lastDayStatus}</span>}
      </form>
      )}

      <nav className="admin-tabs">
        {types.map((t) => (
          <button key={t} className={`admin-tab ${t === type ? 'is-active' : ''}`}
                  onClick={() => setType(t)}>
            {t}
          </button>
        ))}
        {type !== 'overview' && (
          <button className="admin-btn admin-tabs__new" onClick={() => open({})}>
            New {tab.noun ?? type.replace(/s$/, '')}
          </button>
        )}
      </nav>

      {error && !selected && <p className="admin-error" role="alert">{error}</p>}

      <div className="admin-body">
        {type === 'overview' ? (
          <AdminOverview />
        ) : type === 'shifts' ? (
          <ShiftCalendar shifts={rows} selectedId={selected?.id} onEdit={open}
                         onAdd={(day, h) => open({ day, start_hour: h, length: Math.min(4, 24 - h) })} />
        ) : (
        <div className="admin-table-wrap">
          {rows.length === 0 ? (
            <p className="admin-empty">Nothing here yet.</p>
          ) : (
            <table className="admin-table">
              <thead>
                <tr>
                  {tab.columns.map((c) => <th key={c}>{c.replace(/_/g, ' ')}</th>)}
                  <th><span className="visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} onClick={() => open(row)}
                      className={selected?.id === row.id ? 'is-selected' : ''}>
                    {tab.columns.map((c) => <td key={c}>{show(row[c])}</td>)}
                    <td className="admin-table__actions">
                      <button type="button" className="admin-row-delete"
                              aria-label={`Delete ${row.name ?? row.title ?? `#${row.id}`}`}
                              onClick={(e) => { e.stopPropagation(); remove(row); }}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        )}

        {selected && (
          <aside className="admin-detail">
            <div className="admin-detail__head">
              <h2>{selected.id ? `#${selected.id}` : `New ${tab.noun ?? type.replace(/s$/, '')}`}</h2>
              <button className="admin-btn admin-btn--ghost" onClick={() => setSelected(null)}>Close</button>
            </div>
            <form className="admin-form" onSubmit={save}>
              {tab.fields.map((f) => {
                const id = `admin-field-${f.key}`;
                const props = {
                  id,
                  value: draft[f.key] ?? '',
                  onChange: (e) => setDraft((d) => ({ ...d, [f.key]: e.target.value })),
                };
                const options = typeof f.options === 'function' ? f.options(engineers) : f.options;
                return (
                  <div key={f.key}>
                    <label htmlFor={id}>{f.label}</label>
                    {options ? (
                      <select {...props}>
                        <option value="" disabled>Choose…</option>
                        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    ) : f.textarea ? (
                      <textarea rows={f.textarea === true ? 3 : f.textarea} {...props} />
                    ) : (
                      <input type={f.type ?? 'text'} {...props} />
                    )}
                    {f.hint && <small className="admin-hint">{f.hint}</small>}
                  </div>
                );
              })}
              {error && <p className="admin-error" role="alert">{error}</p>}
              <button type="submit" className="admin-btn">Save</button>
            </form>
            {type === 'engineers' && selected.id && (
              <a className="admin-link" href={`/about#engineer-${selected.id}`} target="_blank" rel="noreferrer">
                View on the About page ↗
              </a>
            )}
            {selected.id && (
              <button className="admin-btn admin-btn--danger" onClick={() => remove(selected)}>
                Delete
              </button>
            )}
          </aside>
        )}
      </div>
    </main>
  );
}

export default Admin;
