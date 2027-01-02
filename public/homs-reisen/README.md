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
| We look for a fare, we help if something goes wrong | `/flights/`, and the Google reviews shown there |
| Saudi Arabia, Turkey, Egypt | The visas on sale on `/visas/`. The UAE was marked "currently unavailable" |
| Send your request in two minutes | The visa pages: "send the request, 1-2 minutes" |
| We check your papers and follow the request | The visa pages |
| Group trips from Germany with visa, flights, hotel, transfers | The Umrah trip pages, and the footer |
| We reply 24/7 | The agency's own promise. Its site still said "usually the same working day" |

Each button names what its page gives: the booking request form, the visas to apply for, the Umrah trips to book. If one of
those pages changes, change the ad too.
