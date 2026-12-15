import { Router } from 'express';
import db from '../db.js';

const router = Router();

/** GET /api/engineers -> engineers with a bio, for the About page (no emails) */
router.get('/', (req, res) => {
  res.json(db.prepare(`SELECT id, name, year, bio FROM engineers WHERE bio != '' ORDER BY id`).all());
});

export default router;
