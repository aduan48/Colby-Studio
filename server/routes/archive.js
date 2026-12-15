import { Router } from 'express';
import db from '../db.js';

const router = Router();

/** GET /api/archive -> { news, playlists } for the Archive page, newest first (edited at /admin/archive) */
router.get('/', (req, res) => {
  res.json({
    news: db.prepare('SELECT * FROM news ORDER BY date DESC, id DESC').all(),
    playlists: db.prepare('SELECT * FROM playlists ORDER BY id DESC').all(),
  });
});

export default router;
