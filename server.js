/* Forehead Capital — Static + Daily Deal + Google OAuth 2.0 Server */
const http = require('http');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

// Load .env if present (zero dependencies)
function loadEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}
loadEnv();

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
// Vercel only allows temporary writes outside the deployment bundle.
const DATA_DIR = process.env.VERCEL === '1'
  ? path.join(require('node:os').tmpdir(), 'forehead-capital')
  : path.join(__dirname, 'data');
const LB_FILE = path.join(DATA_DIR, 'leaderboard.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SECRET_FILE = path.join(DATA_DIR, 'auth-secret.txt');

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const GOOGLE_CONFIGURED = Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function getSessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  ensureDir();
  if (fs.existsSync(SECRET_FILE)) {
    return fs.readFileSync(SECRET_FILE, 'utf8').trim();
  }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, secret);
  return secret;
}
const SESSION_SECRET = getSessionSecret();

// Load decks.js into a sandboxed object so server & client share one source of truth
function loadDecks() {
  const code = fs.readFileSync(path.join(PUBLIC_DIR, 'decks.js'), 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox);
  return sandbox.window.DECKS || [];
}
const DECKS = loadDecks();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

/* ==================== COOKIES & SESSION SIGNING ==================== */
function parseCookies(req) {
  const header = req.headers.cookie || '';
  const map = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx <= 0) return;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      map[k] = decodeURIComponent(v);
    } catch {
      map[k] = v;
    }
  });
  return map;
}

