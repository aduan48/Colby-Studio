/**
 * A database made before engineers had a year and bio (the first admin release), and before the
 * archive tables, must upgrade on startup without losing shifts or bookings. Runs in its own process, since db.js opens one database.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('an old database gains engineer bios, booking lengths and the archive, losing nothing', async () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'studio-migrate-test-')), 'old.db');
  const old = new Database(file);
  old.exec(`
    CREATE TABLE bookings (id INTEGER PRIMARY KEY AUTOINCREMENT, start_time TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
      email TEXT NOT NULL, music_major TEXT NOT NULL DEFAULT 'undecided', to_accomplish TEXT NOT NULL,
      equipment TEXT, reference_tracks TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE engineers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL);
    CREATE TABLE shifts (id INTEGER PRIMARY KEY AUTOINCREMENT, engineer_id INTEGER NOT NULL REFERENCES engineers(id) ON DELETE CASCADE,
      day INTEGER NOT NULL, start_hour INTEGER NOT NULL, length INTEGER NOT NULL, UNIQUE (day, start_hour));
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    INSERT INTO engineers (name, email) VALUES ('Zoe Paley', 'z@colby.edu'), ('Someone New', 'n@colby.edu');
    INSERT INTO shifts (engineer_id, day, start_hour, length) VALUES (1, 3, 16, 4);
    INSERT INTO bookings (start_time, name, email, to_accomplish) VALUES ('2026-12-01T15:00', 'Kept', 'k@colby.edu', 'x'),
      ('2026-12-02T16:00', 'On shift', 's@colby.edu', 'x');
  `);
  old.close();

  process.env.DB_PATH = file;
  const { default: db } = await import('../db.js');

  const engineers = db.prepare('SELECT name, year, bio FROM engineers ORDER BY id').all();
  assert.equal(engineers.length, 2); // nothing re-seeded
  assert.equal(engineers[0].year, '2028');
  assert.match(engineers[0].bio, /Steely Dan/);
  assert.deepEqual(engineers[1], { name: 'Someone New', year: '', bio: '' });
  assert.equal(db.prepare('SELECT count(*) AS n FROM shifts').get().n, 1);
  assert.equal(db.prepare('SELECT name FROM bookings ORDER BY id').get().name, 'Kept');
  // bookings get a length: the shift's on Wednesday 4 pm, else 1 hour
  assert.deepEqual(db.prepare('SELECT length FROM bookings ORDER BY id').all().map((b) => b.length), [1, 4]);
  assert.equal(db.prepare('SELECT count(*) AS n FROM news').get().n, 2);
  assert.equal(db.prepare('SELECT title FROM playlists ORDER BY id DESC').get().title, 'Studio Fall 2026');
});
