import { createAdmin, STATUSES, validateLeadUpdate, exportCsv } from './lib/admin.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, timingSafeEqual } from 'node:crypto';
import { openQuoteStore, validateQuote } from './lib/quotes.mjs';
import { canonicalRedirect, findSeoPage, renderSeoHead, renderSitemap } from './lib/seo.mjs';
import { cleanCampaign } from './lib/campaign.mjs';
import { getCatalog, quoteUrl, renderCatalog } from './lib/catalog.mjs';
import { renderProductDetail } from './lib/product-view.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC = resolve(ROOT, 'public');
// A changed asset gets a new URL even when a browser or CDN retains an old copy.
const assetVersions = Object.fromEntries(await Promise.all(
  ['app.js', 'ads.js', 'styles.css', 'studio.css', 'catalog.js', 'catalog.css', 'downloads/solidsite-signs-catalog.pdf'].map(async name => [name,
    createHash('sha256').update(await readFile(resolve(PUBLIC, name))).digest('hex').slice(0, 16)])
));
const versionAssets = html => html.replace(/(src|href)="\/(app\.js|ads\.js|styles\.css|studio\.css|catalog\.js|catalog\.css|downloads\/solidsite-signs-catalog\.pdf)"/g,
  (_, attribute, name) => `${attribute}="/${name}?v=${assetVersions[name]}"`);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.pdf': 'application/pdf' };
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
// Google Ads' documented origins only; do not allow arbitrary scripts or inline code.
// https://developers.google.com/tag-platform/security/guides/csp#google_ads
const contentSecurityPolicy = (scriptHash, adsEnabled = false) => {
  const scripts = adsEnabled ? ' https://www.googletagmanager.com https://www.googleadservices.com https://www.google.com' : '';
  const images = adsEnabled ? `${scripts} https://googleads.g.doubleclick.net https://pagead2.googlesyndication.com` : '';
  const connections = adsEnabled ? `${images} https://ad.doubleclick.net` : '';
  return `default-src 'self'; script-src 'self'${scriptHash ? ` '${scriptHash}'` : ''}${scripts}; style-src 'self'; font-src 'self'; img-src 'self' data:${images}; connect-src 'self'${connections}; frame-src ${adsEnabled ? 'https://www.googletagmanager.com' : "'none'"}; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'`;
};

function hostnameFromHost(value) {
  // Only a hostname and optional port are accepted, never a URL or forwarded host.
  if (typeof value !== 'string' || !/^[a-z0-9.-]+(?::\d+)?$/i.test(value)) return '';
  try { return new URL(`http://${value}`).hostname.toLowerCase().replace(/\.$/, ''); }
  catch { return ''; }
}

function equalSecret(value, expected) {
  if (!value || !expected || expected.length < 32) return false;
  const a = Buffer.from(value), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function confirmation(reference) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Request received | SolidSite Signs</title><link rel="stylesheet" href="/styles.css"></head><body><main class="wrap legal-page"><p class="eyebrow">SolidSite Signs</p><h1>Request received.</h1><p>Your project details have been saved. Your reference is <strong>${escapeHtml(reference)}</strong>.</p><p>Send artwork or photos to <a href="mailto:info@gosolidsite.com?subject=${encodeURIComponent(`Signage project ${reference}`)}">info@gosolidsite.com</a>. For time-sensitive projects, call <a href="tel:+17139122151">(713) 912-2151</a>. A quote and schedule are confirmed after review.</p><a class="button" href="/">Back to SolidSite Signs</a></main></body></html>`;
}

function errorPage(message) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Check your request | SolidSite Signs</title><link rel="stylesheet" href="/styles.css"></head><body><main class="wrap legal-page"><h1>Let’s check those details.</h1><p>${escapeHtml(message)}</p><p>Use your browser’s Back button to return to your form, or call <a href="tel:+17139122151">(713) 912-2151</a>.</p><a class="button" href="/#quote">Return to the quote form</a></main></body></html>`;
}

