import Image from "next/image"
import { Star } from "lucide-react"
import { AdSlides } from "@/components/ad-slides"
import { getI18n } from "@/lib/i18n"
import type { Locale } from "@/lib/types"
import type { Messages } from "@/messages"

/** What the ads offer. Each page picks the one its reader is most likely to need, and that one comes first. */
export type Offer = "flights" | "taxi"

const OFFERS: readonly Offer[] = ["flights", "taxi"]

/** The agency's WhatsApp, the same number as on homs-reisen.de. */
const WHATSAPP = "https://wa.me/491629171309"

// `focus` keeps the subject in view when the photo is cropped to the narrow side of a wide banner.
const PHOTOS: Record<Offer, { width: number; height: number; focus: string }> = {
  flights: { width: 1080, height: 540, focus: "50% 50%" },
  taxi: { width: 1080, height: 481, focus: "22% 50%" },
}

/**
 * The ads for Homs Reisen, side by side to swipe between. Each is the site's own road sign (see signClass and the default Button), painted in the colours of
 * the agency's logo. Blue plate with the white rule, orange button, lime tile. It belongs to the site by its shape and
 * is told apart from the green signs by its colour, its photo and the word "Ad". It opens a WhatsApp chat with the
 * agency, with a message for that service already typed. The colours are the agency's, not the
 * site's, so they stay the same in the dark.
 *
 * The layout answers to the width it is given, not to the screen: photo on top in a phone column, beside the text
 * from 28rem up.
 */
export function HomsReisen({ offer, locale }: { offer: Offer; locale: Locale }) {
  const { m } = getI18n(locale)
  const offers = [offer, ...OFFERS.filter((o) => o !== offer)]
  return (
    <aside aria-label={`${m.homs.label}: ${m.homs.name}`} className="@container">
      <AdSlides names={offers.map((o) => m.homs[o].name)}>
        {offers.map((o) => (
          <Ad key={o} offer={o} m={m} />
        ))}
      </AdSlides>
    </aside>
  )
}

function Ad({ offer, m }: { offer: Offer; m: Messages }) {
  const { width, height, focus } = PHOTOS[offer]
  const copy = m.homs[offer]
  return (
    <a
      href={`${WHATSAPP}?text=${encodeURIComponent(copy.message)}`}
      target="_blank"
      data-ad={offer}
      rel="sponsored noopener"
      className="group grid h-full grid-rows-[auto_1fr] rounded-[10px] bg-[#005aaa] p-3 text-white shadow-[inset_0_0_0_4px_#005aaa,inset_0_0_0_6px_#fff] outline-offset-2 focus-visible:outline-3 focus-visible:outline-ring @md:grid-cols-[minmax(0,1fr)_40%] @md:grid-rows-1"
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

      <span className="flex min-w-0 flex-col justify-center px-2 pt-3.5 pb-2 @md:py-4 @md:ps-3 @md:pe-5">
        <span className="flex items-center justify-between gap-3">
          <Image src="/homs-reisen/logo.svg" alt={m.homs.name} width={431} height={104} unoptimized loading="lazy" className="h-8 w-auto" />
          <span className="flex items-center gap-1 text-sm">
            <Star className="size-3.5 shrink-0 fill-current" aria-hidden="true" />
            <b className="font-bold">{m.homs.rating}</b> {m.homs.ratedOn}
          </span>
        </span>
        <span className="mt-3.5 text-[21px] leading-snug font-bold text-balance">{copy.title}</span>
        <span className="mt-3 flex items-center gap-2.5 text-[14.5px] font-bold">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#92af2a] text-[#01203f]">
            {/* The WhatsApp logo, from Simple Icons (CC0). */}
            <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" role="img" aria-label={m.homs.whatsapp}>
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
            </svg>
          </span>
          {m.homs.reply}
        </span>
        <span className="mt-3.5 inline-flex h-12 items-center justify-center rounded-lg bg-[#e0871a] px-8 text-base font-bold text-[#01203f] shadow-[inset_0_0_0_3px_#e0871a,inset_0_0_0_4.5px_#01203f] transition-transform duration-150 ease-out group-active:scale-[0.97] @md:self-start">
          {copy.cta}
        </span>
      </span>
    </a>
  )
}
