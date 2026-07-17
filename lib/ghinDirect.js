// A tiny, lenient GHIN client used as the reliable data path.
//
// Why this exists: the `ghin` package (v0.7.0) is great, but for a normal
// (non-privileged) golfer account it fails two ways:
//   1. handicaps.getOne() -> GET /search_golfer.json -> 404 "AccessDenied"
//      (that endpoint needs a club/association-admin account).
//   2. golfers.getOne()/search() -> Zod crash when a field like `low_hi`
//      comes back as "-" (the schema only allows a number or "NH").
//
// This module hits the SAME GHIN endpoints and auth flow as the package, but
// parses responses leniently (pass-through), so the app still works. See
// server.js for how the package is still exercised and reported on.

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Safari/537.36';
const BASE = 'https://api2.ghin.com/api/v1';
const SESSION_URL =
  'https://firebaseinstallations.googleapis.com/v1/projects/ghin-mobile-app/installations';
const GOOGLE_API_KEY = 'AIzaSyBxgTOAWxiud0HuaE5tN-5NTlzFnrtyz-I';
const CLIENT_SOURCE = 'GHINcom';
const SESSION_DEFAULTS = {
  appId: '1:884417644529:web:47fb315bc6c70242f72650',
  authVersion: 'FIS_v2',
  fid: 'fg6JfS0U01YmrelthLX9Iz',
  sdkVersion: 'w:0.5.7',
};

// Cache the golfer_user_token per credential set. GHIN tokens are valid for a
// while; we simply re-login if a request comes back 401/403.
const tokenCache = new Map();
const keyFor = (u, p) => `${u} ${p}`;

async function getSessionToken() {
  const res = await fetch(SESSION_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': UA, 'x-goog-api-key': GOOGLE_API_KEY },
    body: JSON.stringify(SESSION_DEFAULTS),
  });
  if (!res.ok) throw new Error(`Firebase session failed: ${res.status} ${res.statusText}`);
  const json = await res.json();
  const token = json?.authToken?.token;
  if (!token) throw new Error('Firebase session response missing authToken.token');
  return token;
}

async function login(username, password) {
  const sessionToken = await getSessionToken();
  const res = await fetch(`${BASE}/golfer_login.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
    body: JSON.stringify({ token: sessionToken, user: { email_or_ghin: username, password } }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`GHIN login failed: ${res.status} ${res.statusText}`);
    err.status = res.status;
    throw err;
  }
  const token = json?.golfer_user?.golfer_user_token;
  if (!token) {
    const err = new Error('Login succeeded but no golfer token returned (check credentials).');
    err.status = 401;
    throw err;
  }
  tokenCache.set(keyFor(username, password), token);
  return token;
}

async function getToken(username, password) {
  return tokenCache.get(keyFor(username, password)) || (await login(username, password));
}

// GET a GHIN endpoint with auth, re-logging in once on 401/403.
async function apiGet(username, password, path, params = {}) {
  const doFetch = async (token) => {
    const url = new URL(`${BASE}${path}`);
    url.searchParams.set('source', CLIENT_SOURCE);
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
    return fetch(url, {
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA, source: CLIENT_SOURCE, Authorization: `Bearer ${token}` },
    });
  };

  let token = await getToken(username, password);
  let res = await doFetch(token);
  if (res.status === 401 || res.status === 403) {
    token = await login(username, password); // token likely expired; retry once
    res = await doFetch(token);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`GHIN ${path} failed: ${res.status} ${res.statusText}`);
    err.status = res.status;
    err.body = json;
    throw err;
  }
  return json;
}

// Look up a single golfer by GHIN number via /golfers.json.
export async function getGolfer(username, password, ghin) {
  const data = await apiGet(username, password, '/golfers.json', {
    from_ghin: 'true',
    per_page: 25,
    sorting_criteria: 'full_name',
    order: 'asc',
    page: 1,
    golfer_id: ghin,
  });
  const golfers = Array.isArray(data.golfers) ? data.golfers : [];
  return golfers.find((g) => String(g.ghin) === String(ghin)) || golfers[0] || null;
}

// Search golfers by name / location / status via /golfers.json.
export async function searchGolfers(username, password, filters = {}) {
  const params = {
    from_ghin: 'true',
    per_page: filters.per_page || 25,
    page: filters.page || 1,
    sorting_criteria: filters.sorting_criteria || 'full_name',
    order: filters.order || 'asc',
    first_name: filters.first_name,
    last_name: filters.last_name,
    state: filters.state,
    country: filters.country,
    status: filters.status,
  };
  if (filters.ghin) params.golfer_id = filters.ghin;
  const data = await apiGet(username, password, '/golfers.json', params);
  return Array.isArray(data.golfers) ? data.golfers : [];
}

// Fetch a golfer's scores via /scores.json.
export async function getScores(username, password, ghin, limit = 10) {
  return apiGet(username, password, '/scores.json', { golfer_id: ghin, per_page: limit });
}

// Derive a normalized handicap summary from a golfer record.
export function summarizeHandicap(golfer) {
  if (!golfer) return null;
  return {
    handicap_index: golfer.hi_display ?? golfer.handicap_index ?? null,
    hi_value: golfer.hi_value ?? null,
    low_hi_display: golfer.low_hi_display ?? null,
    revision_date: golfer.rev_date ?? null,
  };
}
