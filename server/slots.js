import db from './db.js';

/**
 * Builds the list of bookable slots for a single date from the weekly shift schedule.
 *
 * The shifts table holds the studio's recurring weekly schedule (edited on the admin page).
 * This function finds the shifts that fall on the given date's weekday and turns each
 * one into a dated slot. It's the single source of truth for which slots exist: both
 * the availability route and the bookings route use it.
 *
 * @param {string} dateStr - A date in YYYY-MM-DD format, e.g. "2026-11-20"
 * @returns {Array<{ start: string, length: number, manager: string, managerEmail: string }>}
 *   Slots for that day, e.g.
 *   [{ start: "2026-11-20T14:00", length: 1, manager: "Jordan", managerEmail: "jordan@colby.edu" }]
 *   Returns an empty array if the date doesn't exist or no shifts fall on that weekday.
 */
export function slotsForDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (date.getMonth() !== m - 1) return [];

  return db.prepare(`
    SELECT s.start_hour, s.length, e.name, e.email
    FROM shifts s JOIN engineers e ON e.id = s.engineer_id
    WHERE s.day = ? ORDER BY s.start_hour
  `).all(date.getDay()).map(s => ({
    start: `${dateStr}T${String(s.start_hour).padStart(2, '0')}:00`,
    length: s.length,
    manager: s.name,
    managerEmail: s.email,
  }));
}