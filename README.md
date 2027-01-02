# fly.sy — طريقك إلى سوريا، ومن سوريا إلى العالم

An independent, unofficial, open-source answer sheet for getting into Syria, and from Syria to the world: every
flight, land crossing and paperwork requirement, with the **source**, **confidence level** and **date last checked** on every line —
plus real experiences from people who actually made the trip.

Not affiliated with any government body, airline or embassy. Its pages carry ads, marked "Ad", for Homs Reisen
(homs-reisen.de), a travel agency linked to the people behind the site. They change nothing about the data or its order.

## Stack

- **Next.js 16** (App Router, Server Actions) · **TypeScript** · **Tailwind CSS 4**
- **shadcn/ui** components (source-owned in `src/components/ui`, on Radix)
- **d3-geo** + **world-atlas** (Natural Earth) for the map, rendered to SVG on the server; **country-flag-icons** for flags
- **Cloudflare D1** (SQLite) for community reports, visitor analytics and admin sessions — a binding in `wrangler.jsonc`, no extra service
- Arabic-first, RTL by default, at the root of the site. English lives under `/en`. No i18n library: `src/messages/index.ts`

## Run it

```bash
npm install
cp .env.example .env.local   # optional — only the admin sign-in needs values
npx wrangler d1 migrations apply fly-sy --local   # a local database for next dev
npm run dev
```

`npm run check` runs lint, type-check, tests and a production build. That's the bar for a PR.
`npm run smoke` (after a build) starts the server and checks every sitemap URL the way a crawler would.

## URLs and search

- One URL per language: Arabic at `/…`, English at `/en/…`. Every page carries a self-canonical, `hreflang` for both
  languages and `x-default` (Arabic). Google indexes each language separately; a cookie would have hidden English.
- Every planner answer is a static page: `/from/turkiye/to/damascus`. Origins are the countries in
  `data/origins.json` (slug from the English name), destinations the airport cities. The same pair the other way,
  out of Syria, is `/from/damascus/to/turkiye` (city ids and country slugs never collide), built from
  `data/departures.json`; the round button on the sign links one to the other. The passport is a query on the
  page (`?p=voa`, `?p=res`) that the browser applies, so it costs no request and no extra pages. Each crossing,
  airport and airline has a page too, `/documents` holds the paperwork and `/links` the official sites and accounts
  (airports, civil aviation, Syrian airlines, the foreign ministry, border authorities) and visa checkers. All of it
  is prerendered from `data/` at build time; only `/reports` renders per request.
- On Cloudflare the prerendered pages are served from the static assets bundle (`open-next.config.ts`), so the
  Worker never renders them. The `build` command in `wrangler.jsonc` populates that cache before every `wrangler deploy`
  and `wrangler versions upload` (previews included); without it every request would render the page,
  world map included, and hit the Worker CPU limit (error 1102). The same happens if Next looks pages up under a key
  the adapter doesn't store them by: Next 16.3.8 does, so `next` stays at 16.3.7 until `@opennextjs/cloudflare`
  supports it (`tests/worker-cache.test.ts` fails otherwise). After any Next or adapter upgrade, `npm run preview`
  and check that pages come back with `x-nextjs-cache: HIT`.
- The site runs on Workers Free, which allows 10 ms of CPU per request. Next spends 30–60 ms even on a cached page,
  so `worker.ts` sits in front of it: prerendered pages, their prefetch segments, files like `/icon.svg` and page
  views (`/api/track`) are answered from the static assets without starting Next, in about a millisecond. The
  `build` command copies them out of the build for it (`scripts/static-pages.mjs`). Next still answers everything
  else: `/reports`, the admin, form submissions, redirects and 404s. A response that came from Next carries
  `x-opennext: 1`; one from `worker.ts` doesn't.
- Each page's `lastmod` in the sitemap and `dateModified` in its structured data is the newest `seen` date among the
  facts it shows (`pageUpdated` in `src/lib/data.ts`), capped at the day of `data/meta.json → updated`. Bumping `seen`
  on a line you re-checked is what tells search engines that page moved.
- Route pages open with one sentence that answers the page (`answerText` in `plan-view.tsx`, the pick in `answerFor`
  in `src/lib/plan.ts`): the fastest running route, its time and check date. It is what snippets and AI assistants
  quote, and it doubles as the WebPage description.
- For AI assistants: `/llms.txt` (an index of the site) and `/llms-full.txt` (every fact with its source and date),
  written from `data/` at build time by `src/lib/llms.ts`. The data itself is at `/data/{entries,arrivals,departures,airlines,needs,roads,origins,cities,sources,links,news}.json`
  (`src/lib/open-data.ts`) and listed in the Dataset markup. All of them are `noindex`, since the pages already
  cover them in search.
