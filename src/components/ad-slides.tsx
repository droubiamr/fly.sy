"use client"

import { Children, useEffect, useRef, useState, type ReactNode } from "react"
import { cn } from "@/lib/utils"

/** How long each ad stays before the next one slides in. */
const STAY = 6000

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches

/** Measured from the first slide, so it holds in both directions: in Arabic the offsets are negative, as is scrollLeft. */
function offset(track: HTMLElement, i: number) {
  const slides = track.children as HTMLCollectionOf<HTMLElement>
  return slides[i].offsetLeft - slides[0].offsetLeft
}

const show = (track: HTMLElement, i: number) => track.scrollTo({ left: offset(track, i), behavior: calm() ? "auto" : "smooth" })

/**
 * Ads side by side, one in view at a time. The browser does the swiping (scroll snap), so it works before this script
 * has loaded; the dots are for a mouse. While on screen it goes round once by itself and then rests on the first ad. A
 * touch, a click or the keyboard stops that for good, so nothing moves away under a finger, and it never starts for
 * someone who asked for less motion.
 */
export function AdSlides({ names, children }: { names: string[]; children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null)
  const stop = useRef(() => {})
  const [active, setActive] = useState(0)

  useEffect(() => {
    const el = track.current
    if (!el) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let next = 1
    let hovered = false
    let onScreen = false
    let done = calm()

    const wait = () => {
      clearTimeout(timer)
      if (done || hovered || !onScreen) return
      timer = setTimeout(() => {
        if (document.visibilityState === "visible") {
          show(el, next % el.children.length)
          done = next++ >= el.children.length
        }
        wait()
      }, STAY)
    }
    const watch = new IntersectionObserver(
      ([e]) => {
        onScreen = e.isIntersecting
        // The next photo is loaded before it slides in.
        if (onScreen) for (const img of el.querySelectorAll("img")) img.loading = "eager"
        wait()
      },
      { threshold: 0.6 },
    )
    watch.observe(el)

    const end = () => {
      done = true
      clearTimeout(timer)
    }
    stop.current = end
    const enter = (e: PointerEvent) => {
      hovered = e.pointerType === "mouse"
      wait()
    }
    const leave = () => {
      hovered = false
      wait()
    }
    const off = new AbortController()
    const on = { signal: off.signal, passive: true }
    for (const name of ["pointerdown", "touchstart", "wheel", "focusin"]) el.addEventListener(name, end, on)
    el.addEventListener("pointerenter", enter, on)
    el.addEventListener("pointerleave", leave, on)
    return () => {
      off.abort()
      watch.disconnect()
      clearTimeout(timer)
    }
  }, [])

  const settle = () => {
    const el = track.current!
    const gaps = names.map((_, i) => Math.abs(offset(el, i) - el.scrollLeft))
    setActive(gaps.indexOf(Math.min(...gaps)))
  }

  return (
    <>
      {/* The padding leaves room for the focus ring, which the scrolling would cut off. */}
      <div
        ref={track}
        onScroll={settle}
        className="relative -m-1.5 flex snap-x snap-mandatory scroll-px-1.5 gap-4 overflow-x-auto overscroll-x-contain p-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {Children.map(children, (slide) => (
          <div className="w-full shrink-0 snap-start snap-always">{slide}</div>
        ))}
      </div>
      <div className="mt-1 -mb-3 flex justify-center">
        {names.map((name, i) => (
          <button
            key={name}
            type="button"
            aria-label={name}
            aria-current={i === active}
            onClick={() => {
              stop.current()
              show(track.current!, i)
            }}
            className="grid size-11 cursor-pointer place-items-center rounded-md outline-offset-[-4px] focus-visible:outline-3 focus-visible:outline-ring"
          >
            <span className={cn("h-2 rounded-full transition-[width,background-color] duration-200", i === active ? "w-6 bg-[#005aaa] dark:bg-[#5aa9ec]" : "w-2 bg-muted-foreground/50")} />
          </button>
        ))}
      </div>
    </>
  )
}
