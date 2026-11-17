# category-marquee

Custom **custom** block. Purpose: Intro copy above horizontally scrolling lines of large category words.

## Authoring (Document Authoring)

Model: `standalone`

Single block table. Content: first row: heading and short paragraph; each further row: one marquee line of categories as a list or comma-separated text.

## Motion

Motion (GSAP ScrollTrigger via `scripts/motion.js`, source timings): lines slide +-14% (>= 768px, scrub 2) or +-20% (<= 767px, scrub 5) in alternating directions, power2.inOut, while the section crosses the viewport. Static under `prefers-reduced-motion`.

## Supported variations

No variations.

## Universal Editor fields

N/A (Document Authoring project)
