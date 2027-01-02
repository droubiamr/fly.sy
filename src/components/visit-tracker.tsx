"use client"

import { useEffect, useRef } from "react"
import { usePathname } from "next/navigation"
import { useReportWebVitals } from "next/web-vitals"
import {
  flush,
  noteActivity,
  noteAd,
  noteScroll,
  noteVital,
  pauseView,
  startView,
  trackEvent,
  trackLink,
  type Nav,
} from "@/lib/beacon"

const reportVital = (metric: { name: string; value: number }) => noteVital(metric.name, metric.value)

/**
 * Counts one page view per page someone actually sees, and what happens on it (see lib/beacon.ts). A tab opened in
 * the background counts when it is first looked at; a page brought back by the Back button counts again.
 * Renders nothing, loads nothing from a third party, and never throws into the page.
 */
export function VisitTracker({ missing = false }: { missing?: boolean }) {
  const pathname = usePathname()
  const last = useRef<string | null>(null)
  useReportWebVitals(reportVital)

  useEffect(() => {
    const loaded = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type
    const nav: Nav =
      last.current !== null ? "app" : loaded === "reload" ? "reload" : loaded === "back_forward" ? "back" : "load"
    const begin = () => {
      if (document.visibilityState !== "visible") return
      document.removeEventListener("visibilitychange", begin)
      // Dev mode runs effects twice; one view per path change is the rule.
      if (last.current === pathname) return
      if (last.current !== null) flush()
      last.current = pathname
      startView(pathname, nav, missing)
    }
    begin()
    if (last.current !== pathname) document.addEventListener("visibilitychange", begin)

    // An ad counts as seen once half of it has been on screen for a second.
    const timers = new Map<Element, ReturnType<typeof setTimeout>>()
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          clearTimeout(timers.get(e.target))
          if (e.isIntersecting) timers.set(e.target, setTimeout(() => noteAd((e.target as HTMLElement).dataset.ad ?? ""), 1000))
        }
      },
      { threshold: 0.5 },
    )
    for (const ad of document.querySelectorAll("a[data-ad]")) seen.observe(ad)
    return () => {
      document.removeEventListener("visibilitychange", begin)
      seen.disconnect()
      for (const t of timers.values()) clearTimeout(t)
    }
  }, [pathname, missing])

  useEffect(() => {
    const onVisibility = () => (document.visibilityState === "hidden" ? pauseView() : noteActivity())
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted && last.current !== null) startView(last.current, "back", missing)
    }
    const onScroll = () => {
      noteActivity()
      noteScroll()
    }
    const onClick = (e: MouseEvent) => {
      // auxclick also fires for the right button, which opens a menu and not the link.
      if (e.type === "auxclick" && e.button !== 1) return
      const a = (e.target as Element | null)?.closest?.("a[href]")
      if (a instanceof HTMLAnchorElement) trackLink(a)
    }
    const onError = (e: ErrorEvent) => trackEvent("error", e.message || "Script error")
    const onRejection = (e: PromiseRejectionEvent) => trackEvent("error", String(e.reason?.message ?? e.reason))

    const passive = { passive: true }
    // On window and in the bubble phase, so the web-vitals listeners on the document have reported first.
    window.addEventListener("visibilitychange", onVisibility)
    window.addEventListener("pagehide", pauseView)
    window.addEventListener("pageshow", onShow)
    window.addEventListener("scroll", onScroll, passive)
    for (const t of ["pointerdown", "pointermove", "keydown"]) window.addEventListener(t, noteActivity, passive)
    document.addEventListener("click", onClick, true)
    document.addEventListener("auxclick", onClick, true)
    window.addEventListener("error", onError)
    window.addEventListener("unhandledrejection", onRejection)
    return () => {
      window.removeEventListener("visibilitychange", onVisibility)
      window.removeEventListener("pagehide", pauseView)
      window.removeEventListener("pageshow", onShow)
      window.removeEventListener("scroll", onScroll)
      for (const t of ["pointerdown", "pointermove", "keydown"]) window.removeEventListener(t, noteActivity)
      document.removeEventListener("click", onClick, true)
      document.removeEventListener("auxclick", onClick, true)
      window.removeEventListener("error", onError)
      window.removeEventListener("unhandledrejection", onRejection)
    }
  }, [missing])

  return null
}
