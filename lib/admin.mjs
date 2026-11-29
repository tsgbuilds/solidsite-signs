import { randomBytes, createHash, timingSafeEqual, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(scrypt);
export const STATUSES = ['new', 'contacted', 'quoted', 'booked', 'completed', 'lost', 'spam', 'test'];
export async function passwordHash(password) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${(await derive(password, salt, 64)).toString('hex')}`;
}
export function createAdmin({ email, hash, secure, now = Date.now }) {
  const sessions = new Map(), attempts = new Map();
  const cookieName = secure ? '__Host-signs_session' : 'signs_session';
  const digest = value => createHash('sha256').update(value).digest('hex');
  const cookie = (value, age) => `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;
  const token = req => (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1) || '';
  const clean = () => {
    for (const [key, value] of sessions) if (value.expires <= now()) sessions.delete(key);
    for (const [key, value] of attempts) if (value.expires <= now()) attempts.delete(key);
  };
  return {
    async login(input, ip) {
      clean();
      if (!email || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(hash)) return { status: 503, error: 'Team login is not configured yet.' };
      const bucket = attempts.get(ip) || { count: 0, expires: now() + 15 * 60_000 };
      if (bucket.count >= 8 || (!attempts.has(ip) && attempts.size >= 10000)) return { status: 429, error: 'Too many sign-in attempts. Try again in 15 minutes.' };
      bucket.count++; attempts.set(ip, bucket);
      const [salt, key] = hash.split(':');
      const password = typeof input?.password === 'string' && input.password.length <= 256 ? input.password : '';
      const candidate = await derive(password, salt, 64);
      if (!timingSafeEqual(candidate, Buffer.from(key, 'hex')) || typeof input?.email !== 'string' || input.email.toLowerCase().trim() !== email.toLowerCase()) return { status: 401, error: 'Email or password is incorrect.' };
      if (sessions.size >= 1000) sessions.delete(sessions.keys().next().value);
      const value = randomBytes(32).toString('hex');
      sessions.set(digest(value), { expires: now() + 12 * 60 * 60_000 });
      return { status: 200, cookie: cookie(value, 43200) };
    },
    authenticated(req) { clean(); return sessions.has(digest(token(req))); },
    logout(req) { sessions.delete(digest(token(req))); return cookie('', 0); }
  };
}
export function validateLeadUpdate(input) {
  if (!input || !STATUSES.includes(input.status) || typeof input.notes !== 'string' || input.notes.length > 8000 || typeof input.follow_up !== 'string' || !Number.isSafeInteger(input.revision) || input.revision < 0) return false;
  return input.follow_up === '' || (/^\d{4}-\d{2}-\d{2}$/.test(input.follow_up) && Number.isFinite(Date.parse(input.follow_up)) && new Date(input.follow_up).toISOString().slice(0, 10) === input.follow_up);
}
export function exportCsv(leads) {
  const columns = ['reference', 'created_at', 'status', 'name', 'business', 'email', 'phone', 'service', 'location', 'fulfillment', 'timing', 'details', 'follow_up', 'notes', 'source'];
  const cell = value => {
    let text = String(value ?? '');
    if (/^[\s\u0000-\u001f]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  return [columns.join(','), ...leads.map(lead => columns.map(key => cell(lead[key])).join(','))].join('\r\n');
}
