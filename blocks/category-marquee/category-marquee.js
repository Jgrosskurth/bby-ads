import { loadMotion, prefersReducedMotion } from '../../scripts/motion.js';

/**
 * Split a cell into marquee terms: list items, paragraphs, or comma-separated text.
 * A term fully wrapped in <em>/<strong> is highlighted.
 */
function termsFrom(cell) {
  const items = [...cell.querySelectorAll('li')];
  const sources = items.length ? items : [...cell.querySelectorAll('p')];
  if (!sources.length) sources.push(cell);
  const terms = [];
  sources.forEach((el) => {
    const emph = el.querySelector('em, strong');
    const highlighted = !!emph && emph.textContent.trim() === el.textContent.trim();
    el.textContent.split(',').map((t) => t.trim()).filter(Boolean)
      .forEach((text) => terms.push({ text, highlighted }));
  });
  return terms;
}

/**
 * One line of words, as on the source: plain words are text, highlighted words are spans.
 * Without authored emphasis, every second word is highlighted.
 */
function buildLine(terms) {
  const line = document.createElement('p');
  line.className = 'category-marquee-line';
  const anyHighlighted = terms.some((t) => t.highlighted);
  terms.forEach((t, i) => {
    if (i) line.append(' ');
    const highlighted = anyHighlighted ? t.highlighted : i % 2 === 1;
    if (highlighted) {
      const span = document.createElement('span');
      span.className = 'category-marquee-term is-highlighted';
      span.textContent = t.text;
      line.append(span);
    } else {
      line.append(t.text);
    }
  });
  return line;
}

/**
 * Source scroll scene (bestbuyads.com .audienceDetailComponent, GSAP ScrollTrigger on the whole
 * section, same code on /capabilities/audiences and /tech-audiences): from section top at
 * viewport bottom to section bottom at viewport top, even lines x 0 -> -14% and odd lines
 * 0 -> +14% of their width (>= 768px, scrub 2), or +-20% (<= 767px, scrub 5), ease power2.inOut.
 * The source also starts a 0.5s tween to +-40% when the section first enters, but it fires while
 * the lines are still below the fold and the first scrub update snaps them back to the scroll
 * value, so it never shows; it is not reproduced.
 * @param {Element} block
 * @param {Element[]} lines
 */
async function animate(block, lines) {
  const { gsap } = await loadMotion();
  const trigger = block.closest('.section') || block;
  gsap.matchMedia().add({
    desktop: '(min-width: 768px)',
    motion: '(prefers-reduced-motion: no-preference)',
  }, ({ conditions }) => {
    if (!conditions.motion) return;
    const distance = conditions.desktop ? 14 : 20;
    const timeline = gsap.timeline({
      scrollTrigger: {
        trigger,
        start: 'top bottom',
        end: 'bottom top',
        scrub: conditions.desktop ? 2 : 5,
        // refresh after pinned scenes higher up the page so their spacing is counted
        refreshPriority: -1,
      },
    });
    lines.forEach((line, i) => {
      timeline.to(line, {
        x: `${i % 2 === 0 ? -distance : distance}%`,
        ease: 'power2.inOut',
        duration: 1,
      }, 0);
    });
  });
}

/**
 * Category marquee: optional intro (heading + text) followed by one or more
 * lines of large category words that move horizontally on scroll.
 * Cells containing a heading form the intro; every other cell is a line.
 * @param {Element} block
 */
export default function decorate(block) {
  const intro = document.createElement('div');
  intro.className = 'category-marquee-intro';
  const lines = [];

  [...block.children].forEach((row) => {
    [...row.children].forEach((cell) => {
      if (!cell.textContent.trim()) return;
      if (cell.querySelector('h1, h2, h3, h4, h5, h6')) {
        while (cell.firstChild) intro.append(cell.firstChild);
        return;
      }
      const terms = termsFrom(cell);
      if (terms.length) lines.push(terms);
    });
  });

  const children = [];
  if (intro.textContent.trim()) children.push(intro);
  if (lines.length) {
    const marquee = document.createElement('div');
    marquee.className = 'category-marquee-lines';
    lines.forEach((terms) => marquee.append(buildLine(terms)));
    children.push(marquee);
    if (!prefersReducedMotion()) animate(block, [...marquee.children]);
  }
  block.replaceChildren(...children);
}
