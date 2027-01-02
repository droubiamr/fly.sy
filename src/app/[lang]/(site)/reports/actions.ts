"use server"

import { DATA } from "@/lib/data"
import { db } from "@/lib/db"
import { checkReport, waitMinutes } from "@/lib/report-check"

export type SubmitState = { ok: true } | { ok: false; error: "invalid" | "notConfigured" | "generic" } | null

const ENTRY_IDS = new Set(Object.keys(DATA.entries))
const PASSPORTS = new Set(["sy", "voa", "res"])

export async function submitReport(_prev: SubmitState, form: FormData): Promise<SubmitState> {
  const entry = String(form.get("entry") ?? "")
  const passport = String(form.get("passport") ?? "")
  const values = {
    travelled_on: String(form.get("travelled_on") ?? ""),
    wait_minutes: String(form.get("wait_minutes") ?? ""),
    // A form sends each line break as two characters; counted as one, like the page does.
    note: String(form.get("note") ?? "").replace(/\r\n/g, "\n").trim(),
    contact: String(form.get("contact") ?? "").trim(),
    consent: form.get("consent") === "on",
  }
  if (!ENTRY_IDS.has(entry) || !PASSPORTS.has(passport) || Object.keys(checkReport(values)).length > 0) {
    return { ok: false, error: "invalid" }
  }

  const d = db()
  if (!d) return { ok: false, error: "notConfigured" }

  try {
    await d
      .prepare(
        "insert into reports (id, created_at, entry, travelled_on, wait_minutes, passport, note, contact) values (?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        crypto.randomUUID(),
        Date.now(),
        entry,
        values.travelled_on,
        waitMinutes(values.wait_minutes),
        passport,
        values.note,
        values.contact || null,
      )
      .run()
  } catch (e) {
    console.error("report not saved:", e)
    return { ok: false, error: "generic" }
  }
  return { ok: true }
}
