-- What the dashboard needs beyond "a page was opened": how it was opened, how long it was read, how fast it was,
-- and what was clicked. Every column may be null: rows from before this migration have none of it.
--
-- D1 bills a row written for the table and one more per index, so there are no new indexes on page_views, and a
-- page view's later updates touch only unindexed columns.
--
-- page_views.id is chosen by the browser from here on (a random integer), so the same view sent twice is stored
-- once, and the page can add its reading time to its own row without an extra index.
alter table page_views add column nav        text;     -- load | reload | back | app (a link inside the site)
alter table page_views add column missing    integer;  -- 1 when the page was a 404
alter table page_views add column referrer   text;     -- referring host and path, no query
alter table page_views add column medium     text;     -- utm_medium
alter table page_views add column campaign   text;     -- utm_campaign
alter table page_views add column term       text;     -- utm_term
alter table page_views add column content    text;     -- utm_content
alter table page_views add column language   text;     -- the browser's first language, e.g. ar-SY
alter table page_views add column timezone   text;     -- IANA name, e.g. Europe/Berlin
alter table page_views add column screen_w   integer;  -- CSS pixels
alter table page_views add column screen_h   integer;
alter table page_views add column browser_v  text;     -- major version
alter table page_views add column os_v       text;
alter table page_views add column engaged_ms integer;  -- time the page was on screen and in use
alter table page_views add column scroll     integer;  -- deepest point reached, percent of the page
alter table page_views add column ad         text;     -- the Homs Reisen offer that came into view
alter table page_views add column lcp        integer;  -- Core Web Vitals, milliseconds (cls is a score)
alter table page_views add column inp        integer;
alter table page_views add column cls        real;
alter table page_views add column fcp        integer;
alter table page_views add column ttfb       integer;

-- Things done on a page: links out, ad clicks, searches, reports sent, script errors. Names: src/lib/beacon.ts.
create table events (
  id       integer primary key,
  ts       integer not null,
  view_id  integer not null,                          -- page_views.id, which has the page, place and visitor
  name     text not null,
  value    text
);
create index events_ts on events (ts);

-- Pages the Worker sent, counted per UTC day: one row per known bot, and 'browser' for everything else. It is the
-- yardstick for the numbers above: what page_views has against what was really requested.
create table page_loads (
  day    text not null,                               -- YYYY-MM-DD, UTC
  agent  text not null,
  loads  integer not null,
  primary key (day, agent)
) without rowid;
