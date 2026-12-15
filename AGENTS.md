# AGENTS.md

How to work in this repo, for people and coding agents alike. Read this before changing anything.
`README.md` explains how the site works; this file explains how to change it safely.

## What this is

The booking site for the Studio at Colby: <https://thestudioatcolby.org>.

- `colby-studio-web/`: React + Vite front end (`src/pages`, `src/components`, `src/styles`)
- `server/`: Express API with SQLite (`server/bookings.db`, git-ignored)
- Staff run the studio from `/admin`: bookings, engineers and bios, weekly shifts, and the last bookable day;
  and the Archive page's news and playlists from `/admin/archive`.
  None of that should ever need a code change, so keep it that way.

## Setup

```bash
npm install                          # repo root (concurrently)
npm ci --prefix server
npm ci --prefix colby-studio-web
npx --prefix colby-studio-web playwright install chromium   # once, for end-to-end tests
npm run dev                          # front end on :5173, API on :3001
```

`npm run dev` needs `server/.env`. Ask the maintainer for it; never create, read or print it yourself (see Secrets).

## Commands

| What | Command |
|---|---|
| Server tests (API rules, validation, database upgrades) | `npm --prefix server test` |
| Front-end unit tests | `npm --prefix colby-studio-web test -- --run` |
| End-to-end tests (real browser, real API, throwaway DB) | `npm --prefix colby-studio-web run test:e2e` |
| Build | `npm --prefix colby-studio-web run build` |
| Lint | `npm --prefix colby-studio-web run lint` (not in CI yet: about 25 old errors; don't add new ones) |

**Run all three test commands before every push.** CI runs the same three.

## How changes reach the live site

```
branch → commit → push → pull request → CI passes → merge to main → auto-deploy
```

- **Never commit or push straight to `main`.** A push to `main` deploys to production automatically
  (`.github/workflows/ci.yml`: the `deploy` job SSHes into Lightsail and runs `~/deploy.sh`).
- Make a branch: `git switch -c short-description`.
- Open a pull request: `gh pr create --base main`. CI runs tests on it; `deploy` shows **skipped** on a PR. That's normal.
- Merge only when CI is green. After merging, watch the run: `gh run watch` should end with `Deployed.`
- A deploy restarts the API, which signs every admin out (sessions live in memory).
- Don't merge for someone unless they ask: merging changes the live site.

### Commits

- One change per commit; a short imperative summary line (`Add shift calendar to admin`), then a blank line and bullets for detail.
- Stage files by name or folder. Never commit `.env`, `server/bookings.db`, `test-results/`, `playwright-report/` or `node_modules/`
  (all git-ignored; check `git status` anyway).

## Secrets

- Never open, cat, grep, print or edit `server/.env` or any `.env*` file. Access is denied in `.claude/settings.json`.
- Env var names are listed in `CLAUDE.md` and README → Configuration. Reference new ones as `process.env.NAME`
  and ask the maintainer to add the value on the server.
- Never hard-code passwords, email credentials or API keys. Test passwords live in `playwright.config.js` and
  `server/test/api.test.js` and are fake.

## Rules that have bitten us

**Database changes need an upgrade path.** `CREATE TABLE IF NOT EXISTS` never adds columns to a table that already exists,
so the live database (and every developer's local one) keeps the old shape and the API crashes with `no such column`.
When you add a column, also add an upgrade in `server/db.js` (see the `PRAGMA table_info(engineers)` block) and a test like
`server/test/migrate.test.js` that starts from the old shape and checks nothing is lost.

**`server/shifts.js` is seed data only.** It fills an empty database once. Editing it does nothing to the live site; staff edit
engineers and shifts on the admin page.

**Tests must not depend on today's date.** The booking cutoff is a database setting; tests set it through the admin API
(`test.beforeAll` in `e2e/booking.e2e.js`). Don't hard-code dates that will pass into the past.

**Admin tabs come in pairs.** A new admin type needs an entry in `TYPES` in `server/routes/admin.js` (table, list query, `clean()`
that validates and returns fixed column names) and in `TABS` in `src/pages/Admin.jsx` (columns and form fields), and a place in `SECTIONS` there
(`studio` for `/admin`, `archive` for `/admin/archive`).
Table and column names are never taken from the request.

**Validate on the server.** The browser's checks are for convenience. Every value from a request is checked in the route
(see `cleanBooking` in `routes/bookings.js` and the `clean()` functions in `routes/admin.js`).

**Emails and the Google Sheet only fire from the public booking form.** Tests run with `NODE_ENV=test` (fake mailer) and a
blank `GOOGLE_SCRIPT_URL`; keep it that way in any new test.

## Writing tests

- Server rule or validation → `server/test/*.test.js` (Node's built-in `node:test`, no extra dependencies).
- A component's behavior → `colby-studio-web/src/test/*.test.jsx` (Vitest + Testing Library).
- A whole user flow across pages → `colby-studio-web/e2e/booking.e2e.js` (Playwright).
- Playwright gotchas: `getByLabel` matches substrings, so pass `{ exact: true }` for short labels like `Name` or `Day`;
  the site sits behind a password gate (use the `unlock()` helper); a 3.7 s splash covers the page on load.
- Check a new test can fail: break the code it covers, see it go red, then put the code back.

## Style

- Use the CSS variables in `colby-studio-web/src/index.css` (`--accent`, `--text`, `--mono`, …) rather than raw colours.
- One CSS file per component in `src/styles/`.
- Follow the surrounding code; keep changes small. Don't add a dependency for something a few lines can do.
- Buttons and inputs need accessible names (labels or `aria-label`); tests find elements by role and name.

## Done means

- [ ] All three test commands pass locally
- [ ] New behavior has a test; database changes have an upgrade and a migration test
- [ ] `README.md` updated if routes, tables, commands or staff tasks changed
- [ ] Work is on a branch with a pull request, CI is green
- [ ] No secrets, databases or test output in the diff
