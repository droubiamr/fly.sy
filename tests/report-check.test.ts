import { test } from "node:test"
import assert from "node:assert/strict"
import { checkReport, waitMinutes } from "../src/lib/report-check.ts"

const now = Date.UTC(2027, 0, 2, 12)
const good = { travelled_on: "2027-01-01", wait_minutes: "", note: "Paid nothing, asked for the passport.", contact: "", consent: true }

test("a complete experience has no problems; wait and contact may stay empty", () => {
  assert.deepEqual(checkReport(good, now), {})
})

test("every problem is reported at once, in page order", () => {
  const all = checkReport({ travelled_on: "", wait_minutes: "abc", note: "  ", contact: "x".repeat(201), consent: false }, now)
  assert.deepEqual(Object.entries(all), [
    ["travelled_on", "dateMissing"], ["wait_minutes", "waitInvalid"], ["note", "noteMissing"], ["contact", "contactLong"], ["consent", "consentMissing"],
  ])
  assert.deepEqual(checkReport({ ...good, note: "short" }, now), { note: "noteShort" })
})

test("dates: today is fine anywhere on earth, later is not", () => {
  assert.deepEqual(checkReport({ ...good, travelled_on: "2027-01-03" }, now), {})
  assert.deepEqual(checkReport({ ...good, travelled_on: "2027-01-04" }, now), { travelled_on: "dateFuture" })
})

test("wait: Arabic digits work, and only whole minutes up to three days", () => {
  assert.equal(waitMinutes(" ٤٥ "), 45)
  assert.equal(waitMinutes("۹۰"), 90)
  assert.equal(waitMinutes(""), null)
  for (const bad of ["-5", "1.5", "2 hours", "4321"]) assert.deepEqual(checkReport({ ...good, wait_minutes: bad }, now), { wait_minutes: "waitInvalid" }, bad)
})
