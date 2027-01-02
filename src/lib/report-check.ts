/**
 * What an experience needs before it can be sent. The form runs this to mark fields, and the server runs it again on
 * what arrives, so the two can never disagree.
 */
export type ReportValues = { travelled_on: string; wait_minutes: string; note: string; contact: string; consent: boolean }
export type ReportField = keyof ReportValues
export type ReportProblem = "dateMissing" | "dateFuture" | "waitInvalid" | "noteMissing" | "noteShort" | "noteLong" | "contactLong" | "consentMissing"

export const NOTE_MIN = 10
export const NOTE_MAX = 1000
export const CONTACT_MAX = 200
/** Three days, in minutes. */
export const WAIT_MAX = 4320

/** Minutes as a number: null when left empty, NaN when it is not one. Arabic and Persian digits count. */
export function waitMinutes(raw: string): number | null {
  const s = raw
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
  if (s === "") return null
  return /^\d+$/.test(s) ? Number(s) : NaN
}

/** The problem with each field that has one, in the order the fields are on the page. */
export function checkReport(v: ReportValues, now = Date.now()): Partial<Record<ReportField, ReportProblem>> {
  const out: Partial<Record<ReportField, ReportProblem>> = {}
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.travelled_on) || Number.isNaN(Date.parse(v.travelled_on))) out.travelled_on = "dateMissing"
  // The furthest time zone is 14 hours ahead of UTC: nobody's today is later than this.
  else if (Date.parse(v.travelled_on) > now + 14 * 60 * 60 * 1000) out.travelled_on = "dateFuture"
  const wait = waitMinutes(v.wait_minutes)
  if (wait !== null && !(wait <= WAIT_MAX)) out.wait_minutes = "waitInvalid"
  const note = v.note.trim().length
  if (note === 0) out.note = "noteMissing"
  else if (note < NOTE_MIN) out.note = "noteShort"
  else if (note > NOTE_MAX) out.note = "noteLong"
  if (v.contact.trim().length > CONTACT_MAX) out.contact = "contactLong"
  if (!v.consent) out.consent = "consentMissing"
  return out
}
