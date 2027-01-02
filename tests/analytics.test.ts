import { test } from "node:test"
import assert from "node:assert/strict"
import {
  botName,
  change,
  clientIp,
  countryFrom,
  deviceFrom,
  inAppSource,
  isVisitorId,
  localeOfPath,
  niceScale,
  normalizePath,
  referrerPage,
  sourceFrom,
} from "../src/lib/analytics.ts"
import { checkAdminPassword, hashPassword, newSessionToken, safeEqual, tokenHash, totpFor, totpStep, verifyPassword, newTotpSecret } from "../src/lib/auth-crypto.ts"

const OWN = ["fly.sy", "localhost"]

test("paths lose their query, hash and trailing slash; anything that is not a site path is dropped", () => {
  assert.equal(normalizePath("/"), "/")
  assert.equal(normalizePath("/en/airlines/"), "/en/airlines")
  assert.equal(normalizePath("/from/de/to/damascus?p=voa#top"), "/from/de/to/damascus")
  assert.equal(normalizePath("https://evil.example/x"), null)
  assert.equal(normalizePath("//evil.example/x"), null)
  assert.equal(normalizePath("/a b"), null)
  assert.equal(normalizePath("/" + "x".repeat(300)), null)
  assert.equal(normalizePath(42), null)
})

test("locale comes from the path", () => {
  assert.equal(localeOfPath("/"), "ar")
  assert.equal(localeOfPath("/airlines"), "ar")
  assert.equal(localeOfPath("/en"), "en")
  assert.equal(localeOfPath("/en/about"), "en")
  assert.equal(localeOfPath("/entries"), "ar")
})

test("source: utm_source wins, then the referring host; the site itself is not a source", () => {
  assert.equal(sourceFrom("https://www.google.com/search?q=x", null, OWN), "google.com")
  assert.equal(sourceFrom("https://fly.sy/en", null, OWN), null)
  assert.equal(sourceFrom("https://www.fly.sy/", null, OWN), null)
  assert.equal(sourceFrom("https://t.co/abc", "Newsletter", OWN), "newsletter")
  assert.equal(sourceFrom("", "<script>", OWN), null)
  assert.equal(sourceFrom("javascript:alert(1)", null, OWN), null)
  assert.equal(sourceFrom("not a url", null, OWN), null)
})

test("source: Android apps and in-app browsers are named, and the referring page loses its query", () => {
  assert.equal(sourceFrom("android-app://org.telegram.messenger/", null, OWN), "org.telegram.messenger")
  assert.equal(inAppSource("Mozilla/5.0 (iPhone) AppleWebKit/605 Mobile/15E148 Instagram 300.0"), "instagram.com")
  assert.equal(inAppSource("Mozilla/5.0 (iPhone) AppleWebKit/605 Version/18 Safari/604.1"), null)
  assert.equal(referrerPage("https://www.reddit.com/r/Syria/?utm=1&email=a@b.c", OWN), "reddit.com/r/Syria")
  assert.equal(referrerPage("https://www.google.com/", OWN), null)
  assert.equal(referrerPage("https://fly.sy/en", OWN), null)
})

