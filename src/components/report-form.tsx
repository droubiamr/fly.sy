"use client"

import { cn } from "@/lib/utils"
import { CircleAlert } from "lucide-react"
import { startTransition, useActionState, useEffect, useState } from "react"
import { DATA } from "@/lib/data"
import { trackEvent } from "@/lib/beacon"
import { checkReport, CONTACT_MAX, NOTE_MAX, type ReportField, type ReportValues } from "@/lib/report-check"
import type { Passport } from "@/lib/types"
import { submitReport, type SubmitState } from "@/app/[lang]/(site)/reports/actions"
import { useLocale, useMessages } from "@/components/messages-provider"
import { arrow } from "@/lib/format"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Alert, AlertDescription } from "@/components/ui/alert"

const PASSPORTS: Passport[] = ["sy", "voa", "res"]

const EMPTY: ReportValues = { travelled_on: "", wait_minutes: "", note: "", contact: "", consent: false }

/** A lost connection is an answer like any other: the form stays as it is, with a message. */
async function send(prev: SubmitState, form: FormData): Promise<SubmitState> {
  try {
    return await submitReport(prev, form)
  } catch {
    return { ok: false, error: "generic" }
  }
}

/** A thick red line around a field that needs attention. */
const marked = "aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive dark:aria-invalid:ring-destructive"

