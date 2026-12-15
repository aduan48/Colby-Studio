import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import seedShifts from './shifts.js';
import * as seedArchive from './archive.js';

// DB_PATH lets the end-to-end tests use a throwaway database instead of the real one
const db = new Database(process.env.DB_PATH || fileURLToPath(new URL('./bookings.db', import.meta.url)));
db.pragma('foreign_keys = ON'); // deleting an engineer deletes their shifts

const hasTable = (name) => !!db.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`).get(name);
const isNew = !hasTable('engineers');
const isNewArchive = !hasTable('news'); // live databases made before the archive moved out of Archive.jsx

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
    length INTEGER NOT NULL DEFAULT 1, -- hours, copied from the shift when booked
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

  -- the Archive page: news stories (newest date first) and Samply playlists (newest id first)
  CREATE TABLE IF NOT EXISTS news (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    source TEXT NOT NULL,
    author TEXT NOT NULL,
    date TEXT NOT NULL, -- YYYY-MM-DD
    link TEXT NOT NULL,
    summary TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS playlists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    embed TEXT NOT NULL, -- the player URL shown in the iframe
    link TEXT NOT NULL   -- the "Open in Samply" link
  );

  -- anonymous page counts for the admin overview: no IP, cookie or visitor id is stored
  CREATE TABLE IF NOT EXISTS traffic (
    day TEXT NOT NULL,   -- YYYY-MM-DD, studio time
    path TEXT NOT NULL,
    views INTEGER NOT NULL DEFAULT 0,
    visits INTEGER NOT NULL DEFAULT 0, -- first page of a browser session
    PRIMARY KEY (day, path)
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

// Databases made before bookings stored their length: take it from the shift at that weekday and hour (else 1)
if (!db.prepare('PRAGMA table_info(bookings)').all().some((c) => c.name === 'length')) {
  db.transaction(() => {
    db.exec(`ALTER TABLE bookings ADD COLUMN length INTEGER NOT NULL DEFAULT 1`);
    db.exec(`UPDATE bookings SET length = COALESCE((
               SELECT s.length FROM shifts s
               WHERE s.day = CAST(strftime('%w', substr(bookings.start_time, 1, 10)) AS INTEGER)
                 AND s.start_hour = CAST(substr(bookings.start_time, 12, 2) AS INTEGER)), 1)`);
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

// Once, when the archive tables are created: copy in what Archive.jsx used to hard-code
if (isNewArchive) {
  const addNews = db.prepare('INSERT INTO news (title, source, author, date, link, summary) VALUES (@title, @source, @author, @date, @link, @summary)');
  const addPlaylist = db.prepare('INSERT INTO playlists (title, embed, link) VALUES (@title, @embed, @link)');
  db.transaction(() => {
    seedArchive.news.forEach((n) => addNews.run(n));
    seedArchive.playlists.forEach((p) => addPlaylist.run(p));
  })();
}

export const getLastDay = () => db.prepare(`SELECT value FROM settings WHERE key = 'last_day'`).get()?.value ?? null;

export default db;
