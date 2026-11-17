# hero-page

Custom **hero** block. Purpose: Page-opening hero: eyebrow, large headline, optional intro copy and links, optional framed photo.

## Authoring (Document Authoring)

Model: `standalone`

Single block table. Content: one row: text cell (eyebrow paragraph, heading, paragraphs, optional paragraph of links) and an optional image cell.

## Supported variations

- `pinned` (optional): forces the pinned scroll scene described below on any page.

### Pinned home hero (source: `section.heroComponent` on Home.html)

The block becomes a 100vh scene pinned for 2600px of scroll (GSAP ScrollTrigger, scrub 5). Heading
lines reveal one after another, then the heading hands over to the intro paragraph, while a Lottie
(`lottie/BBYAds_Homepage_Hero_FullVideo*.json`) scrubs behind them.

It switches on when **all** of these hold:

1. the block has an `h1` and no image,
2. it is the first block of the page,
3. the page is not an article (`body.article`),
4. the page is the site root (`/`, `/index`, `/index.html`; `/content/index` in local preview)
   **or** the block has the `pinned` variant.

The `h1` is split into three line groups: authored line breaks win (extra lines join the third
group); otherwise the words are split evenly in three ("Data-driven advertising" / "for results" /
"beyond imagination."). Emphasis is kept. Paragraphs after the heading are the subcopy.
With `prefers-reduced-motion: reduce` (or if GSAP fails to load) everything is shown at once, with
no pin, over the Lottie's first frame.

The Lottie files are copies of the source's (they are not CORS-enabled). Their one AE expression
(a line whose ends follow two circles) is baked into keyframes, since lottie_light has no
expression support.

## Universal Editor fields

N/A (Document Authoring project)