function signValue(payloadObj) {
  const data = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyValue(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function makeCookie(name, value, maxAgeSec) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (typeof maxAgeSec === 'number') parts.push(`Max-Age=${maxAgeSec}`);
  if (process.env.NODE_ENV === 'production') parts.push('Secure');
  return parts.join('; ');
}

/* ==================== USER STORE ==================== */
function readUsers() {
  ensureDir();
  if (!fs.existsSync(USERS_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function writeUsers(users) {
  ensureDir();
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

function upsertUser({ id, email, name, picture = '', provider = 'local' }) {
  const users = readUsers();
  const now = new Date().toISOString();
  const existing = users[id] || {};
  const user = {
    id,
    email: String(email || '').trim().toLowerCase(),
    name: String(name || 'Founder').trim().slice(0, 32),
    picture: picture || existing.picture || '',
    provider,
    createdAt: existing.createdAt || now,
    lastLoginAt: now
  };
  users[id] = user;
  writeUsers(users);
  return user;
}

function getSessionUser(req) {
  const cookies = parseCookies(req);
  const payload = verifyValue(cookies.fc_session);
  if (!payload || !payload.uid) return null;
  // Vercel can route the next request to an instance with an empty /tmp.
  if (payload.profile?.id === payload.uid && payload.profile.provider === 'google') {
    return payload.profile;
  }
  const users = readUsers();
  return users[payload.uid] || null;
}

function getRedirectUri(req) {
  const redirect = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (redirect && (process.env.VERCEL !== '1' || redirect.startsWith('https://'))) return redirect;
  if (process.env.VERCEL === '1') return `https://${req.headers.host}/api/auth/google/callback`;
  const proto = req.headers['x-forwarded-proto'] || 'http';
  const host = req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}/api/auth/google/callback`;
}

/* ==================== DAILY & LEADERBOARD DATA ==================== */
function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getDealNumber(dateStr) {
  const epoch = Date.UTC(2026, 11, 4);
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  const diffDays = Math.floor((target - epoch) / 86400000);
  return Math.max(1, diffDays + 1);
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getDailyCards(dateStr) {
  const dealNum = getDealNumber(dateStr);
  const cards = DECKS.map((deck, idx) => {
    const seed = hashString(`${dateStr}:${deck.id}:${idx}`);
    const card = deck.cards[seed % deck.cards.length];
    return {
      index: idx,
      deckId: deck.id,
      deckName: deck.name,
      deckColor: deck.c,
      deckInk: deck.k,
      answer: card[0],
      hint1: card[1],
      hardClue: card[2] || card[1]
    };
  });
  return { dealNum, date: dateStr, cards };
}

function revealFirstAndMask(answer) {
  let firstShown = false;
  return answer
    .split('')
    .map((ch) => {
      if (ch === ' ') return '  ';
      if (/[a-zA-Z0-9]/.test(ch)) {
        if (!firstShown) {
          firstShown = true;
          return ch.toUpperCase();
        }
        return '_';
      }
      return ch;
    })
    .join(' ');
}

function normalizeGuess(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function ensureDataStore() {
  ensureDir();
  if (!fs.existsSync(LB_FILE)) {
    const seed = {
      scores: {},
      streaks: {
        'Rohan M.': 14,
        'Priya K.': 11,
        'Alex T.': 9,
        'Siddharth R.': 7,
        'Maya L.': 6,
        'Vikram S.': 4
      }
    };
    fs.writeFileSync(LB_FILE, JSON.stringify(seed, null, 2));
  }
}

function readStore() {
  ensureDataStore();
  try {
    return JSON.parse(fs.readFileSync(LB_FILE, 'utf8'));
  } catch {
    return { scores: {}, streaks: {} };
  }
}

function writeStore(data) {
  ensureDataStore();
  fs.writeFileSync(LB_FILE, JSON.stringify(data, null, 2));
}

function getSeededToday(dateStr) {
  const base = [
    { name: 'Rohan M.', points: 92, elapsedSec: 118 },
    { name: 'Priya K.', points: 86, elapsedSec: 145 },
    { name: 'Alex T.', points: 80, elapsedSec: 132 },
    { name: 'Siddharth R.', points: 73, elapsedSec: 184 },
    { name: 'Maya L.', points: 68, elapsedSec: 162 },
    { name: 'Vikram S.', points: 55, elapsedSec: 205 }
  ];
  const h = hashString(dateStr);
  return base.map((entry, idx) => ({
    name: entry.name,
    points: Math.min(100, Math.max(30, entry.points + ((h >> (idx * 3)) % 7) - 3)),
    elapsedSec: entry.elapsedSec + ((h >> (idx * 2)) % 19)
  }));
}

function sendJson(res, status, obj, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(JSON.stringify(obj));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 65536) reject(new Error('Body too large'));
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

/* ==================== HTTP SERVER ==================== */
const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  // 1. Auth: Get current session + Google OAuth availability
  if (pathname === '/api/auth' && req.method === 'GET') {
    const user = getSessionUser(req);
    return sendJson(res, 200, {
      googleConfigured: GOOGLE_CONFIGURED,
      user: user
        ? { id: user.id, name: user.name, email: user.email, picture: user.picture, provider: user.provider }
        : null
    });
  }

  // 2. Auth: Start Google OAuth 2.0 flow
  if (pathname === '/api/auth/google' && req.method === 'GET') {
    if (!GOOGLE_CONFIGURED) {
      res.writeHead(302, { Location: '/?auth_error=google_not_configured' });
      return res.end();
    }
    const state = crypto.randomBytes(16).toString('hex');
    const signedState = signValue({ state, exp: Date.now() + 10 * 60 * 1000 });
    const redirectUri = getRedirectUri(req);
    const params = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'online',
      prompt: 'select_account',
      state
    });

    res.writeHead(302, {
      'Set-Cookie': makeCookie('fc_oauth_state', signedState, 600),
      Location: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
    });
    return res.end();
  }

  // 3. Auth: Google OAuth 2.0 callback
  if (pathname === '/api/auth/google/callback' && req.method === 'GET') {
    const errParam = urlObj.searchParams.get('error');
    if (errParam || !GOOGLE_CONFIGURED) {
      res.writeHead(302, { Location: `/?auth_error=${encodeURIComponent(errParam || 'google_not_configured')}` });
      return res.end();
    }

    const code = urlObj.searchParams.get('code');
    const state = urlObj.searchParams.get('state');
    const cookies = parseCookies(req);
    const savedState = verifyValue(cookies.fc_oauth_state);

    if (!code || !savedState || savedState.state !== state) {
      res.writeHead(302, { Location: '/?auth_error=invalid_oauth_state' });
      return res.end();
    }

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: GOOGLE_CLIENT_ID,
          client_secret: GOOGLE_CLIENT_SECRET,
          redirect_uri: getRedirectUri(req),
          grant_type: 'authorization_code'
        })
      });

      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.access_token) {
        res.writeHead(302, { Location: '/?auth_error=token_exchange_failed' });
        return res.end();
      }

      const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` }
      });
      const profile = await profileRes.json();
      if (!profileRes.ok || !profile.sub) {
        res.writeHead(302, { Location: '/?auth_error=profile_fetch_failed' });
        return res.end();
      }

      const user = upsertUser({
        id: `google:${profile.sub}`,
        email: profile.email || '',
        name: profile.name || profile.given_name || 'Founder',
        picture: profile.picture || '',
        provider: 'google'
      });

      const { id, email, name, picture, provider } = user;
      const sessionToken = signValue({ uid: id, profile: { id, email, name, picture, provider }, exp: Date.now() + 30 * 24 * 60 * 60 * 1000 });
      res.writeHead(302, {
        'Set-Cookie': [
          makeCookie('fc_session', sessionToken, 30 * 24 * 60 * 60),
          makeCookie('fc_oauth_state', '', 0)
        ],
        Location: '/?auth=google'
      });
      return res.end();
    } catch {
      res.writeHead(302, { Location: '/?auth_error=oauth_exception' });
      return res.end();
    }
  }

  // 4. Auth: Email + Display Name Founder Signup / Sign-in
  if (pathname === '/api/auth/signup' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const name = String(body.name || '').trim().slice(0, 32);
      const email = String(body.email || '').trim().toLowerCase();
      if (name.length < 2) return sendJson(res, 400, { error: 'Please enter a display name (at least 2 characters).' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return sendJson(res, 400, { error: 'Please enter a valid email address.' });
      }

      const uid = `email:${crypto.createHash('sha256').update(email).digest('hex').slice(0, 16)}`;
      const user = upsertUser({ id: uid, email, name, provider: 'email' });
      const sessionToken = signValue({ uid: user.id, exp: Date.now() + 30 * 24 * 60 * 60 * 1000 });

      return sendJson(
        res,
        200,
        { user: { id: user.id, name: user.name, email: user.email, picture: user.picture, provider: user.provider } },
        { 'Set-Cookie': makeCookie('fc_session', sessionToken, 30 * 24 * 60 * 60) }
      );
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  // 5. Auth: Logout
  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    return sendJson(
      res,
      200,
      { ok: true },
      { 'Set-Cookie': makeCookie('fc_session', '', 0) }
    );
  }

  // 6. Daily Deal API
  if (pathname === '/api/daily') {
    const dateStr = urlObj.searchParams.get('date') || todayStr();

    if (req.method === 'GET') {
      const daily = getDailyCards(dateStr);
      return sendJson(res, 200, {
        dealNum: daily.dealNum,
        date: daily.date,
        cards: daily.cards.map((c) => ({
          index: c.index,
          deckId: c.deckId,
          deckName: c.deckName,
          deckColor: c.deckColor,
          deckInk: c.deckInk,
          hardClue: c.hardClue
        }))
      });
    }

    if (req.method === 'POST') {
      try {
        const body = await parseBody(req);
        const targetDate = body.date || dateStr;
        const daily = getDailyCards(targetDate);
        const card = daily.cards[Number(body.index)];
        if (!card) return sendJson(res, 400, { error: 'Invalid card index' });

        const hintsUsed = Number(body.hintsUsed) || 0;

        if (body.action === 'hint') {
          if (hintsUsed === 0) {
            return sendJson(res, 200, { hintsUsed: 1, worth: 8, hint1: card.hint1 });
          }
          return sendJson(res, 200, {
            hintsUsed: 2,
            worth: 5,
            hint1: card.hint1,
            hint2: revealFirstAndMask(card.answer)
          });
        }

        if (body.action === 'skip') {
          return sendJson(res, 200, { done: true, skipped: true, points: 0, answer: card.answer });
        }

        if (body.action === 'guess') {
          const isMatch = normalizeGuess(body.guess) === normalizeGuess(card.answer);
          if (isMatch) {
            const pts = hintsUsed === 0 ? 10 : hintsUsed === 1 ? 8 : 5;
            return sendJson(res, 200, { done: true, correct: true, points: pts, answer: card.answer });
          }
          if (hintsUsed === 0) {
            return sendJson(res, 200, { done: false, correct: false, hintsUsed: 1, worth: 8, hint1: card.hint1 });
          }
          if (hintsUsed === 1) {
            return sendJson(res, 200, {
              done: false,
              correct: false,
              hintsUsed: 2,
              worth: 5,
              hint1: card.hint1,
              hint2: revealFirstAndMask(card.answer)
            });
          }
          return sendJson(res, 200, { done: true, correct: false, points: 0, answer: card.answer });
        }

        return sendJson(res, 400, { error: 'Unknown action' });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }
  }

  // 7. Leaderboard API
  if (pathname === '/api/leaderboard') {
    const dateStr = urlObj.searchParams.get('date') || todayStr();
    const board = urlObj.searchParams.get('board') || 'today';
    const store = readStore();

    if (req.method === 'GET') {
      if (board === 'streak') {
        const list = Object.entries(store.streaks)
          .map(([name, streak]) => ({ name, streak }))
          .sort((a, b) => b.streak - a.streak || a.name.localeCompare(b.name))
          .slice(0, 20);
        return sendJson(res, 200, { board: 'streak', dealNum: getDealNumber(dateStr), entries: list });
      }

      const seeded = getSeededToday(dateStr);
      const userRows = store.scores[dateStr] || [];
      const merged = new Map();
      for (const row of seeded) merged.set(row.name.toLowerCase(), row);
      for (const row of userRows) merged.set(row.name.toLowerCase(), row);

      const entries = Array.from(merged.values())
        .sort((a, b) => b.points - a.points || a.elapsedSec - b.elapsedSec)
        .slice(0, 20);

      return sendJson(res, 200, { board: 'today', dealNum: getDealNumber(dateStr), entries });
    }

    if (req.method === 'POST') {
      try {
        const body = await parseBody(req);
        const sessionUser = getSessionUser(req);
        const name = (sessionUser ? sessionUser.name : String(body.name || '')).trim().slice(0, 32);
        if (!name) return sendJson(res, 400, { error: 'Name required' });
        const targetDate = body.date || dateStr;
        const points = Math.max(0, Math.min(100, Number(body.points) || 0));
        const elapsedSec = Math.max(1, Number(body.elapsedSec) || 60);

        if (!store.scores[targetDate]) store.scores[targetDate] = [];
        const existingIdx = store.scores[targetDate].findIndex(
          (r) => r.name.toLowerCase() === name.toLowerCase()
        );
        const entry = {
          name,
          points,
          elapsedSec,
          provider: sessionUser ? sessionUser.provider : 'guest'
        };
        if (existingIdx >= 0) store.scores[targetDate][existingIdx] = entry;
        else store.scores[targetDate].push(entry);

        store.streaks[name] = Math.max(1, Number(body.streak) || (store.streaks[name] || 0) + 1);
        writeStore(store);

        return sendJson(res, 200, { ok: true, entry });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }
  }

  // 8. Static files from public/
  let relPath = pathname === '/' ? '/index.html' : pathname;
  relPath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, relPath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log(`Forehead Capital running at http://localhost:${PORT} (Google OAuth: ${GOOGLE_CONFIGURED ? 'ON' : 'not configured'})`);
});
