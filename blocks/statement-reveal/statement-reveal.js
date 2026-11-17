const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/**
 * Wrap every word of the text nodes under `root` in a span, keeping inline
 * markup (links, emphasis) intact. Returns the created spans in reading order.
 */
function wrapWords(root) {
  const words = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);
  textNodes.forEach((node) => {
    if (!node.textContent.trim()) return;
    const frag = document.createDocumentFragment();
    node.textContent.split(/(\s+)/).forEach((part) => {
      if (!part) return;
      if (/^\s+$/.test(part)) {
        frag.append(part);
        return;
      }
      const span = document.createElement('span');
      span.className = 'statement-reveal-word';
      span.textContent = part;
      words.push(span);
      frag.append(span);
    });
    node.replaceWith(frag);
  });
  return words;
}

/**
 * Statement reveal: large statement text whose words fill in as the block
 * scrolls through the viewport. The first row is the statement; an optional
 * last row (when there are two or more rows) is the attribution, shown static.
 * @param {Element} block
 */
export default function decorate(block) {
  const rows = [...block.querySelectorAll(':scope > div')];
  const attributionRow = rows.length > 1 ? rows.pop() : null;

  const statement = document.createElement('div');
  statement.className = 'statement-reveal-text';
  rows.forEach((row) => {
    [...row.children].forEach((cell) => {
      while (cell.firstChild) statement.append(cell.firstChild);
    });
  });
  if (!statement.textContent.trim()) {
    block.replaceChildren();
    return;
  }

  let attribution = null;
  if (attributionRow && attributionRow.textContent.trim()) {
    attribution = document.createElement('div');
    attribution.className = 'statement-reveal-attribution';
    [...attributionRow.children].forEach((cell) => {
      while (cell.firstChild) attribution.append(cell.firstChild);
    });
  }

  // keep a plain-text copy for assistive tech; the animated words are decorative
  const label = statement.textContent.replace(/\s+/g, ' ').trim();
  block.replaceChildren(statement);
  if (attribution) block.append(attribution);
  const words = wrapWords(statement);

  if (prefersReducedMotion.matches || !words.length) {
    block.classList.add('is-revealed');
    return;
  }
  statement.setAttribute('aria-label', label);
  statement.setAttribute('role', 'text');

  let ticking = false;
  let lastCount = -1;
  const update = () => {
    ticking = false;
    const rect = block.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    // 0 when the block top enters at 85% of the viewport, 1 when it reaches 35%
    const start = vh * 0.85;
    const end = vh * 0.35;
    const progress = Math.min(1, Math.max(0, (start - rect.top) / (start - end)));
    const count = Math.round(progress * words.length);
    if (count === lastCount) return;
    lastCount = count;
    words.forEach((w, i) => w.classList.toggle('is-filled', i < count));
  };
  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(update);
    }
  };

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll, { passive: true });
        onScroll();
      } else {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
        update();
      }
    });
  });
  observer.observe(block);
  block.classList.add('is-animated');
}
