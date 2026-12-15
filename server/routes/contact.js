import { Router } from 'express';
import { mailer, escapeHtml, nl2br, sendReceipt } from '../mailer.js';

const router = Router();

const clip = (s, max) => String(s ?? '').trim().slice(0, max);
const SECRETARY_EMAIL = process.env.SECRETARY_EMAIL;

/**
 * POST /api/contact
 *
 * Handles the site's contact form. Nothing is stored; the message is sent as an email.
 *
 * Request body (JSON):
 *   { name, email, message }
 *
 * Steps:
 *   1. Sanitizes the input (trims whitespace and caps each field's length).
 *   2. Validates that a name and a valid email were provided.
 *   3. Emails the message to the studio inbox and the secretary (reply-to: the sender),
 *      then sends the sender a fixed-text receipt with none of their own text in it.
 *      All user text in the staff email is HTML-escaped.
 *
 * Responses:
 *   201 { ok: true }   message sent
 *   400 { error }      missing name or invalid email
 *   429 { error }      too many submissions from this IP (see middleware/rateLimit.js)
 *   500 { error }      the email failed to send (unlike bookings, there's no saved
 *                      record, so a failed email means the message was lost)
 */
router.post('/', async (req, res) => {
    const { name, email, message } = req.body ?? {};

    const cleanName = clip(name, 100);
    const cleanEmail = clip(email, 200);
    const cleanMessage = clip(message, 1000);

    if (!cleanName) return res.status(400).json({ error: 'Please enter your name' });
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return res.status(400).json({ error: 'Please enter a valid email' });
    
    const details = `
        <p><b>Name:</b> ${escapeHtml(cleanName)}<br>
        <b>Email:</b> ${escapeHtml(cleanEmail)}<br>
        <b>Message:</b> ${nl2br(cleanMessage)}</p>
    `;

    try {
        await mailer.sendMail({
            from: `Studio at Colby <${process.env.STUDIO_EMAIL}>`,
            replyTo: cleanEmail, // staff reply straight to the visitor
            to: [process.env.STUDIO_EMAIL, SECRETARY_EMAIL].filter(Boolean),
            subject: `Contact Form Submission from ${cleanName}`,
            html: `<p>${escapeHtml(cleanName)} (${escapeHtml(cleanEmail)}) has sent a message through the contact form.</p>
                ${details}`,
        });
    } catch (e) {
        console.error(e);
        return res.status(500).json({ error: 'Server error' });
    }

    await sendReceipt(cleanEmail, 'We got your message',
        '<p>Thanks for writing to the Studio at Colby. We got your message and will reply soon.</p>');

    res.status(201).json({ ok: true });

});

export default router;