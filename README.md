# SolidSite Signs

Website for SolidSite's banners, graphics and sign-installation work in Greater Houston. Built with semantic HTML, self-hosted brand fonts, responsive CSS, vanilla JavaScript and a dependency-free Node 24 server. Quote requests persist in SQLite, including a company/source tag and a reference number. No fabricated testimonials, Lexus logos or client project photos.

## Run

Requires Node 24 or newer. No package installation or build step is needed.

```sh
npm run dev
# http://127.0.0.1:3000
npm run check
npm test
```

The server serves only `public/`. Lead data, documentation, source and environment files are never public assets. `.env` files are not loaded automatically: set environment variables in the host or use Node's `--env-file` flag explicitly.

Rendered pages use content-hash query versions for the JavaScript and CSS files. This prevents returning visitors from receiving an outdated quote-form script or layout after deployment, even when the CDN extends browser caching. Asset hashes are computed at startup; restart after changing frontend files.

## Contacts and content

Public contact details: **(713) 912-2151**, **info@gosolidsite.com**. The general SolidSite email replaces the named address under the November 2026 website-privacy instruction. Signage inquiries remain SolidSite records; they must not be sent from another company's account. The site does not send emails automatically. Artwork links open the visitor's email app; mailbox delivery was not tested in this website change. Actual authorized sending identities are unchanged.

Use SolidSite Signs for public attribution and contact copy. The owner's personal name must not appear in page copy, metadata, public scripts, the catalog or PDF output. Check the rendered pages and generated PDF when updating either source.

The storefront photograph is an AI-generated concept, labeled on the page. Service specimens are original HTML/CSS concepts. Replace them with Erik's own authorized project photos when available. The local dealership history is described without naming the dealer or claiming its endorsement. Private sales/profit figures are not included in the public website.

## Production hosting

`Dockerfile` supports a conventional container host. On Railway, connect the repository's `main` branch, use the detected Dockerfile, attach a Railway volume at `/data` (5 GB maximum), and set the service healthcheck to `/healthz` in the dashboard. New Railway services cannot use the legacy `railway.json` configuration. Do not add a Docker `VOLUME` instruction: Railway rejects it. The container entrypoint initializes the mounted directory's permissions and then runs Node as the unprivileged `node` user.

Set these service variables:

- `NODE_ENV=production`
- `DATA_DIR=/data`
- `SITE_URL=https://your-confirmed-domain.example` (actual deployed HTTPS origin; no path)
- `REDIRECT_HOSTS=old-host.example,www.your-confirmed-domain.example` optionally enables permanent canonical-host redirects. Use a comma-separated list of known alias hostnames, without schemes or paths, only after the `SITE_URL` domain and HTTPS work. Leave unset to retain current behavior. Matching is case-insensitive and ignores the request port; the canonical hostname is excluded to prevent loops. Only GET/HEAD requests redirect, with their path and query preserved. `/healthz` and `/api` routes never redirect, and quote-origin validation remains unchanged. Unlisted hosts and forwarded-host headers cannot choose a redirect destination.
- `PORT=3000` with the public domain's target port also set to `3000`; `HOST=0.0.0.0`
- `ADMIN_TOKEN` to a random secret at least 32 characters long if the private intake API is needed.
- `TRUST_PROXY=1` only if the hosting proxy replaces `X-Forwarded-For` with trusted client information. Default is off.

Startup refuses production without `DATA_DIR` and an HTTPS `SITE_URL`. Merely naming `/data` does not make it persistent: verify the volume mount and backups in the hosting dashboard. The sitemap and canonical URLs use `SITE_URL`. No DNS, hosting account, public domain or automation is provisioned by the repository itself.

Before public launch, confirm the persistent volume, actual domain, intake reviewer and notification workflow. A successful form submission means a database record was saved; it does **not** mean an email was delivered. Configure the existing SolidSite intake workflow to read this source before accepting real public inquiries. Do not add an independent outreach campaign or borrow another company's mailbox.

## Review incoming requests

On the host, with the same `DATA_DIR`:

```sh
npm run leads
```

This writes private customer data to your own terminal; do not put exports into Git or public logs. For an authorized intake integration, `GET /api/admin/leads` requires `Authorization: Bearer <ADMIN_TOKEN>` and returns the latest 100 records. There is no public list of leads. The API is disabled when no sufficiently long token is configured. Keep the token server-side or in the authorized monitor's secret store, never in frontend code. Records are tagged `company=SolidSite`, `source=solidsite-signs-website`, `status=new`.

