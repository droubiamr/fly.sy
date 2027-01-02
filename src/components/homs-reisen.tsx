import Image from "next/image"
import { MessageCircleMore, Star } from "lucide-react"
import { getI18n } from "@/lib/i18n"
import type { Locale } from "@/lib/types"

/** What the ad offers. Each page picks the one its reader is most likely to need. */
export type Offer = "flights" | "visa" | "umrah"

const SITE = "https://homs-reisen.de"

// The agency's site is in Arabic (at the root) and German (under /de), with no English, so English readers get the
// German pages. `focus` keeps the subject in view when the photo is cropped to the narrow side of a wide banner.
const OFFERS: Record<Offer, { path: Record<Locale, string>; width: number; height: number; focus: string }> = {
  flights: { path: { ar: "/flights/", en: "/de/flugtickets/" }, width: 1080, height: 540, focus: "50% 50%" },
  visa: { path: { ar: "/visas/", en: "/de/visa/" }, width: 640, height: 320, focus: "95% 50%" },
  umrah: { path: { ar: "/umrah/", en: "/de/umra/" }, width: 1080, height: 540, focus: "30% 50%" },
}

/**
 * The ad for Homs Reisen: the site's own road sign (see signClass and the default Button), painted in the colours of
 * the agency's logo. Blue plate with the white rule, orange button, lime tile. It belongs to the site by its shape and
 * is told apart from the green signs by its colour, its photo and the word "Ad". The colours are the agency's, not the
 * site's, so they stay the same in the dark. One link, no script, and the photo loads only when it is near the screen.
 *
 * The layout answers to the width it is given, not to the screen: photo on top in a phone column, beside the text
 * from 28rem up.
 */
export function HomsReisen({ offer, locale }: { offer: Offer; locale: Locale }) {
  const { m } = getI18n(locale)
  const { path, width, height, focus } = OFFERS[offer]
  const copy = m.homs[offer]
  return (
    <aside aria-label={`${m.homs.label}: ${m.homs.name}`} className="@container">
      <a
        href={`${SITE}${path[locale]}?utm_source=fly.sy&utm_medium=banner&utm_campaign=${offer}`}
        target="_blank"
        rel="sponsored noopener"
        className="group grid rounded-[10px] bg-[#005aaa] p-3 text-white shadow-[inset_0_0_0_4px_#005aaa,inset_0_0_0_6px_#fff] outline-offset-2 focus-visible:outline-3 focus-visible:outline-ring @md:grid-cols-[minmax(0,1fr)_40%]"
      >
        <span className="relative block h-36 overflow-hidden rounded-md @md:order-2 @md:h-auto">
          <Image
            src={`/homs-reisen/${offer}.webp`}
            alt={copy.alt}
            width={width}
            height={height}
            unoptimized
            loading="lazy"
            style={{ objectPosition: focus }}
            className="absolute inset-0 size-full object-cover"
          />
          <span className="absolute end-2 top-2 rounded-md bg-white px-2 py-0.5 text-xs font-bold text-[#005aaa]">{m.homs.label}</span>
        </span>

        <span className="flex min-w-0 flex-col px-2 pt-3.5 pb-2 @md:py-3 @md:ps-3 @md:pe-5">
          <span className="flex items-center justify-between gap-3">
            <Image src="/homs-reisen/logo.svg" alt={m.homs.name} width={431} height={104} unoptimized loading="lazy" className="h-8 w-auto" />
            <span className="grid justify-items-end text-end leading-tight">
              <span className="flex items-center gap-1 text-sm font-bold">
                <Star className="size-3.5 shrink-0 fill-current" aria-hidden="true" />
                {m.homs.rating}
              </span>
              <span className="text-xs">{m.homs.reviews}</span>
            </span>
          </span>
          <span className="mt-3.5 text-[21px] leading-snug font-bold text-balance">{copy.title}</span>
          <span className="mt-1.5 text-sm leading-relaxed text-pretty">{copy.text}</span>
          <span className="mt-3 flex items-center gap-2.5 text-[14.5px] font-bold">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#92af2a] text-[#01203f]" aria-hidden="true">
              <MessageCircleMore className="size-5" strokeWidth={2.2} />
            </span>
            {m.homs.reply}
          </span>
          <span className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="inline-flex h-12 grow items-center justify-center rounded-lg bg-[#e0871a] px-6 text-base font-bold text-[#01203f] shadow-[inset_0_0_0_3px_#e0871a,inset_0_0_0_4.5px_#01203f] transition-transform duration-150 ease-out group-active:scale-[0.97] @md:grow-0">
              {copy.cta}
            </span>
            <span dir="ltr" className="text-[13px] font-medium underline-offset-4 group-hover:underline">
              homs-reisen.de
            </span>
          </span>
        </span>
      </a>
    </aside>
  )
}