test("bots are named; browsers, in-app ones included, are not bots", () => {
  assert.equal(botName("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), "Google")
  assert.equal(botName("Mozilla/5.0 AppleWebKit/537.36; compatible; GPTBot/1.2"), "OpenAI training")
  assert.equal(botName("WhatsApp/2.23.20.0"), "WhatsApp link preview")
  assert.equal(botName("curl/8.5.0"), "Scripts")
  assert.equal(botName("SomethingBot/1.0"), "Other bots")
  assert.equal(botName(""), "Scripts")
  for (const ua of [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/500.0]",
    "Mozilla/5.0 (Linux; Android 11; CUBOT NOTE 20) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36",
    "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36 WhatsApp/2.24",
  ])
    assert.equal(botName(ua), null, ua)
})

test("country drops Cloudflare's placeholders", () => {
  assert.equal(countryFrom("de"), "DE")
  assert.equal(countryFrom("XX"), null)
  assert.equal(countryFrom("T1"), null)
  assert.equal(countryFrom(null), null)
  assert.equal(countryFrom("DEU"), null)
})

test("device: undefined means desktop", () => {
  assert.equal(deviceFrom(undefined), "desktop")
  assert.equal(deviceFrom("mobile"), "mobile")
  assert.equal(deviceFrom("tablet"), "tablet")
  assert.equal(deviceFrom("smarttv"), "other")
})

test("visitor ids are UUIDs and nothing else", () => {
  assert.ok(isVisitorId(crypto.randomUUID()))
  assert.ok(!isVisitorId("not-a-uuid"))
  assert.ok(!isVisitorId(undefined))
})

test("axis scale is round and covers the data", () => {
  assert.deepEqual(niceScale(0), { top: 4, step: 1 })
  assert.deepEqual(niceScale(3), { top: 3, step: 1 })
  assert.deepEqual(niceScale(7), { top: 8, step: 2 })
  assert.deepEqual(niceScale(130), { top: 150, step: 50 })
  for (const n of [1, 9, 11, 99, 101, 999, 12345]) {
    const { top, step } = niceScale(n)
    assert.ok(top >= n && Number.isInteger(step) && top / step <= 5, `${n} → ${top}/${step}`)
  }
})

test("change is null with nothing to compare against", () => {
  assert.equal(change(10, 0), null)
  assert.equal(change(15, 10), 0.5)
})

test("client IP comes from Cloudflare's header and is only ever an address", () => {
  const h = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null })
  assert.equal(clientIp(h({ "cf-connecting-ip": "203.0.113.7" })), "203.0.113.7")
  assert.equal(clientIp(h({ "cf-connecting-ip": "2001:db8::1" })), "2001:db8::1")
  assert.equal(clientIp(h({ "x-forwarded-for": "198.51.100.2, 10.0.0.1" })), "198.51.100.2")
  assert.equal(clientIp(h({ "cf-connecting-ip": "<script>" })), null)
  assert.equal(clientIp(h({})), null)
})

test("passwords: PBKDF2 at 100,000 iterations, salted, and only the right one verifies", async () => {
  const stored = await hashPassword("correct horse battery staple")
  assert.match(stored, /^pbkdf2-sha256:100000:[A-Za-z0-9_-]{22}:[A-Za-z0-9_-]{43}$/)
  assert.notEqual(stored, await hashPassword("correct horse battery staple"), "salted")
  assert.ok(await verifyPassword("correct horse battery staple", stored))
  assert.ok(!(await verifyPassword("correct horse battery stapl", stored)))
  assert.ok(!(await verifyPassword("anything", "not-a-hash")))
  assert.ok(!(await verifyPassword("", stored)))
})

test("session tokens: 256 random bits, stored only as a hash", async () => {
  const t = newSessionToken()
  assert.match(t, /^[A-Za-z0-9_-]{43}$/)
  assert.notEqual(t, newSessionToken())
  assert.match(await tokenHash(t), /^[0-9a-f]{64}$/)
  assert.ok(await safeEqual("abc", "abc"))
  assert.ok(!(await safeEqual("abc", "abd")))
})

test("TOTP: the current code passes with one step of drift, anything else fails", () => {
  const secret = newTotpSecret()
  assert.match(secret, /^[A-Z2-7]{32}$/)
  const now = Date.UTC(2026, 8, 23, 12, 0, 10)
  const code = totpFor(secret).generate({ timestamp: now })
  const step = Math.floor(now / 30000)
  assert.equal(totpStep(secret, code, now), step)
  assert.equal(totpStep(secret, code, now + 30000), step, "previous step still accepted, reported as its own step")
  assert.equal(totpStep(secret, code, now + 90000), null, "too old")
  assert.equal(totpStep(secret, "12345", now), null)
  assert.equal(totpStep(secret, "abcdef", now), null)
  assert.equal(totpStep("not base32!", code, now), null)
})

test("admin password: the hash wins when set; a plain secret works without one and must be 12+ characters", async () => {
  const hash = await hashPassword("correct horse battery staple")
  assert.ok(await checkAdminPassword("correct horse battery staple", { passwordHash: hash, password: "" }))
  assert.ok(!(await checkAdminPassword("other password here", { passwordHash: hash, password: "other password here" })))
  assert.ok(await checkAdminPassword("a long enough secret", { passwordHash: "", password: "a long enough secret" }))
  assert.ok(!(await checkAdminPassword("a long enough secre", { passwordHash: "", password: "a long enough secret" })))
  assert.ok(!(await checkAdminPassword("short", { passwordHash: "", password: "short" })))
  assert.ok(!(await checkAdminPassword("", { passwordHash: "", password: "" })))
})
