// The columns the dashboard reads, in the order they travel. Its own file: the query runs in the Worker and the
// counting in the browser, and neither needs the other's code.
export const VIEW_COLUMNS = [
  "id", "ts", "path", "source", "referrer", "medium", "campaign", "term", "content", "nav", "missing",
  "ip", "country", "region", "city", "as_org", "user_agent", "device", "browser", "browser_v", "os", "os_v",
  "language", "timezone", "screen_w", "screen_h", "visitor_id", "new_visitor",
  "engaged_ms", "scroll", "ad", "lcp", "inp", "cls", "fcp", "ttfb",
] as const
export const EVENT_COLUMNS = ["id", "ts", "view_id", "name", "value"] as const
