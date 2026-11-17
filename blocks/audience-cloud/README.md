# audience-cloud

Custom **custom** block. Purpose: Photo beside an animated circular cloud of audience-segment words.

## Authoring (Document Authoring)

Model: `standalone`

Single block table. Content: one cell with the photo; one cell with the audience terms as a list or comma-separated text (italic/bold terms are highlighted).

## Motion

Motion (GSAP ScrollTrigger via `scripts/motion.js`, source timings): the photo rises 50% -> 0 and the word rows drift +-7% in alternating directions as the block scrolls through, both with a 5s scrub lag. Static under `prefers-reduced-motion`.

## Supported variations

No variations.

## Universal Editor fields

N/A (Document Authoring project)
