import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../server.mjs';
import { passwordHash, createAdmin, exportCsv } from '../lib/admin.mjs';
const email = 'team@example.com', password = 'test-password', hash = await passwordHash(password);
const sample = { name: 'QA customer', business: 'QA Signs', email: 'customer@example.com', service: 'Banners', location: 'Houston', details: 'Test only banner project.' };
async function fixture(t, options = {}) {
  const dataDir = await mkdtemp(join(tmpdir(), 'signs-admin-'));
  let app, url, cookie = '';
  async function start() { app = createApp({ dataDir, adminEmail: email, adminPasswordHash: hash, ...options }); app.server.listen(0, '127.0.0.1'); await once(app.server, 'listening'); url = `http://127.0.0.1:${app.server.address().port}`; }
  async function stop() { await new Promise(resolve => app.server.close(resolve)); }
  await start(); t.after(async () => { await stop(); await rm(dataDir, { recursive: true, force: true }); });
  async function request(path, method = 'GET', body, headers = {}) { return fetch(url + path, { method, headers: { cookie, origin: url, 'x-signs-admin': '1', 'content-type': 'application/json', ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) }); }
  async function login() { const response = await request('/api/admin/login', 'POST', { email, password }); cookie = response.headers.get('set-cookie')?.split(';')[0] || ''; return response; }
  return { request, login, start, stop, get cookie() { return cookie; } };
}
test('login, private lead updates, export, logout and restart persistence', async t => {
  const f = await fixture(t);
  const saved = await (await f.request('/api/quotes', 'POST', sample)).json();
  assert.equal((await f.request('/api/admin/leads')).status, 401);
  assert.equal((await f.request('/api/admin/export.csv')).status, 401);
  assert.equal((await f.request('/api/admin/leads/' + saved.reference, 'PATCH', {})).status, 401);
  assert.equal((await f.request('/api/admin/login', 'POST', { email, password: 'wrong' })).status, 401);
  const login = await f.login(); assert.equal(login.status, 200); assert.match(login.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  const list = await (await f.request('/api/admin/leads')).json(); assert.equal(list.leads.length, 1); assert.equal(list.leads[0].revision, 0);
  const edit = { status: 'quoted', notes: 'Quoted; call next week.', follow_up: '2026-12-01', revision: 0 };
  assert.equal((await f.request('/api/admin/leads/' + saved.reference, 'PATCH', edit, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await f.request('/api/admin/leads/' + saved.reference, 'PATCH', edit, { 'x-signs-admin': '' })).status, 403);
  for (const invalid of [{status:'invalid'}, {notes: 'x'.repeat(8001)}, {follow_up:'2026-02-30'}, {revision:-1}]) assert.equal((await f.request('/api/admin/leads/' + saved.reference, 'PATCH', {...edit, ...invalid})).status, 400);
  assert.equal((await f.request('/api/admin/leads/' + saved.reference, 'PATCH', edit)).status, 200);
  assert.equal((await f.request('/api/admin/leads/' + saved.reference, 'PATCH', edit)).status, 409);
  const csv = await f.request('/api/admin/export.csv'); assert.match(csv.headers.get('cache-control'), /no-store/); assert.match(await csv.text(), /Quoted; call next week/);
  const oldCookie = f.cookie;
  assert.equal((await f.request('/api/admin/logout', 'POST', {})).status, 200);
  assert.equal((await f.request('/api/admin/leads', 'GET', null, { cookie: oldCookie })).status, 401);
  await f.stop(); await f.start(); await f.login();
  const after = (await (await f.request('/api/admin/leads')).json()).leads[0]; assert.equal(after.notes, edit.notes); assert.equal(after.status, edit.status); assert.equal(after.follow_up, edit.follow_up); assert.equal(after.revision, 1);
});
test('login disabled without configuration and brute force limited', async t => {
  const off = await fixture(t, { adminPasswordHash: '' }); assert.equal((await off.login()).status, 503);
  const f = await fixture(t);
  assert.equal((await f.request('/api/admin/login', 'POST', {email,password}, {origin:'https://evil.example'})).status, 403);
  for (let i=0;i<8;i++) assert.equal((await f.request('/api/admin/login', 'POST', {email,password:'wrong'})).status,401);
  assert.equal((await f.login()).status,429);
});
test('secure expiring sessions and spreadsheet-safe export', async () => {
  let now=1000; const auth=createAdmin({ email,hash,secure:true,now:()=>now });
  const result=await auth.login({email,password},'test'); assert.match(result.cookie,/^__Host-signs_session=/); assert.match(result.cookie,/; Secure/);
  const req={headers:{cookie:result.cookie.split(';')[0]}}; assert.equal(auth.authenticated(req),true); now+=43200001; assert.equal(auth.authenticated(req),false);
  assert.match(exportCsv([{name:'=HYPERLINK("bad")',notes:'\t=1+1'}]), /"'=HYPERLINK/);
});
test('existing database migrates without losing a quote or its idempotency key', async t => {
  const dir=await mkdtemp(join(tmpdir(),'signs-migration-')); t.after(()=>rm(dir,{recursive:true,force:true}));
  const db=new DatabaseSync(join(dir,'quotes.sqlite')); db.exec("CREATE TABLE quotes(reference TEXT PRIMARY KEY, request_key TEXT UNIQUE, payload_hash TEXT NOT NULL, created_at TEXT NOT NULL, company TEXT NOT NULL, source TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', payload TEXT NOT NULL)");
  db.prepare('INSERT INTO quotes VALUES (?,?,?,?,?,?,?,?)').run('SS-AAAAAAAAAAAA','old-key','old-hash','2026-11-01','SolidSite','solidsite-signs-website','new',JSON.stringify(sample)); db.close();
  const { openQuoteStore }=await import('../lib/quotes.mjs'); const store=openQuoteStore(dir); assert.equal(store.dashboard()[0].email,sample.email); assert.equal(store.dashboard()[0].notes,''); assert.equal(store.dashboard()[0].revision,0); store.close(); const backup=new DatabaseSync(join(dir,'quotes-before-admin-v1.sqlite'),{readOnly:true}); assert.equal(backup.prepare('SELECT count(*) AS n FROM quotes').get().n,1); assert.equal(backup.prepare('PRAGMA table_info(quotes)').all().some(c=>c.name==='revision'),false); backup.close();
});
test('admin shell has no tracking, no credentials and public pages retain team access', async t => {
  const f=await fixture(t); const response=await f.request('/admin'); const html=await response.text();
  assert.match(response.headers.get('x-robots-tag'),/noindex/); assert.match(response.headers.get('cache-control'),/no-store/);
  assert.doesNotMatch(html,/ads.js|googletagmanager|team@example.com|test-password/);
  assert.match(await (await f.request('/')).text(),/href="\/admin"/);
  assert.match(await (await f.request('/robots.txt')).text(),/Disallow: \/admin/);
});