- Structured data: `WebSite`, `Organization` and a `Dataset` (with its JSON downloads) on the home and about pages;
  `FAQPage` on about; `BreadcrumbList` and `WebPage` everywhere; an `ItemList` of the routes on route pages;
  `Airport`, `Place` and `Airline` on their pages.
- Search Console: `public/google….html` serves the HTML-file verification. Submit `https://fly.sy/sitemap.xml`.

## Where things live

| Path | What |
|---|---|
| `data/*.json` | **All sourced facts.** Editing these is how the site is updated. |
| `data/origins.json` | The countries you can start from, with the hub airport the map draws the route from. |
| `data/departures.json` | The ways out of Syria, one row per carrier and destination (or crossing), each checked on its own: the airports' departure boards and official posts. Never an arrival turned around. |
| `data/news.json` | The News page: dated changes (a crossing closes, a route starts), each linking the exact post or document it came from. Newest first. |
| `data/links.json` | The Links page (`/links`): official websites, accounts and apps, and visa and flight-tracking tools, one card per body. An airport's or airline's card also puts "Official website" on its page and `sameAs` in its structured data. |
| `src/lib/plan.ts` | The route planner. Pure function, tested in `tests/`. |
| `src/lib/data.ts` | Loads and types the JSON. |
| `src/messages/index.ts` | UI strings, `ar` and `en`. |
| `src/app/globals.css` | Design tokens. The whole look is these variables. |
| `src/app/icon.svg` | The brand mark. `npm run icons` rebuilds the favicon, app icons and share card from it (`scripts/icons.mjs`). |
| `src/app/manifest.ts`, `robots.ts`, `sitemap.ts` | Web app manifest, robots.txt and sitemap.xml (every page, both languages, with hreflang). |
| `src/lib/site.ts` | The canonical origin (`https://fly.sy`) and the locale → URL rules. |
| `src/lib/seo.ts`, `src/lib/schema.ts` | Per-page metadata (canonical, hreflang, Open Graph) and JSON-LD builders. |
| `src/proxy.ts` | Rewrites `/` → `/ar` internally; `/en` passes through. Old `?from=&to=` links redirect to their page. |
| `scripts/smoke.mjs` | Walks the built site like a crawler: status, canonical, hreflang, JSON-LD, redirects, 404s. |
| `worker.ts`, `scripts/static-pages.mjs` | The Worker's front door: serves prerendered pages and page views without starting Next (Workers Free CPU limit). |
| `migrations/` | D1 schema: reports and page views (`0001`), admin sessions and the sign-in log (`0002`), visits, events and bot counts (`0003`). |
| `src/lib/db.ts` | The D1 binding (`DB`), typed. |
| `src/lib/admin-auth.ts`, `src/lib/auth-crypto.ts`, `src/app/admin/actions.ts` | Admin sign-in: Access check, sessions, password hashing, TOTP, lockout. |
| `src/app/admin/` | The admin dashboard: traffic at `/admin`, report moderation at `/admin/experiences`. Its own root layout, English. |
| `src/app/api/track/route.ts`, `src/components/visit-tracker.tsx` | Page-view tracking: the component watches the page, `src/lib/beacon.ts` sends, `src/lib/track.ts` stores. |
| `src/lib/analytics.ts` | Pure helpers behind tracking (path, source, country, bot names). Tested in `tests/`. |
| `src/lib/stats.ts`, `src/lib/stats-query.ts` | The dashboard's figures, worked out in the browser, and the query that feeds them. |

## Updating data (the weekly job)

Each record in `data/` carries:

```
status:      open | caution | closed | unknown
confidence:  verified | reported | unconfirmed
source:      a key from data/sources.json (give a source a `url`, https or a site path, and its name becomes a link)
seen:        YYYY-MM-DD — bump it every time you re-check, even if nothing changed
```

Rules:
1. **Never write a fact without a `source`.** If there is none, use `nosrc` and say so in the text.
2. Tour operators and press are capped at `reported`. Only official bodies, the operator itself,
   flight tracking of the flights actually flown (by flight number, the `tracker` source), or a checked
   traveller report earn `verified`.
3. Bump `seen` when you review a line. A fresh date on an unchanged fact is the signal the site is alive.
4. Update `data/meta.json` → `updated` after each review pass, to the UTC time you finished
   (`date -u +%Y-%m-%dT%H:%M:00Z`). The footer and the About page show it on each reader's own clock.
