# Homs Reisen ad

Used by `src/components/homs-reisen.tsx`.

| File | What | From |
|---|---|---|
| `logo.svg` | The agency's logo for dark surfaces | Homs Reisen |
| `umrah.webp` | The Prophet's Mosque, Madinah | Homs Reisen's own website photos |
| `visa.webp` | A passport and a visa | Homs Reisen's own website photos |
| `flights.webp` | The Umayyad Mosque and the old city, Damascus | [Bernard Gagnon, Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Umayyad_Mosque,_Damascus.jpg), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), cropped and brightened. This file stays under the same licence. |

The credit for `flights.webp` is also on the About page (`m.about.photo`) and has to stay while the photo is used.

## What the words stand on

The words are in `src/messages/index.ts` under `homs`. Checked on homs-reisen.de on 2027-01-02:

| Claim | Where it comes from |
|---|---|
| 4.9, over 200 reviews | Google rating shown on every service page (214 reviews) |
| "I thought: that's it, the ticket is gone", and the compensation | A Google review shown on `/flights/`, quoted without the name |
| We compare fares | `/flights/` |
| Saudi Arabia, Turkey, Egypt | The visas on sale on `/visas/`. The UAE was marked "currently unavailable" |
| Send your request in two minutes | The visa pages: "send the request, 1-2 minutes" |
| We check your papers and follow the request | The visa pages |
| Over 3,300 visas | `/visas/` |
| Visa, flights, hotel, transfers from Germany | "The programme includes" on the Umrah trip pages |
| Over 5,800 served since 2018 | `/umrah/` |
| We reply 24/7 | The agency's own promise. Its site still said "usually the same working day" |

Each button names what its page gives: a fare request form, the list of visas, the list of Umrah dates. If one of
those pages changes, change the ad too.
