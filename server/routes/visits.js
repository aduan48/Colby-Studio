import { Router } from 'express';
import db from '../db.js';
import { todayAtStudio } from '../stats.js';

const router = Router();

// The public pages in App.jsx; anything else (admin, typos) is not counted, so the table can't fill with junk paths
const PAGES = ['/', '/booking', '/studio-booking', '/special-request', '/privacy-policy', '/about', '/archive'];

/**
 * POST /api/visits { path, first } counts one page view for today (first: true = the first page of a visit).
 * Only daily totals per page are kept: no IP, cookie or visitor id.
 * shortcut: anyone past the site gate can inflate the counts; fine for a rough trend, add a per-IP cap if they matter
 */
router.post('/', (req, res) => {
  const { path, first } = req.body ?? {};
  if (!PAGES.includes(path)) return res.status(400).json({ error: 'Unknown page' });
  db.prepare(`INSERT INTO traffic (day, path, views, visits) VALUES (?, ?, 1, ?)
              ON CONFLICT (day, path) DO UPDATE SET views = views + 1, visits = visits + excluded.visits`)
    .run(todayAtStudio(), path, first === true ? 1 : 0);
  res.status(204).end();
});

export default router;