5. `npm test` checks referential integrity (every entry, road, source and airline id resolves).
6. Every airport in `entries.json` names its `city`. The destination picker lists the airports by name and routes to that city.
7. `data/departures.json` is checked like `arrivals.json`, against its own sources: the departures side of each
   airport's board (the same flight API: `/api/flights.php?paged=1&dir=departure&dexact=YYYY-MM-DD&df=0` on
   damairport.gov.sy and alpairport.gov.sy, five flights a page), and for land exits the ports authority's posts and
   the crossing's own status. `to` is the country it goes to, or a group such as `eu`. A route in with no checked way
   out is simply not listed on leaving pages; never turn an arrival around. `npm test` checks every row resolves.
   `needs.json` → `leave` holds what a traveller should check before leaving.
8. When a change is news (something opened, closed, started or stopped, or a rule changed), add it to the top of
   `data/news.json` as well: date it was published, a title and two or three sentences in both languages, the
   `source` key, and the `url` of the exact post or document. Only official bodies or the operator itself; press
   stays out of the news list. An item that announces something people can book may carry `book`: `online` is the
   operator's own booking page, and `office` a travel office we recommend (`name` in both languages, `whatsapp` the
   number as digits only, e.g. `4917...`); the page shows a button for each. `image` is the picture the source posted with the news, shown as a 16:9 banner at
   the top of the card (another shape shows whole inside it): `npm run news-images -- <id>` lists the pictures on the item's post (Telegram photos, or a page's
   og:image) and saves each to a temp folder to look at; `npm run news-images -- <id> <n>` writes the chosen one to
   `public/news/<id>.webp` and prints the fields. Pick the picture that shows the news (the crossing, the plane,
   the poster), not a portrait or a site logo, and write `alt` in both languages saying what it shows; an item
   whose post has no fitting picture goes without. `tests/news.test.ts` checks it and needs no install.
9. `data/links.json` lists a social account or app only when the body's own website links to it: `via` is that
   page. A body with no website we can find (the ports authority) may list the one channel `sources.json` already
   cites for it. Each card's `seen` is the day every address on it was opened. `npm run links` opens them all and checks every
   account is still linked from its `via` page; "blocked" means a bot wall, so open those in a browser, then bump
   `seen` on the cards you checked. Card text follows `CLAUDE.md`: say what the site itself says.
   A site that is listed but not working carries `status`: `down` (it would not open) or `building` (it says it is
   under construction); the page tags it and `npm run links` says when it works again. The emblems on the cards
   come from the bodies' own sites: `npm run logos` refreshes `public/emblems/`, committed like the airline logos.
   `tests/links.test.ts` checks the file and needs no install.

## Community reports

Submissions land in D1 as `pending`. Nothing is public until it is published at `/admin/experiences`, where you can
also reject a report or send it back to pending. The public feed never selects the `contact` column; only the
moderation page shows it. Editor-verified seed reports in `data/reports.seed.json` keep the feed alive on a
fresh deploy.

## The database (D1)

One D1 database, `fly-sy`, bound as `DB`. Only the Worker can reach it.

```bash
npx wrangler d1 create fly-sy                          # once; paste the id into wrangler.jsonc
npx wrangler d1 migrations apply fly-sy --remote       # production
npx wrangler d1 migrations apply fly-sy --local        # the local database next dev and npm run preview use
npx wrangler d1 execute fly-sy --remote --command "select count(*) from page_views"
```

New schema changes go in a new file in `migrations/` (`npx wrangler d1 migrations create fly-sy <name>`).

## Visitor analytics

First-party only: no third-party script, no other service. The browser side is `src/lib/beacon.ts`, the Worker side
`src/lib/track.ts`. Every page someone sees posts twice to `/api/track`: once when it is first on screen, and once
when it is left.

| Stored | What |
|---|---|
| `page_views` | Path, time and how the page was opened; the source (`utm_*` tags, else the referring site or page, else the app whose built-in browser it is); IP address, country, region, city and network from Cloudflare; device, browser, system, screen, language, time zone; then time in use, how far down it was read, whether the Homs Reisen ad came into view, and Core Web Vitals. |
| `events` | Links out, ad clicks, WhatsApp, email and phone links, searches (and searches with nothing chosen), passport chosen, experience sent, script errors. |
| `page_loads` | Pages the Worker sent, per day, by bot name or `browser`. The yardstick for the rest. |

Cookies: `fsy_vid`, a random UUID (httpOnly, 400 days) that recognises a returning browser, and `fsy_own`, set when
the dashboard is opened, which keeps the owner's own visits out of the count. Browsers that send Global Privacy Control
get no `fsy_vid`; their views count, without a visitor.

What the figures mean (`src/lib/stats.ts`, tested in `tests/stats.test.ts`):

- **Visitor**: one browser, by cookie. **Visit**: a visitor's pages with no gap over 30 minutes, reading time included.
- **Page view**: a page that was really on screen. A tab opened in the background counts when it is looked at.
- **Time**: on screen and in use; it stops two minutes after the last touch. Shown as a median.
- **Left at once**: one page, under ten seconds, nothing clicked.
- Filters pick whole visits: "Visited /news" shows everything those visits did. Times are on the reader's clock.
- Not counted: bots, headless browsers, prefetches, and the owner.

