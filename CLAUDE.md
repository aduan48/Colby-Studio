# Colby Studio

Booking site for the Studio at Colby. **Read `AGENTS.md` first**: workflow (branch → PR → merge auto-deploys), testing and rules.

- `colby-studio-web/` — React + Vite front end (`src/pages`, `src/components`, `src/styles`, brand tokens in `src/index.css`)
- `server/` — Express API with SQLite (`bookings.db`), mailer, admin auth and site password gate (`middleware/`)

## Commands
- `npm run dev` (repo root) — runs the front end (port 5173) and the API (port 3001) together
- `npm --prefix server test` — API tests on a throwaway database
- `npm --prefix colby-studio-web run build` / `lint` / `test` / `test:e2e` (Playwright; CI runs server test + test + test:e2e on every push)

## Secrets — never read `.env`
- Do not open, cat, grep, print or edit `server/.env` or any `.env*` file. Access is denied in `.claude/settings.json`.
- Env vars are loaded in `server/env.js`. Known names: `ADMIN_PASSWORD`, `SITE_PASSWORD`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `GOOGLE_SCRIPT_URL`, `STUDIO_EMAIL`, `SECRETARY_EMAIL`, `HOST`, `PORT`, `NODE_ENV`, `DB_PATH` (tests only: points the API at a throwaway database).
- If a new variable is needed, reference it via `process.env.NAME` and ask the user to add the value themselves.
- Never hard-code secrets or commit `.env` (it is in `.gitignore`).

## Style
- Use the CSS variables in `src/index.css` (`--accent`, `--secondary-accent`, `--heading`, …) rather than raw colours.
- One CSS file per component in `src/styles/`.
