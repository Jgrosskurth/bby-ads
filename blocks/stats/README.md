# stats

Custom **custom** block. Purpose: Large animated statistics with captions, optionally beside or below an intro.

## Authoring (Document Authoring)

Model: `standalone`

Single block table. Content: optional intro row (heading and copy); one row per stat: figure (e.g. 200M+), caption, optional chart image.

## Supported variations

| Variation | Option class |
| --- | --- |
| Row | `row` |
| Heading Above | `heading-above` |
| Heading Above Staggered | `heading-above-staggered` |

## Motion

- Figures are static text (no count-up), as on the source.
- Pinned sequence (source `.statComponent`, GSAP ScrollTrigger, scrub 5): `heading-above-staggered`, and the default look with intro CTAs and 4+ figures (home). The last (up to) three figures form the bottom group, the others are headline figures that swap in place; pin length 650px per headline figure plus 650px. Lotties in `lottie/` (`Home_DataMorph_ALL.json` with several headline figures, `DataMorph_Alt.json` with one).
- Default look with a single figure: `lottie/DataMorph_Alt.json` plays once when the stat comes into view; the CSS bar chart is the fallback.
- Reduced motion: static layouts, no pin, no Lottie.

## Universal Editor fields

N/A (Document Authoring project)
