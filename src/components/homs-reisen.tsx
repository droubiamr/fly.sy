import Image from "next/image"
import { MessageCircleMore, Star } from "lucide-react"
import { getI18n } from "@/lib/i18n"
import type { Locale } from "@/lib/types"

/** What the ad offers. Each page picks the one its reader is most likely to need. */
export type Offer = "flights" | "visa" | "umrah"

const SITE = "https://homs-reisen.de"

// The agency's site is in Arabic (at the root) and German (under /de), with no English, so English readers get the
// German pages. `focus` keeps the subject in view when the photo is cropped to the narrow stub of a wide banner.
const OFFERS: Record<Offer, { path: Record<Locale, string>; width: number; height: number; focus: string }> = {
  flights: { path: { ar: "/flights/", en: "/de/flugtickets/" }, width: 1080, height: 540, focus: "50% 50%" },
  visa: { path: { ar: "/visas/", en: "/de/visa/" }, width: 640, height: 320, focus: "95% 50%" },
  umrah: { path: { ar: "/umrah/", en: "/de/umra/" }, width: 1080, height: 540, focus: "30% 50%" },
}

/**
 * The ad for Homs Reisen, shaped like a boarding pass: the photo is the stub, torn off along the dotted line. It
 * wears the agency's own navy and orange, and the word "Ad", so it is never read as one of the site's green signs
 * or as sourced information. One link, no script, and the photo loads only when it is near the screen.
 *
 * The layout answers to the width it is given, not to the screen: stub on top in a phone column, beside the text
 * from 28rem up. The notches are circles in the page's ground colour, so it belongs on `bg-background`.
 */
export function HomsReisen({ offer, locale }: { offer: Offer; locale: Locale }) {
  const { m } = getI18n(locale)
  const { path, width, height, focus } = OFFERS[offer]
  const copy = m.homs[offer]
  const notch = "absolute z-10 size-5 rounded-full bg-background"
  return (
    <aside aria-label={`${m.homs.label}: ${m.homs.name}`} className="@container">
      <a
        href={`${SITE}${path[locale]}?utm_source=fly.sy&utm_medium=banner&utm_campaign=${offer}`}
        target="_blank"
        rel="sponsored noopener"
        className="group relative grid overflow-hidden rounded-2xl bg-[#012e5d] text-white outline-offset-2 transition-opacity duration-100 ease-out focus-visible:outline-3 focus-visible:outline-ring active:opacity-90 @md:grid-cols-[minmax(0,1fr)_38%]"
      >
        <span className="relative block h-32 overflow-hidden @md:order-2 @md:h-auto">
          <Image
            src={`/homs-reisen/${offer}.webp`}
            alt={copy.alt}
            width={width}
            height={height}
            unoptimized
            loading="lazy"
            style={{ objectPosition: focus }}
            className="absolute inset-0 size-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
          />
          <span className="absolute end-3 top-3 rounded-md bg-[#012e5d] px-2 py-0.5 text-[11px] font-semibold">{m.homs.label}</span>
        </span>

        {/* The tear line: across the pass on a phone, down it on a wide one. */}
        <span aria-hidden="true" className="absolute inset-x-0 top-32 @md:inset-x-auto @md:inset-y-0 @md:end-[38%]">
          <span className="absolute inset-x-4 -top-px border-t-2 border-dotted border-white @md:inset-x-auto @md:inset-y-4 @md:end-[-1px] @md:border-s-2 @md:border-t-0" />
          <span className={`${notch} -start-2.5 -top-2.5 @md:start-auto @md:-end-2.5`} />
          <span className={`${notch} -end-2.5 -top-2.5 @md:top-auto @md:-bottom-2.5`} />
        </span>

        <span className="flex min-w-0 flex-col items-start px-5 py-4 @md:py-6 @md:pe-7">
          <span className="flex w-full items-center justify-between gap-3">
            <Image src="/homs-reisen/logo.svg" alt={m.homs.name} width={431} height={104} unoptimized loading="lazy" className="h-8 w-auto" />
            <span className="grid justify-items-end text-end leading-tight">
              <span className="flex items-center gap-1 text-[14px] font-bold">
                <Star className="size-3.5 shrink-0 fill-[#ffc069] text-[#ffc069]" aria-hidden="true" />
                {m.homs.rating}
              </span>
              <span className="text-[11.5px] text-white/85">{m.homs.reviews}</span>
            </span>
          </span>
          <span className="mt-3 text-[21px] leading-snug font-bold text-balance">{copy.title}</span>
          <span className="mt-1.5 text-[13.5px] leading-relaxed text-pretty text-white/85">{copy.text}</span>
          <span className="mt-3 flex items-center gap-2 text-[14.5px] font-bold text-[#ffc069]">
            <MessageCircleMore className="size-[18px] shrink-0" strokeWidth={2.4} aria-hidden="true" />
            {m.homs.reply}
          </span>
          <span className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="inline-flex h-11 items-center rounded-lg bg-[#e0871a] px-5 text-[15px] font-bold text-[#01203f] transition-colors duration-100 ease-out group-hover:bg-[#f09a30]">
              {copy.cta}
            </span>
            <span dir="ltr" className="text-[13px] font-medium text-white/85">
              homs-reisen.de
            </span>
          </span>
        </span>
      </a>
    </aside>
  )
}