export function ReportForm({ contactUrl }: { contactUrl: string }) {
  const locale = useLocale()
  const m = useMessages()
  const f = m.reports.form
  const [state, action, pending] = useActionState<SubmitState, FormData>(send, null)
  const [entry, setEntry] = useState<string>("JDE")
  const [passport, setPassport] = useState<Passport>("sy")

  const [values, setValues] = useState(EMPTY)
  // Fields are marked from the first try on, and each mark goes as soon as its field is right.
  const [tried, setTried] = useState(false)
  const problems = tried ? checkReport(values) : {}
  const set = <K extends ReportField>(k: K, v: ReportValues[K]) => setValues((old) => ({ ...old, [k]: v }))
  /** What ties a field to its message, for the eye and for a screen reader. */
  const mark = (k: ReportField) => ({ "aria-invalid": Boolean(problems[k]), "aria-describedby": problems[k] ? `${k}-problem` : undefined })
  const problem = (k: ReportField) =>
    problems[k] && (
      <p id={`${k}-problem`} className="flex items-start gap-1.5 text-[13px] leading-snug font-medium text-destructive">
        <CircleAlert className="mt-px size-4 shrink-0" aria-hidden="true" />
        {f.problems[problems[k]]}
      </p>
    )

  // Sent by hand and not by the form's own action: React empties a form once its action is done, whatever the answer.
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setTried(true)
    const first = Object.keys(checkReport(values))[0]
    if (first) {
      const field = document.getElementById(first)
      field?.focus({ preventScroll: true })
      field?.scrollIntoView({ block: "center", behavior: "smooth" })
      return
    }
    const form = new FormData(e.currentTarget)
    startTransition(() => action(form))
  }

  const sent = state?.ok === true
  useEffect(() => {
    if (sent) trackEvent("report_sent")
  }, [sent])

  if (state?.ok) {
    return (
      <Alert>
        <AlertDescription className="text-base">{f.done}</AlertDescription>
      </Alert>
    )
  }

  // No database behind this deployment: say so with the contact link instead of a generic error.
  const notConfigured = state?.ok === false && state.error === "notConfigured"
  const errorText =
    Object.keys(problems).length > 0 ? f.errorInvalid
    : pending || !state || state.ok || notConfigured ? null
    : state.error === "invalid" ? f.errorInvalid
    : f.errorGeneric

  return (
    <form action={action} onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
      {notConfigured && (
        <Alert>
          <AlertDescription>
            {f.notConfigured}{" "}
            <a
              href={contactUrl}
              className="relative inline-flex font-medium underline underline-offset-4 after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"
            >
              {arrow(locale)}
            </a>
          </AlertDescription>
        </Alert>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="text-[13.5px] font-semibold">{f.entry}</legend>
        <input type="hidden" name="entry" value={entry} />
        <ToggleGroup type="single" value={entry} onValueChange={(v) => v && setEntry(v)} spacing={1.5} className="grid w-full grid-cols-2 sm:grid-cols-3">
          {Object.entries(DATA.entries).map(([id, e]) => (
            <ToggleGroupItem
              key={id}
              value={id}
              // The passport picker's style: an outlined plate, and the chosen one a green road sign.
              className={cn(
                "h-12 w-full rounded-lg px-2 text-[13px] leading-tight font-semibold whitespace-normal",
                "bg-card text-primary shadow-[inset_0_0_0_2px_var(--primary)] hover:bg-secondary hover:text-primary",
                "data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-[inset_0_0_0_3px_var(--primary),inset_0_0_0_4.5px_var(--primary-foreground)]",
              )}
            >
              {e.name[locale]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="travelled_on">{f.date}</Label>
          <Input
            id="travelled_on"
            name="travelled_on"
            type="date"
            required
            value={values.travelled_on}
            onChange={(e) => set("travelled_on", e.target.value)}
            {...mark("travelled_on")}
            className={cn("h-11 rounded-[10px]", marked)}
          />
          {problem("travelled_on")}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="wait_minutes">{f.wait}</Label>
          {/* Not type="number": that one hides what was typed when it is not a number, Arabic digits included. */}
          <Input
            id="wait_minutes"
            name="wait_minutes"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={values.wait_minutes}
            onChange={(e) => set("wait_minutes", e.target.value)}
            {...mark("wait_minutes")}
            className={cn("h-11 rounded-[10px]", marked)}
          />
          {problem("wait_minutes")}
        </div>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-[13.5px] font-semibold">{f.passport}</legend>
        <input type="hidden" name="passport" value={passport} />
        <ToggleGroup type="single" value={passport} onValueChange={(v) => v && setPassport(v as Passport)} className="grid grid-cols-3 gap-2">
          {PASSPORTS.map((p) => (
            <ToggleGroupItem
              key={p}
              value={p}
              className="h-11 rounded-[10px] border-0 bg-muted text-sm font-medium data-[state=on]:bg-foreground data-[state=on]:text-background"
            >
              {f.passports[p]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="note">{f.note}</Label>
        <Textarea
          id="note"
          name="note"
          required
          maxLength={NOTE_MAX}
          rows={4}
          value={values.note}
          onChange={(e) => set("note", e.target.value)}
          {...mark("note")}
          className={cn("rounded-[10px] text-base leading-relaxed", marked)}
        />
        {problem("note")}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="contact">{f.contact}</Label>
        <Input
          id="contact"
          name="contact"
          type="text"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          maxLength={CONTACT_MAX}
          value={values.contact}
          onChange={(e) => set("contact", e.target.value)}
          {...mark("contact")}
          className={cn("h-11 rounded-[10px]", marked)}
        />
        {problem("contact")}
      </div>

      <div className="flex flex-col gap-2">
        <div
          className={cn(
            "flex items-start gap-3 text-[13px] leading-relaxed text-muted-foreground",
            problems.consent && "-m-2.5 mb-0 rounded-[10px] p-2.5 ring-2 ring-destructive",
          )}
        >
          <input
            id="consent"
            name="consent"
            type="checkbox"
            required
            checked={values.consent}
            onChange={(e) => set("consent", e.target.checked)}
            {...mark("consent")}
            className="mt-0.5 size-6 shrink-0 accent-primary"
          />
          <Label htmlFor="consent" className="font-normal leading-relaxed">
            {f.consent}
          </Label>
        </div>
        {problem("consent")}
      </div>

      {errorText && (
        <Alert variant="destructive">
          <AlertDescription>{errorText}</AlertDescription>
        </Alert>
      )}

      <Button type="submit" size="lg" disabled={pending} className="h-13 rounded-xl text-[15.5px] shadow-none">
        {pending ? f.sending : f.submit}
      </Button>
    </form>
  )
}
