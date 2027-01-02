import type { Locale } from "./types"

/** Name of the first-party cookie that recognises a returning browser. A random UUID, nothing else. */
export const VISITOR_COOKIE = "fsy_vid"
/** Chrome caps cookie lifetime at 400 days; asking for more is silently cut to that. */
export const VISITOR_COOKIE_MAX_AGE = 400 * 24 * 60 * 60

/** Set by the dashboard in the owner's browser, so their visits stay uncounted after they sign out. */
export const OWNER_COOKIE = "fsy_own"

export type Device = "mobile" | "tablet" | "desktop" | "other"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export const isVisitorId = (v: unknown): v is string => typeof v === "string" && UUID.test(v)

/** The page a view was on: an absolute path with no query, hash or trailing slash. Null for anything else. */
export function normalizePath(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//")) return null
  let path = raw.split(/[?#]/, 1)[0]
  if (path.length > 1) path = path.replace(/\/+$/, "")
  if (path === "" || path.length > 300 || /[\s\u0000-\u001f]/.test(path)) return null
  return path
}

/** Which language the page was in: English lives under /en, Arabic everywhere else. */
export const localeOfPath = (path: string): Locale => (path === "/en" || path.startsWith("/en/") ? "en" : "ar")

/**
 * Where a visit came from: an explicit utm_source wins, otherwise the referring host without "www.".
 * Links from the site itself are not a source, so they come back null.
 */
export function sourceFrom(referrer: unknown, utm: unknown, ownHosts: readonly string[]): string | null {
  if (typeof utm === "string") {
    const tag = utm.trim().toLowerCase()
    if (/^[a-z0-9][a-z0-9._-]{0,59}$/.test(tag)) return tag
  }
  if (typeof referrer !== "string" || referrer === "") return null
  let host: string
  try {
    const url = new URL(referrer)
    // Android apps name themselves: android-app://org.telegram.messenger/
    if (url.protocol === "android-app:") return /^[a-z0-9._]{3,100}$/i.test(url.hostname) ? url.hostname.toLowerCase() : null
    if (url.protocol !== "http:" && url.protocol !== "https:") return null
    host = url.hostname.toLowerCase().replace(/^www\./, "")
  } catch {
    return null
  }
  if (!host || host.length > 200) return null
  const own = ownHosts.map((h) => h.toLowerCase().replace(/^www\./, ""))
  return own.includes(host) ? null : host
}

/** Cloudflare's two-letter country, minus its placeholders for "unknown" (XX) and Tor (T1). */
export function countryFrom(header: string | null | undefined): string | null {
  const c = (header ?? "").trim().toUpperCase()
  return /^[A-Z]{2}$/.test(c) && c !== "XX" && c !== "T1" ? c : null
}

/**
 * The visitor's IP address. Cloudflare sets CF-Connecting-IP on every request that reaches the Worker and
 * overwrites any value a client sends; X-Forwarded-For is only for local development behind no proxy.
 */
export function clientIp(headers: { get(name: string): string | null }): string | null {
  const raw = headers.get("cf-connecting-ip") ?? headers.get("x-forwarded-for")?.split(",")[0] ?? null
  const ip = raw?.trim() ?? ""
  return /^[0-9a-f.:]{2,45}$/i.test(ip) ? ip : null
}

/** Next's userAgent() leaves device.type undefined for desktop browsers. */
export function deviceFrom(type: string | undefined): Device {
  if (!type) return "desktop"
  if (type === "mobile" || type === "tablet") return type
  return "other"
}

/** A short product name, trimmed to what the column holds. */
export const shortName = (name: string | undefined): string | null => (name ? name.slice(0, 40) : null)

/** The referring page as host and path, without its query, which can hold personal data. Null for a bare host. */
export function referrerPage(referrer: unknown, ownHosts: readonly string[]): string | null {
  const host = sourceFrom(referrer, null, ownHosts)
  if (!host || typeof referrer !== "string" || !/^https?:/i.test(referrer)) return null
  const path = new URL(referrer).pathname.replace(/\/+$/, "")
  return path ? (host + path).slice(0, 300) : null
}

/** Apps that open links in their own browser often send no referrer, but say who they are in the user agent. */
export function inAppSource(userAgent: string): string | null {
  for (const [re, source] of IN_APP) if (re.test(userAgent)) return source
  return null
}
const IN_APP: readonly [RegExp, string][] = [
  [/Instagram/, "instagram.com"],
  [/FBAN|FBAV|FB_IAB/, "facebook.com"],
  [/musical_ly|BytedanceWebview|TikTok/i, "tiktok.com"],
  [/Snapchat/, "snapchat.com"],
  [/Telegram/, "telegram.org"],
  [/WhatsApp/, "whatsapp.com"],
  [/LinkedInApp/, "linkedin.com"],
]

const BOTS: readonly [RegExp, string][] = [
  [/Google-InspectionTool|Googlebot|GoogleOther|Storebot-Google/i, "Google"],
  [/AdsBot-Google|Mediapartners-Google/i, "Google Ads"],
  [/bingbot|BingPreview/i, "Bing"],
  [/YandexBot|YandexImages|YandexMobileBot/i, "Yandex"],
  [/DuckDuckBot|DuckAssistBot/i, "DuckDuckGo"],
  [/Baiduspider/i, "Baidu"],
  [/Applebot/i, "Apple"],
  [/PetalBot/i, "Petal (Huawei)"],
  [/ChatGPT-User/i, "ChatGPT, asked by a user"],
  [/OAI-SearchBot/i, "ChatGPT search"],
  [/GPTBot/i, "OpenAI training"],
  [/Claude-User/i, "Claude, asked by a user"],
  [/Claude-SearchBot/i, "Claude search"],
  [/ClaudeBot|anthropic-ai/i, "Anthropic training"],
  [/PerplexityBot|Perplexity-User/i, "Perplexity"],
  [/meta-externalagent|meta-externalfetcher/i, "Meta AI"],
  [/Bytespider|TikTokSpider/i, "ByteDance"],
  [/Amazonbot/i, "Amazon"],
  [/CCBot/i, "Common Crawl"],
  [/facebookexternalhit|Facebot/i, "Facebook link preview"],
  [/WhatsApp\//i, "WhatsApp link preview"],
  [/TelegramBot/i, "Telegram link preview"],
  [/Twitterbot/i, "X link preview"],
  [/LinkedInBot|Slackbot|Discordbot|SkypeUriPreview/i, "Other link previews"],
  [/AhrefsBot|SemrushBot|MJ12bot|DotBot|DataForSeoBot|BLEXBot/i, "SEO tools"],
  [/pingdom|uptimerobot|statuscake|betterstack|Site24x7/i, "Uptime checks"],
]
const SCRIPTS = /headless|lighthouse|phantomjs|puppeteer|playwright|curl\/|wget\/|python|Go-http-client|okhttp|axios|node-fetch|undici|java\/|libwww|scrapy|httpx/i
// Cubot makes phones.
const GENERIC_BOT = /(?<!cu)bot\b|crawl|spider|slurp|preview|scanner|monitor/i

/**
 * Who asked for a page, from the user agent: a known bot's name, "Other bots", "Scripts", or null for a browser.
 * WhatsApp's in-app browser carries a browser's user agent; only its link preview starts with WhatsApp/.
 */
export function botName(userAgent: string | null | undefined): string | null {
  const ua = userAgent ?? ""
  if (!ua) return "Scripts"
  for (const [re, name] of BOTS) {
    if (name === "WhatsApp link preview" ? /^WhatsApp\//.test(ua) : re.test(ua)) return name
  }
  if (SCRIPTS.test(ua)) return "Scripts"
  return GENERIC_BOT.test(ua) ? "Other bots" : null
}

/** A round axis maximum at or above the data, and the tick step that divides it into at most four. */
export function niceScale(max: number): { top: number; step: number } {
  if (max <= 0) return { top: 4, step: 1 }
  const raw = max / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((s) => s >= raw && Number.isInteger(s)) ?? Math.ceil(raw)
  return { top: Math.ceil(max / step) * step, step }
}

/** Signed change against the previous period, or null when there was nothing to compare with. */
export function change(current: number, previous: number): number | null {
  if (previous === 0) return null
  return (current - previous) / previous
}
