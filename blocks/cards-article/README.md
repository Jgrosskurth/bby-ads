# cards-article

Custom **cards** block. Purpose: Row of article teasers: image, headline, optional text, linking to the article.

## Authoring (Document Authoring)

Model: `standalone`

Single block table. Content: one row per card: image cell (optional) and a body cell with headline, optional text and link.

Layout follows the content:

- 1-3 cards: one row (equal columns on desktop, horizontal scroll-snap slider below 900px).
- 4+ cards: listing grid (3 / 2 / 1 columns; linked titles drop to 18px on desktop, as on /insights).
- A card with an image and no heading is a logo card (45px-high contained logo, optional caption).
- A card with a single link is fully clickable (image zoom + purple title on hover).

Motion (source `.fadeUp`, skipped with reduced motion): 1-3 cards rise in with a 75ms stagger when 10% of the section is visible and reset when it leaves; a linked listing grid fades each card up once; an unlinked profile grid (speakers) fades each image up and replays.

## Supported variations

| Variation | Option class |
| --- | --- |
| No Images | `no-images` |

## Universal Editor fields

N/A (Document Authoring project)