Browser submissions use an idempotency key, so retrying an uncertain request with unchanged details does not duplicate the lead. Changed payloads cannot reuse the same key. Requests are validated on the server, body size is bounded, cross-origin browser posts are rejected, and the endpoint has a honeypot and rate limiting. There is also a no-JavaScript form path. For multiple server instances, use a shared database/rate-limit service rather than separate SQLite files.

## Files

- `public/`: site and static assets.
- `server.mjs`, `lib/quotes.mjs`: HTTP server, validation and persistence.
- `lib/seo.mjs`: canonical page registry, metadata, structured data and sitemap. Registered HTML files use `<!-- SEO_HEAD -->`; the server renders it into the response.
- `tests/`: integration tests for lead storage, retries, privacy boundaries and failure cases.
- `docs/DESIGN.md`: design decisions and factual content boundaries.
- `docs/ASSETS.md`: image provenance and font/brand sources.
- `docs/SEO.md`: page targeting, verified search improvements and remaining domain/Search Console follow-through.

## Product catalog

`/catalog/` contains 104 product and service listings in 11 categories, rendered on the server for search and access without JavaScript. Browser search and category filters progressively enhance the page. Each product links to the existing quote form with its name and an allowed service prefilled. The 32-page customer PDF is at `/downloads/solidsite-signs-catalog.pdf`.

Every listing has a supplier image and an accessible enlarged view. Images are self-hosted, lazy-loaded and linked directly when JavaScript is unavailable. The three paper handout listings share the supplier’s labeled family example. The five services show related products. The customer PDF uses the same catalog data and product images; its download link changes when the file changes.

The shared source is `data/catalog.json`. Its `sources` fields are internal provenance: the renderer explicitly excludes them, and the server never serves the source file. Docker copies only this catalog into `/app/data`; production quote storage remains on the separate `/data` volume. Supplier research and limitations are in `docs/catalog-signs365-research.md` and `docs/catalog-b2sign-research.md`.

After changing the catalog, restart the server and regenerate the PDF with Python, Pillow and ReportLab available in the authoring environment:

```sh
python3 scripts/build-catalog-pdf.py
npm test
npm run check
```

Review rendered PDF pages before publishing. Python and ReportLab are authoring tools only; Railway serves the committed PDF without either dependency. Public descriptions are original. Image provenance and the supplier-photo update are documented in `docs/ASSETS.md`. Products are quoted per project, and supplier production claims are not promises of installation capability or customer delivery dates.

No recurring subscriptions, external messages, ad campaigns or customer commitments are created by running this website.

## Google Ads inquiry measurement

`NODE_ENV=production` with the HTTPS `SITE_URL` on `solidsitesigns.com` or `www.solidsitesigns.com` uses the dedicated SolidSite Signs saved-inquiry destination verified November 10: `AW-18032798518/dFbACNym9bUdELbW2pZD`. Development and other hostnames default to no tag. `GOOGLE_ADS_CONVERSION_SEND_TO` can explicitly override this public measurement identifier (`AW-<id>/<label>`); an empty or invalid override disables it. Restart after configuring it; pages contain a versioned, first-party bootstrap before the form script. The strict CSP adds only Google's documented Ads origins, without unsafe inline/eval permissions.

A conversion is queued only after `/api/quotes` succeeds and returns a valid saved `SS-` reference. That reference is the `transaction_id`; in-page and tab-session deduplication also suppress retries. Failed requests, invalid forms and page visits do not send conversion events. The browser queues an event while the Google script is loading; a blocked tag cannot turn a saved inquiry into a form error. No submitted contact fields, project descriptions, or arbitrary URL query values are added to measurement. Advertising personalization is disabled, and Global Privacy Control disables the tag.

`node --test tests/ads-conversions.test.mjs tests/server.test.mjs` exercises the actual form handler with mocked browser APIs and the local HTTP server using temporary records. It does not send Google conversions or production submissions. These tests establish local behavior, not Google's receipt of a real conversion. JavaScript-disabled visitors still save inquiries through the native form, but do not run browser conversion measurement.

## Private lead dashboard — November 28, 2026

The `/admin` team workspace provides authenticated lead search, statuses, follow-up dates, notes, source details and CSV export. See [dashboard operation and deployment](docs/ADMIN-DASHBOARD.md). Configure `ADMIN_EMAIL` and `ADMIN_PASSWORD_HASH` on the server to enable login. These credentials are separate from the existing optional read-only `ADMIN_TOKEN`. The dashboard uses the existing quote database and preserves all historical inquiries. This build is not live until its release is published.