The database does no counting. D1 bills every row a query touches, again for each `group by`, and on the free plan
stops answering (experiences and sign-in too) after 5 million rows read or 100,000 written in a day. So
`/admin/stats` hands over the raw rows, one read each, and the owner's browser does the sums; a filter or a shorter
period reads nothing. Writing costs about six rows per page view and more for clicks, so roughly 15,000 page views a
day fit in the free plan. `TRACK_LIMITER` in `wrangler.jsonc` stops one address from using that up.

Nothing is deleted automatically: to keep 13 months, run
`delete from page_views where ts < (unixepoch('now', '-13 months') * 1000)` (and the same for `events`) from a
scheduled job.

## Admin sign-in

`/admin` is protected in layers, each built on a maintained, documented component rather than custom crypto:

| Layer | What it does |
|---|---|
| [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/applications/configure-apps/self-hosted-public-app/) | Nobody reaches `/admin` without logging in to Access first (email one-time PIN, Google, GitHub, passkeys…). The app also verifies the Access JWT on every admin request with `jose`. |
| [Turnstile](https://developers.cloudflare.com/turnstile/) | Bots are stopped before the password is looked at; the token is verified server-side, with host and action. |
| Rate limit + lockout | Workers Rate Limiting binding: 5 tries a minute per IP. D1: 5 failures per IP, or 20 in total, within 15 minutes locks the form. |
| Password | PBKDF2-SHA256, 100,000 iterations (the most Workers allow), random salt; breached passwords are refused at setup. Or, with no terminal, the password itself as the `ADMIN_PASSWORD` secret (Cloudflare secrets are write-only). |
| Authenticator code | TOTP (RFC 6238) via `otpauth`. Each code is accepted once. |
| Session | 256-bit random token in a `__Host-` cookie (Secure, HttpOnly, SameSite=Strict); only its SHA-256 is stored. 30 minutes idle, 8 hours absolute; with *Keep me signed in for 30 days* ticked, 30 days absolute and no idle timeout. See and revoke sessions at `/admin/security`. |
| Page | Strict per-request nonce CSP, `frame-ancestors 'none'`, `no-store`, `noindex`. Every failure shows the same message; the reason goes to the sign-in log. |

Set up:

1. `npm run admin:setup`: type a password (12+ characters). It prints `ADMIN_PASSWORD_HASH` and
   `ADMIN_TOTP_SECRET` with an `otpauth://` link; add that to your authenticator app.
2. Cloudflare dashboard → Turnstile → add a widget for `fly.sy` → site key and secret key.
3. Store all four as secrets (or in the dashboard: Workers & Pages → fly-sy → Settings → Variables and Secrets;
   without a terminal, use `ADMIN_PASSWORD` with the password itself instead of the hash):
   `npx wrangler secret put ADMIN_PASSWORD_HASH` (and `ADMIN_TOTP_SECRET`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`).
4. Cloudflare Access (free up to 50 users): Zero Trust → Access → Applications → Add → Self-hosted. Domain
   `fly.sy`, path `admin*` (a path of `admin/*` would leave `/admin` itself open). Policy: Allow, your email.
   Copy the application's AUD tag, then `npx wrangler secret put CF_ACCESS_TEAM_DOMAIN`
   (`https://<team>.cloudflareaccess.com`) and `npx wrangler secret put CF_ACCESS_AUD`.
5. Deploy and sign in at `/admin`. `/admin/security` shows which layers are on.

*Keep me signed in* covers the app's own session only. With Access on, Access asks you to log in again when its
own session ends (24 hours by default): set the application's session duration to 1 month in Zero Trust to match.

For local development put the same four values in `.env.local`, using Cloudflare's Turnstile testing pair
(`1x00000000000000000000AA` / `1x0000000000000000000000000000000AA`); leave the Access pair empty.

## Design

Direction "Passport": cool grey ground, passport-green accent, outlined *stamp* chips for status,
Readex Pro. Tokens are in `globals.css`; every component reads them, so restyling is one file.

The brand mark is `src/app/icon.svg`: Syria's border from Natural Earth (public domain), in white on a passport-green tile. Everything raster
(`favicon.ico`, `apple-icon.png`, the manifest icons in `public/`, `opengraph-image.png`) is generated from it
by `npm run icons` and committed. The share card sets its text in Readex Pro, so install the font locally
before regenerating it.

## Licence

Code: [MIT](LICENSE). Data (`data/`): [CC BY-SA 4.0](data/LICENSE).
Map geometry is [Natural Earth](https://www.naturalearthdata.com/) (public domain) via `world-atlas` (ISC); flags are
from `country-flag-icons` (MIT).