async function parseBody(req) {
  if (Number(req.headers['content-length']) > 16384) throw Object.assign(new Error('Your request is too large. Email artwork separately.'), { status: 413 });
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16384) throw Object.assign(new Error('Your request is too large. Email artwork separately.'), { status: 413 });
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  const type = (req.headers['content-type'] || '').split(';')[0];
  try {
    if (type === 'application/json') return JSON.parse(text);
    if (type === 'application/x-www-form-urlencoded') return Object.fromEntries(new URLSearchParams(text));
  } catch { throw Object.assign(new Error('We couldn’t read the request. Please try again.'), { status: 400 }); }
  throw Object.assign(new Error('Please use the project request form.'), { status: 415 });
}

export function createApp({ dataDir = process.env.DATA_DIR || resolve(ROOT, 'data'), siteUrl = process.env.SITE_URL || '', redirectHosts = process.env.REDIRECT_HOSTS || '', adminToken = process.env.ADMIN_TOKEN || '', adminEmail = process.env.ADMIN_EMAIL || '', adminPasswordHash = process.env.ADMIN_PASSWORD_HASH || '', trustProxy = process.env.TRUST_PROXY === '1', googleAdsConversionSendTo = process.env.GOOGLE_ADS_CONVERSION_SEND_TO, rateLimit = 10, rateWindow = 15 * 60 * 1000 } = {}) {
  const siteOrigin = siteUrl ? new URL(siteUrl).origin : '';
  const siteHostname = siteUrl ? new URL(siteUrl).hostname.toLowerCase().replace(/\.$/, '') : '';
  // Public identifier verified from the dedicated Signs action on November 10, 2026.
  // An explicit empty override disables tracking; development and other sites stay off.
  const defaultAdsDestination = process.env.NODE_ENV === 'production' && siteOrigin.startsWith('https://') && ['solidsitesigns.com', 'www.solidsitesigns.com'].includes(siteHostname)
    ? 'AW-18032798518/dFbACNym9bUdELbW2pZD' : '';
  const configuredAdsDestination = googleAdsConversionSendTo ?? defaultAdsDestination;
  const adsSendTo = /^AW-\d+\/[A-Za-z0-9_-]+$/.test(configuredAdsDestination) ? configuredAdsDestination : '';
  const redirectHostnames = new Set(redirectHosts.split(',').map(value => hostnameFromHost(value.trim())).filter(Boolean));
  redirectHostnames.delete(siteHostname);
  const store = openQuoteStore(dataDir);
  const buckets = new Map();
  const admin = createAdmin({ email: adminEmail, hash: adminPasswordHash, secure: siteOrigin.startsWith('https://') });
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', contentSecurityPolicy());
    if (siteOrigin.startsWith('https://')) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    const json = (status, body) => {
      if (status >= 400) res.setHeader('X-Robots-Tag', 'noindex');
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : JSON.stringify(body));
    };
    const html = (status, body) => {
      if (status >= 400) res.setHeader('X-Robots-Tag', 'noindex');
      res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : versionAssets(body));
    };
    const wantsJson = req.headers.accept?.includes('application/json') || req.headers['content-type']?.startsWith('application/json');
    const fail = (status, message) => wantsJson ? json(status, { error: message }) : html(status, errorPage(message));
    try {
      const url = new URL(req.url, 'http://localhost');
      const operationalPath = url.pathname === '/healthz' || url.pathname === '/api' || url.pathname.startsWith('/api/');
      if (siteOrigin && !operationalPath && ['GET', 'HEAD'].includes(req.method) && redirectHostnames.has(hostnameFromHost(req.headers.host))) {
        // The configured SITE_URL always owns the destination. Preserve the raw
        // origin-form path/query, including encoded characters, without treating
        // a leading // as a different redirect host.
        const target = req.url.startsWith('/') ? req.url : `${url.pathname}${url.search}`;
        res.writeHead(308, { Location: `${siteOrigin}${target}` });
        return res.end();
      }
      if (url.pathname.startsWith('/api/') || url.pathname === '/healthz') res.setHeader('X-Robots-Tag', 'noindex');
      if (url.pathname === '/healthz' && ['GET', 'HEAD'].includes(req.method)) return json(200, { ok: true });
      if (['/admin', '/admin/', '/admin.html'].includes(url.pathname)) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        if (!['GET', 'HEAD'].includes(req.method)) return json(405, { error: 'Method not allowed.' });
        return html(200, await readFile(resolve(PUBLIC, 'admin.html'), 'utf8'));
      }
      if (url.pathname.startsWith('/api/admin/')) {
        const route = url.pathname;
        const read = ['GET', 'HEAD'].includes(req.method);
        if (!read && (req.headers.origin !== (siteOrigin || `http://${req.headers.host}`) || req.headers['x-signs-admin'] !== '1' || req.headers['sec-fetch-site'] === 'cross-site')) return json(403, { error: 'Please use the team dashboard.' });
        if (route === '/api/admin/login' && req.method === 'POST') {
          const result = await admin.login(await parseBody(req), req.socket.remoteAddress);
          if (result.cookie) res.setHeader('Set-Cookie', result.cookie);
          if (result.status === 429) res.setHeader('Retry-After', '900');
          return json(result.status, result.error ? { error: result.error } : { ok: true });
        }
        // Preserve the existing read-only integration token; edits require a browser session.
        const integration = route === '/api/admin/leads' && req.method === 'GET' && equalSecret(req.headers.authorization?.replace(/^Bearer /, ''), adminToken);
        if (!admin.authenticated(req) && !integration) return json(401, { error: 'Please sign in to continue.' });
        if (route === '/api/admin/logout' && req.method === 'POST') {
          res.setHeader('Set-Cookie', admin.logout(req)); return json(200, { ok: true });
        }
        if (route === '/api/admin/leads' && req.method === 'GET') return json(200, integration ? { leads: store.list(100) } : { leads: store.dashboard(), statuses: STATUSES });
        if (route === '/api/admin/export.csv' && req.method === 'GET') {
          res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="solidsite-signs-leads.csv"', 'Cache-Control': 'no-store' });
          return res.end(exportCsv(store.dashboard()));
        }
        const match = route.match(/^\/api\/admin\/leads\/(SS-[A-F0-9]{12})$/);
        if (match && req.method === 'PATCH') {
          const input = await parseBody(req);
          if (!validateLeadUpdate(input)) return json(400, { error: 'Check the status, follow-up date and notes (8,000 characters maximum).' });
          const result = store.update(match[1], input);
          if (result.missing) return json(404, { error: 'Lead not found.' });
          if (result.conflict) return json(409, { error: 'This lead was changed in another session. Refresh before editing again; copy your unsaved notes first.' });
          return json(200, result);
        }
        return json(405, { error: 'Method not allowed.' });
      }
      if (url.pathname === '/api/quotes') {
        if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return json(405, { error: 'Please submit the project form.' }); }
        const origin = req.headers.origin;
        const expectedOrigin = siteOrigin || `http://${req.headers.host}`;
        if ((origin && origin !== expectedOrigin) || req.headers['sec-fetch-site'] === 'cross-site') return fail(403, 'Please send your request from the SolidSite Signs website.');
        const now = Date.now();
        for (const [key, bucket] of buckets) if (now >= bucket.expires) buckets.delete(key);
        const ip = trustProxy ? (req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress) : req.socket.remoteAddress;
        const bucket = buckets.get(ip) || { count: 0, expires: now + rateWindow };
        if (bucket.count >= rateLimit || (!buckets.has(ip) && buckets.size >= 10000)) {
          res.setHeader('Retry-After', Math.ceil((bucket.expires - now) / 1000));
          return fail(429, 'Too many requests. Please wait a few minutes or contact us directly.');
        }
        bucket.count++;
        buckets.set(ip, bucket);
        const input = await parseBody(req);
        const checked = validateQuote(input);
        if (checked.error) return fail(400, checked.error);
        const key = req.headers['idempotency-key'] || null;
        if (key && !/^[a-zA-Z0-9-]{16,80}$/.test(key)) return fail(400, 'Please refresh the page and try again.');
        const saved = store.save(checked.value, key);
        if (saved.conflict) return fail(409, 'This request reference was already used. Refresh the page before submitting new details.');
        if (wantsJson) return json(saved.duplicate ? 200 : 201, { ok: true, reference: saved.reference });
        return html(201, confirmation(saved.reference));
      }
      if (!['GET', 'HEAD'].includes(req.method)) { res.setHeader('Allow', 'GET, HEAD'); return json(405, { error: 'Method not allowed.' }); }
      if (url.pathname === '/robots.txt') {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end(req.method === 'HEAD' ? undefined : `User-agent: *\nDisallow: /api/\nDisallow: /admin\n${siteOrigin ? `Sitemap: ${siteOrigin}/sitemap.xml\n` : ''}`);
      }
      if (url.pathname === '/sitemap.xml' && siteOrigin) {
        res.writeHead(200, { 'Content-Type': TYPES['.xml'] });
        return res.end(req.method === 'HEAD' ? undefined : renderSitemap(siteOrigin));
      }
      let pathname;
      try { pathname = decodeURIComponent(url.pathname); } catch { return fail(400, 'Invalid page address.'); }
      if (pathname.split('/').some(segment => segment.startsWith('.') || segment.includes('\\')) || pathname.includes('\0')) return fail(404, 'This page could not be found.');
      const redirect = canonicalRedirect(pathname);
      if (redirect) {
        // Redirect destinations come only from the registry, never query input.
        res.writeHead(308, { Location: `${redirect}${url.search}` });
        return res.end();
      }
      const page = findSeoPage(pathname);
      const path = resolve(PUBLIC, page ? page.file : `.${pathname}`);
      if (!path.startsWith(PUBLIC + sep) || !TYPES[extname(path)]) return fail(404, 'This page could not be found.');
      if (extname(path) === '.html' && !page) return fail(404, 'This page could not be found.');
      let content;
      try { content = await readFile(path); } catch { return fail(404, 'This page could not be found.'); }
      if (page) {
        const catalog = page.catalog ? getCatalog() : undefined;
        const seo = renderSeoHead(page, siteOrigin, catalog);
        let html = content.toString().replace('<!-- SEO_HEAD -->', seo.head).replace('</footer>', '<a class="team-login-link" href="/admin" rel="nofollow">Team login</a></footer>');
        if (adsSendTo) html = html.replace('<head>', `<head><meta name="signs-google-ads" content="${adsSendTo}"><script src="/ads.js" defer></script>`);
        // Render current attribution into the form for visitors submitting without JS.
        // A first-party session also carries the latest tagged visit through internal navigation.
        const campaign = cleanCampaign({ ...Object.fromEntries(url.searchParams), landing_path: pathname });
        const encoded = campaign ? escapeHtml(JSON.stringify(campaign)) : '';
        if (encoded) html = html.replace('</head>', () => `<meta name="signs-visit" content="${encoded}"></head>`);
        html = html.replace('<!-- QUOTE_CAMPAIGN -->', () => `<input type="hidden" name="campaign_context" value="${encoded}">`);
        if (catalog) html = html.replace('<!-- CATALOG_PRODUCTS -->', renderCatalog(catalog));
        if (page.item) html = html
          .replaceAll('__PRODUCT_QUOTE_URL__', () => escapeHtml(quoteUrl(page.item)))
          .replace('<!-- PRODUCT_DETAIL -->', () => renderProductDetail(page.item, page.category));
        content = Buffer.from(versionAssets(html));
        res.setHeader('Content-Security-Policy', contentSecurityPolicy(seo.scriptHash, Boolean(adsSendTo)));
      }
      if (extname(path) === '.pdf') res.setHeader('X-Robots-Tag', 'noindex');
      res.writeHead(200, { 'Content-Type': TYPES[extname(path)], 'Content-Length': content.length, 'Cache-Control': page && url.search ? 'private, no-store' : pathname.startsWith('/assets/') ? 'public, max-age=86400' : 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch (error) {
      if (res.headersSent) return res.end();
      if (error.status) return fail(error.status, error.message);
      // Never log the request body or contact details.
      console.error('Request handling failed:', error.code || error.name);
      return fail(500, 'Your request could not be saved. Please try again or contact us directly.');
    }
  });
  server.requestTimeout = 20000;
  server.headersTimeout = 10000;
  server.on('close', () => store.close());
  return { server, store };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.env.NODE_ENV === 'production' && (!process.env.DATA_DIR || !process.env.SITE_URL)) {
    console.error('Production requires DATA_DIR on persistent storage and SITE_URL set to the public HTTPS origin. See README.md.');
    process.exit(1);
  }
  if (process.env.NODE_ENV === 'production' && !process.env.SITE_URL.startsWith('https://')) {
    console.error('Production SITE_URL must use HTTPS.');
    process.exit(1);
  }
  const { server } = createApp();
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  server.listen(port, host, () => console.log(`SolidSite Signs: http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
}
