# columns-feature

Custom **columns** block. Purpose: Heading and copy (optional CTA) beside a wider illustration.

## Authoring (Document Authoring)

Model: `standalone`

Single block table. Content: one row per feature: a text cell (heading, copy, optional link) and a media cell (image, SVG or video); cell order is free.

A media cell holding only a `.json` URL (link or text) is played as a Lottie animation: lottie-web (`lottie_light`, jsDelivr) loads when the block nears the viewport. As on the source (`.solutionLottie[data-lottie-loop]`), the animation loops with a pause/play button and pauses while off screen; ad-product rows (see below) play once, without a button, the first time half of the animation is in view. With `prefers-reduced-motion` the last frame is shown without the button. If the player or the JSON fails to load, the media cell is removed and the copy stands alone. The URL text is never shown.

Row looks are detected from the content (no option needed):

- Photo media cell: copy (5/12) beside the photo (7/12) on a chamfered gradient panel, over a dot grid. Consecutive photo-row blocks in a section (the advertisers role list) get the 86px display heading and the narrow 2-line CTA.

Stacked hero scene: when the first section holds only a `hero-page` block and the next blocks are photo-row `columns-feature` blocks (one per block wrapper, any number of sections), the hero and those rows are stacked in one place and pinned while the scroll swaps them (source `.sitePageContainer`: advertisers roles, capabilities teaser). See `scripts/scenes/stacked-pin.js`. Content after the run (any other block or default content) follows in normal flow. With `prefers-reduced-motion` the rows stay in normal flow.
- Lottie media cell with a list in the copy (ad-product rows): two equal columns in authored cell order, 86px heading, first paragraph as a 30px sub-heading, en-dash list; the animation plays once when half visible.

A paragraph holding only a plain link renders as the primary CTA. A missing word space next to a heading's emphasis (`Media<em>Agencies</em>`) is restored.

## Supported variations

| Variation | Option class |
| --- | --- |
| Image Left Boxed | `image-left-boxed` |

## Universal Editor fields

N/A (Document Authoring project)
