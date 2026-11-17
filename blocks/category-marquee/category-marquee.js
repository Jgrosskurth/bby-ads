const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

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
function buildLine(terms, index) {
  const line = document.createElement('p');
  line.className = 'category-marquee-line';
  if (index % 2 === 1) line.classList.add('is-reverse');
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
 * Scroll-linked motion: lines slide in alternating directions as the block
 * passes through the viewport. Offset is 0 when the block top meets the viewport top.
 */
function animate(block) {
  let frame = 0;
  const update = () => {
    frame = 0;
    const { top } = block.getBoundingClientRect();
    const offset = Math.max(-1.5, Math.min(1.5, top / window.innerHeight));
    block.style.setProperty('--category-marquee-offset', offset.toFixed(4));
  };
  const onScroll = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !reduceMotion.matches) {
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll, { passive: true });
      update();
    } else {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    }
  });
  observer.observe(block);
  reduceMotion.addEventListener('change', () => {
    if (reduceMotion.matches) block.style.removeProperty('--category-marquee-offset');
    else update();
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
    lines.forEach((terms, i) => marquee.append(buildLine(terms, i)));
    children.push(marquee);
  }
  block.replaceChildren(...children);
  if (lines.length) animate(block);
}
