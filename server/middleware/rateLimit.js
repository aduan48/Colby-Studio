/* Caps the public email forms per IP, so one visitor can't mail-bomb an address
   through the receipts or use up the studio's Gmail sending quota. */

const LIMIT = 20;                   // submissions per IP...
const WINDOW_MS = 60 * 60 * 1000;   // ...per hour (high enough for students sharing a campus IP)

// shortcut: in memory, per process, cleared on restart; move to SQLite if the API ever runs as several processes
const hits = new Map(); // ip -> { count, resetAt }

export const formLimit = (req, res, next) => {
  const now = Date.now();
  const entry = hits.get(req.ip);
  if (!entry || entry.resetAt <= now) {
    hits.set(req.ip, { count: 1, resetAt: now + WINDOW_MS });
    return next();
  }
  if (entry.count >= LIMIT) return res.status(429).json({ error: 'Too many requests. Please try again later.' });
  entry.count++;
  next();
};
