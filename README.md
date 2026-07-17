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

## Known issues with `ghin` v0.7.0 (important)

While testing, the package turned out to be **broken for a normal (non-admin)
golfer login**:

1. **`handicaps.getOne(ghin)` → HTTP 404 "AccessDenied".** It calls GHIN's
   `/search_golfer.json`, which requires a **club/association-admin** account.
   A regular golfer login is not authorized, so it always 404s. *(This is the
   404 you were seeing.)*
2. **`golfers.getOne()` / `golfers.search()` → Zod validation crash** when a
   golfer's `low_hi` comes back as `"-"` (common for newer golfers). The
   package's schema only accepts a number or `"NH"`.

So for accounts like this, the package can't return the handicap on its own.

### How this app works around it

The reliable data path is a tiny client in [`lib/ghinDirect.js`](lib/ghinDirect.js)
that hits the **same** GHIN endpoints and auth flow as the package, but parses
responses leniently. The correct Handicap Index comes from GHIN's
`/golfers.json` (`hi_display` / `handicap_index`).

The app **still runs the package methods** on every lookup/search and shows a
**"Package self-test"** panel (✓/✗ per method) so you can see exactly which
`ghin` calls work for your account.

| UI action          | Reliable path (`lib/ghinDirect.js`) | Package method also tested |
| ------------------ | ----------------------------------- | -------------------------- |
| Get Handicap       | `GET /golfers.json?golfer_id=…`     | `handicaps.getOne`, `golfers.getOne` |
| Load recent scores | `GET /scores.json?golfer_id=…`      | —                          |
| Search golfers     | `GET /golfers.json?last_name=…&state=…` | `golfers.search`       |

> **GHIN search note:** searching by name requires a **state or country** too
> (e.g. `Smith` + `CO`). Searching by exact GHIN # alone works.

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
