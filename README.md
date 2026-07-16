# ⛳ GHIN Handicap Tester

A small web app to test the unofficial [`n8io/ghin`](https://github.com/n8io/ghin)
package — verify you get the correct **Handicap Index** and other golfer info
straight from the GHIN API.

The `ghin` package must run server-side (it authenticates and the GHIN API
blocks browser requests), so this app is a tiny **Express** server wrapping the
package plus a single-page UI.

## What you can do

- **Look up by GHIN number** — enter a GHIN #, get the Handicap Index, full
  profile (name, club, association, status, low HI, revision date, caps), club
  memberships, and recent scores.
- **Search golfers** — by first/last name, exact GHIN #, state, or country,
  with sorting and paging. Click any result to load its full handicap details.

## Requirements

- Node.js 20+ (developed on Node 24)
- A valid **GHIN account** (username/email + password). The package is an
  *unofficial* wrapper and logs in with your own GHIN credentials.

## Setup

```bash
npm install
```

(Optional) pre-fill your credentials so you don't type them on the page:

```bash
cp .env.example .env
# edit .env and set GHIN_USERNAME / GHIN_PASSWORD
```

## Run

```bash
npm start
# or, auto-restart on changes:
npm run dev
```

Then open <http://localhost:3000>.

Enter your GHIN username/password on the page (or leave blank to use `.env`),
type a GHIN number, and click **Get Handicap**.

## How it maps to the `ghin` package

| UI action            | `ghin` call                                             |
| -------------------- | ------------------------------------------------------- |
| Get Handicap         | `client.handicaps.getOne(ghin)` + `client.golfers.getOne(ghin)` |
| Load recent scores   | `client.golfers.getScores(ghin, { limit })`             |
| Search golfers       | `client.golfers.search({ first_name, last_name, ghin, state, country, status, sorting_criteria, order, page, per_page })` |

The API endpoints live in [`server.js`](server.js); the UI is a single file at
[`public/index.html`](public/index.html).

## API endpoints (for direct testing)

```bash
# Look up handicap by GHIN number
curl -s localhost:3000/api/lookup \
  -H 'Content-Type: application/json' \
  -d '{"username":"you@example.com","password":"secret","ghin":1234567}'

# Search golfers by name
curl -s localhost:3000/api/search \
  -H 'Content-Type: application/json' \
  -d '{"username":"you@example.com","password":"secret","filters":{"last_name":"Smith","state":"CA"}}'
```

If credentials are set in `.env`, you can omit `username`/`password` in the body.

## Notes

- Credentials are sent only to this local server, which calls the GHIN API on
  your behalf. Nothing is stored server-side; the browser optionally remembers
  them in `localStorage` for convenience (toggle off to disable).
- `.env` is git-ignored so your credentials never get committed.
- This is a testing tool for a third-party unofficial API wrapper — field
  availability depends on what GHIN returns for your account/permissions.
