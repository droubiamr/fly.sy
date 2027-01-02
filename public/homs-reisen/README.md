# Homs Reisen ad

Used by `src/components/homs-reisen.tsx`; the swiping is in `src/components/ad-slides.tsx`.

| File | What | From |
|---|---|---|
| `logo.svg` | The agency's logo for dark surfaces | Homs Reisen |
| `flights.webp` | The Umayyad Mosque and the old city, Damascus | [Bernard Gagnon, Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Umayyad_Mosque,_Damascus.jpg), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), cropped and brightened. This file stays under the same licence. |
| `taxi.webp` | A white BYD Song Plus, photographed in Bukhara | [Nikolai Bulykin, Wikimedia Commons](https://commons.wikimedia.org/wiki/File:%D0%91%D1%83%D1%85%D0%B0%D1%80%D0%B0,_BYD_Song_Plus_%D0%BD%D0%B0_%D0%A0%D1%83%D1%88%D0%BD%D0%BE%D0%B8-%D0%9D%D0%B0%D0%BC%D0%B0%D0%B7%D0%B3%D0%BE%D1%85%D0%B5.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), cropped, number plates blanked. This file stays under the same licence. |

The credits are also on the About page (`m.about.photo`, `m.about.taxiPhoto`) and have to stay while the photos are used.

## What the words stand on

The words are in `src/messages/index.ts` under `homs`. Checked on homs-reisen.de on 2027-01-02:

| Claim | Where it comes from |
|---|---|
| 4.9 on Google | Google rating shown on every service page (214 reviews) |
| Beirut airport to Damascus for €75 per car | The agency's own price, given on 2027-01-02. If it changes, change the ad the same day |
| We reply 24/7 | The agency's own promise. Its site still said "usually the same working day" |

## Where a click goes

To the agency's WhatsApp (the number on homs-reisen.de), with a message for that service already typed: `message` under
`homs`. It names fly.sy, which is how the agency sees that a customer came from here.
