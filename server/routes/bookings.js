import { Router } from 'express';
import db, { getLastDay } from '../db.js';
import { mailer, escapeHtml, nl2br } from '../mailer.js';
import { slotsForDate } from '../slots.js';

const router = Router();

const MUSIC_OPTIONS = ['major', 'minor', 'undecided', 'neither']; //music opstions
const SECRETARY_EMAIL = process.env.SECRETARY_EMAIL;// "zcpale29@colby.edu"
const clip = (s, max) => String(s ?? '').trim().slice(0, max); //helper method that trims a srring to a certain size
const GOOGLE_SCRIPT_URL = process.env.GOOGLE_SCRIPT_URL; //the sheet to send info to

/**
 * Trims and caps every booking field (shared with the admin page's create/edit).
 * Returns { error } if a required field is missing, otherwise { row } with the table's columns.
 */
export function cleanBooking({ name, email, musicMajor, toAccomplish, equipment, referenceTracks } = {}) {
  const row = {
    name: clip(name, 100),
    email: clip(email, 200),
    music_major: MUSIC_OPTIONS.includes(musicMajor) ? musicMajor : 'undecided',
    to_accomplish: clip(toAccomplish, 2000),
    equipment: clip(equipment, 1000),
    reference_tracks: clip(referenceTracks, 1000),
  };
  if (!row.name) return { error: 'Please enter your name' };
  if (!/^\S+@\S+\.\S+$/.test(row.email)) return { error: 'Please enter a valid email' };
  if (!row.to_accomplish) return { error: 'Please describe what you want to accomplish' };
  return { row };
}

/**
 * POST /api/bookings
 *
 * Creates a studio booking from the booking form.
 *
 * Request body (JSON):
 *   { start, name, email, musicMajor, toAccomplish, equipment, referenceTracks }
 *
 * Steps:
 *   1. Sanitizes every field (trims, caps length, restricts musicMajor to known options).
 *   2. Validates the booking: the slot must exist in the schedule, be in the future,
 *      and include a name, a valid email, and a session goal.
 *   3. Saves the booking to SQLite. A UNIQUE constraint on start_time guarantees a slot
 *      can only be booked once, even if two people submit at the same moment.
 *   4. Emails a confirmation to the user, cc'ing the slot's studio manager and the secretary.
 *   5. Responds to the client, then logs the booking to a Google Sheet in the background.
 *
 * Responses:
 *   201 { ok: true }   booking saved
 *   400 { error }      invalid slot or form input
 *   409 { error }      slot was just taken by someone else
 *   500 { error }      unexpected database error
 *
 * A failed email or Sheets request is logged but does not fail the booking,
 * since the database is the source of truth.
 */
router.post('/', async (req, res) => {
  const { start } = req.body ?? {};
  
  const STUDIO_EMAIL = process.env.STUDIO_EMAIL; 

  const date = typeof start === 'string' ? start.slice(0, 10) : null;
  const slot = date ? slotsForDate(date).find(s => s.start === start) : null; //find the matchign slot with the start time

  //validates the selections
  if (!slot) return res.status(400).json({ error: 'That time slot does not exist' });
  // compare wall-clock strings in the studio's timezone; new Date(start) would use the server's zone (UTC in prod)
  const nowAtStudio = new Date().toLocaleString('sv-SE', { timeZone: 'America/New_York' }).replace(' ', 'T').slice(0, 16);
  if (start < nowAtStudio) return res.status(400).json({ error: 'That time has already passed' });
  const lastDay = getLastDay();
  if (lastDay && date > lastDay) return res.status(400).json({ error: 'Bookings are closed for that date' });

  //cleans the responses
  const { row, error } = cleanBooking(req.body);
  if (error) return res.status(400).json({ error });
  const { name: cleanName, email: cleanEmail, music_major: cleanMajor, to_accomplish: cleanGoal,
          equipment: cleanEquipment, reference_tracks: cleanRefs } = row;

  //inserts the new booking into the db
  try {
    db.prepare(`
      INSERT INTO bookings (start_time, name, email, music_major, to_accomplish, equipment, reference_tracks, length)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(start, cleanName, cleanEmail, cleanMajor, cleanGoal, cleanEquipment, cleanRefs, slot.length);
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE')
      return res.status(409).json({ error: 'That slot was just taken. Please pick another time.' });
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }

  //components for the email
  const when = start.replace('T', ' at ');
  const details = `
    <p><b>When:</b> ${when} (${slot.length} hr)<br>
       <b>Music major/minor:</b> ${cleanMajor}<br>
       <b>Goal:</b> ${nl2br(cleanGoal)}<br>
       <b>Equipment:</b> ${nl2br(cleanEquipment) || 'None'}<br>
       <b>Reference tracks:</b> ${nl2br(cleanRefs) || 'None'}</p>`;

  //sends the email
  try {
    await mailer.sendMail({
      from: `Studio at Colby <${STUDIO_EMAIL}>`,
      replyTo: STUDIO_EMAIL,
      to: cleanEmail,
      cc: [slot.managerEmail || process.env.GMAIL_USER, SECRETARY_EMAIL],
      subject: 'Your studio booking is confirmed',
      html: `<p>Hi ${escapeHtml(cleanName)},</p>
             <p>You're booked for <b>${when}</b> with ${escapeHtml(slot.manager)}.</p>
             ${details}`,
    });
  } catch (e) {
    console.error('Email failed:', e);
  }

  res.status(201).json({ ok: true });

  //send the info to the google sheet adding in a timestamp as well
  if (!GOOGLE_SCRIPT_URL) return console.warn('GOOGLE_SCRIPT_URL not set; skipping Sheets');

    try {
        const response = await fetch(GOOGLE_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' }, // avoids Apps Script's preflight issues
        body: JSON.stringify({
            timeStamp: new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }),
            start,
            name: cleanName,
            email: cleanEmail,
            musicMajor: cleanMajor,
            toAccomplish: cleanGoal,
            equipment: cleanEquipment,
            referenceTracks: cleanRefs,
            manager: slot.manager,
        }),
        redirect: 'follow',
        });

        const text = await response.text();
        let parsed;
        try { parsed = JSON.parse(text); } catch { parsed = null; }

        if (!response.ok || parsed?.result !== 'success') {
        console.error('Sheets logging failed:', response.status, text.slice(0, 300));
        }
    } catch (e) {
        console.error('Sheets request failed:', e.message);
    }
});


export default router;