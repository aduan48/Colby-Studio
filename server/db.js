import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import seedShifts from './shifts.js';

// DB_PATH lets the end-to-end tests use a throwaway database instead of the real one
const db = new Database(process.env.DB_PATH || fileURLToPath(new URL('./bookings.db', import.meta.url)));
db.pragma('foreign_keys = ON'); // deleting an engineer deletes their shifts

const isNew = !db.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'engineers'`).get();

db.exec(`
  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    start_time TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    music_major TEXT NOT NULL DEFAULT 'undecided',
    to_accomplish TEXT NOT NULL,
    equipment TEXT,
    reference_tracks TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS engineers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    year TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '' -- shown on the About page when filled in
  );

  -- the weekly schedule: day is 0 (Sun) to 6 (Sat); one shift per start time so slots never collide
  CREATE TABLE IF NOT EXISTS shifts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    engineer_id INTEGER NOT NULL REFERENCES engineers(id) ON DELETE CASCADE,
    day INTEGER NOT NULL,
    start_hour INTEGER NOT NULL,
    length INTEGER NOT NULL,
    UNIQUE (day, start_hour)
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// Databases made before engineers had a year and bio get the columns, and the bios from shifts.js
if (!db.prepare('PRAGMA table_info(engineers)').all().some((c) => c.name === 'bio')) {
  db.transaction(() => {
    db.exec(`ALTER TABLE engineers ADD COLUMN year TEXT NOT NULL DEFAULT '';
             ALTER TABLE engineers ADD COLUMN bio TEXT NOT NULL DEFAULT '';`);
    const fill = db.prepare('UPDATE engineers SET year = ?, bio = ? WHERE name = ?'); // after the columns exist
    for (const s of seedShifts) fill.run(s.Year, s.Bio, s.Manager);
  })();
}

// First run only: copy the old hard-coded schedule in, so staff start from what's live today.
// Runs once (when the tables are created), so deleting every engineer in admin never brings them back.
if (isNew) {
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const addEngineer = db.prepare('INSERT INTO engineers (name, email, year, bio) VALUES (?, ?, ?, ?)');
  const addShift = db.prepare('INSERT INTO shifts (engineer_id, day, start_hour, length) VALUES (?, ?, ?, ?)');
  db.transaction(() => {
    for (const s of seedShifts) {
      const { lastInsertRowid } = addEngineer.run(s.Manager, s.Email, s.Year, s.Bio);
      addShift.run(lastInsertRowid, DAYS.indexOf(s.Day), s['Time-Start'], s.Length);
    }
    db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('last_day', '2026-12-12')`).run();
  })();
}

export const getLastDay = () => db.prepare(`SELECT value FROM settings WHERE key = 'last_day'`).get()?.value ?? null;

export default db;
