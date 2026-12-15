import { Router } from 'express';
import { mailer, escapeHtml, nl2br, sendReceipt } from '../mailer.js';

const router = Router();

const clip = (s, max) => String(s ?? '').trim().slice(0, max);
const SECRETARY_EMAIL = process.env.SECRETARY_EMAIL;// "zcpale29@colby.edu"

/**
 * POST /api/live-recording
 *
 * Handles requests for the studio to record a live event, such as a concert or ensemble
 * performance. Unlike session bookings, these aren't tied to the shift schedule or saved
 * to the database: each request is emailed to staff to review and confirm manually.
 *
 * Request body (JSON):
 *   { date, start_time, duration, name, email, group,
 *     toAccomplish, equipment, additional }
 *
 * Steps:
 *   1. Sanitizes the text fields (trims whitespace and caps each field's length).
 *   2. Validates the request: the date can't be in the past, and a name, a valid
 *      email, a goal, and a group name are required.
 *   3. Emails the request to the studio account and the secretary (reply-to: the sender),
 *      then sends the sender a fixed-text receipt with none of their own text in it.
 *
 * Responses:
 *   201 { ok: true }   request sent
 *   400 { error }      invalid or missing input
 *   429 { error }      too many submissions from this IP (see middleware/rateLimit.js)
 *   500 { error }      the email failed to send (nothing is saved, so the request is lost)
 */
router.post('/', async (req, res) => {
  const { request_date, start_time, duration, name, email, group, toAccomplish, equipment, additional } = req.body ?? {};

  const cleanName = clip(name, 100);
  const cleanEmail = clip(email, 200);
  const cleanGroup = clip(group, 100);
  const cleanGoal = clip(toAccomplish, 2000);
  const cleanEquipment = clip(equipment, 1000);
  const cleanAdditional = clip(additional, 1000);

  // compare YYYY-MM-DD strings in the studio's timezone; new Date(request_date) is UTC midnight, which made tomorrow "past" after 7pm
  const todayAtStudio = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/New_York' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(request_date)) return res.status(400).json({ error: 'Please pick a date' });
  if (!/^\d{2}:\d{2}$/.test(start_time)) return res.status(400).json({ error: 'Please pick a start time' });
  const hours = Number(duration);
  if (!(hours > 0 && hours <= 24)) return res.status(400).json({ error: 'Duration must be between 0 and 24 hours' });
  if (request_date < todayAtStudio) return res.status(400).json({ error: 'That time has already passed' });
  if (!cleanName) return res.status(400).json({ error: 'Please enter your name' });
  if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return res.status(400).json({ error: 'Please enter a valid email' });
  if (!cleanGoal) return res.status(400).json({ error: 'Please describe what you want to accomplish' });
  if (!cleanGroup) return res.status(400).json({ error: 'Please enter your group name' });

  const details = `
    <p><b>When:</b> ${request_date} ${start_time} (${hours} hr)<br>
       <b>Group:</b> ${escapeHtml(cleanGroup)}<br>
       <b>Goal:</b> ${nl2br(cleanGoal)}<br>
       <b>Equipment:</b> ${nl2br(cleanEquipment) || 'None'}<br>
       <b>Additional Information:</b> ${nl2br(cleanAdditional) || 'None'}</p>`;
  
  try {
    await mailer.sendMail({
      from: `Studio at Colby <${process.env.STUDIO_EMAIL}>`,
      replyTo: cleanEmail, // staff reply straight to the visitor
      to: [process.env.GMAIL_USER, SECRETARY_EMAIL].filter(Boolean),
      subject: `${cleanGroup} Live Recording Request for ${request_date} ${start_time}`,
      html: `<p>${escapeHtml(cleanName)} (${escapeHtml(cleanEmail)}) has requested a studio session on ${request_date} ${start_time}.</p>
        ${details}`,
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Server error' });
  }

  // date and time passed the format checks above, so they are safe to include
  await sendReceipt(cleanEmail, 'We got your live recording request',
    `<p>Thanks! The Studio at Colby got your live recording request for ${request_date} at ${start_time}.</p>
     <p>Staff will review it and confirm by email.</p>`);

  res.status(201).json({ ok: true });

});

export default router;