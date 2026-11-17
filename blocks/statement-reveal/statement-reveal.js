import { loadMotion, prefersReducedMotion } from '../../scripts/motion.js';

const BLOCK_TAGS = /^(P|H[1-6]|DIV|BLOCKQUOTE|UL|OL|LI)$/;

/**
 * Collect the statement's direct inline content (bare text, <em>, <a>…) into paragraphs so
 * every top-level child is a block that can be split into lines.
 * @param {Element} statement
 */
function normalizeParagraphs(statement) {
  let run = null;
  [...statement.childNodes].forEach((node) => {
    const isBlock = node.nodeType === Node.ELEMENT_NODE && BLOCK_TAGS.test(node.tagName);
    if (isBlock) {
      run = null;
      return;
    }
    if (!run) {
      if (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()) {
        node.remove();
        return;
      }
      run = document.createElement('p');
      node.before(run);
    }
    run.append(node);
  });
}

/**
 * Wrap every word under `root` in a span, keeping inline markup intact.
 * @param {Element} root
 * @returns {HTMLSpanElement[]} the word spans in reading order
 */
function wrapWords(root) {
  const words = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);
  let space = false;
  textNodes.forEach((node) => {
    const frag = document.createDocumentFragment();
    node.textContent.split(/(\s+)/).forEach((part) => {
      if (!part) return;
      if (/^\s+$/.test(part)) {
        space = true;
        frag.append(part);
        return;
      }
      const span = document.createElement('span');
      span.textContent = part;
      span.spaceBefore = space;
      space = false;
      words.push(span);
      frag.append(span);
    });
    node.replaceWith(frag);
  });
  return words;
}

/**
 * Split one paragraph into rendered lines (like GSAP SplitText type "lines"): words are
 * grouped by their offsetTop and re-nested in shallow copies of their inline ancestors.
 * @param {Element} para paragraph whose content is replaced by line spans
 * @param {Node[]} content pristine copy of the paragraph's child nodes
 * @returns {HTMLSpanElement[]} the line elements
 */
function splitParagraph(para, content) {
  para.replaceChildren(...content.map((node) => node.cloneNode(true)));
  const words = wrapWords(para);
  const lines = [];
  let line;
  let lineTop;
  let stack; // [{ orig, copy }] inline ancestors open on the current line

  const tops = words.map((word) => word.getBoundingClientRect().top);
  const target = () => (stack.length ? stack[stack.length - 1].copy : line);

  words.forEach((word, i) => {
    const newLine = !line || Math.abs(tops[i] - lineTop) > 2;
    if (newLine) {
      line = document.createElement('span');
      line.className = 'statement-reveal-line';
      lines.push(line);
      lineTop = tops[i];
      stack = [];
    }
    const chain = [];
    for (let el = word.parentElement; el && el !== para; el = el.parentElement) chain.unshift(el);
    let depth = 0;
    while (depth < stack.length && stack[depth].orig === chain[depth]) depth += 1;
    stack.length = depth;
    if (!newLine && word.spaceBefore) target().append(' ');
    chain.slice(depth).forEach((orig) => {
      const copy = orig.cloneNode(false);
      copy.removeAttribute('id');
      target().append(copy);
      stack.push({ orig, copy });
    });
    target().append(word.textContent);
  });

  // keep a space between lines so the text still reads as one sentence to assistive tech
  para.replaceChildren(...lines.flatMap((l, i) => (i ? [' ', l] : [l])));
  return lines;
}

/**
 * Source scroll scene (bestbuyads.com .testimonial-wrapper): each rendered line is
 * background-clip text with a grey/dark 200% gradient; background-position-x runs 100% -> 0
 * (dark sweeps in left to right), 0.5 units per line, 1 unit stagger, scrubbed (5s lag)
 * from "top 45%" to "70% 75%" of the 100px-padded testimonial wrapper.
 * @param {Element} block
 * @param {Element} statement
 */
async function animate(block, statement) {
  const { gsap, ScrollTrigger } = await loadMotion();
  const paragraphs = [...statement.children];
  const contents = paragraphs.map((p) => [...p.childNodes].map((node) => node.cloneNode(true)));
  // the source trigger wraps the quote in 100px padding above and below
  const PAD = 100;
  let tween;
  let lastWidth = 0;

  const build = () => {
    const width = statement.clientWidth;
    if (!width || width === lastWidth) return;
    lastWidth = width;
    const resplit = Boolean(tween);
    tween?.scrollTrigger?.kill();
    tween?.kill();
    const lines = paragraphs.flatMap((p, i) => splitParagraph(p, contents[i]));
    if (!lines.length) return;
    tween = gsap.to(lines, {
      backgroundPositionX: '0%',
      ease: 'none',
      stagger: 1,
      duration: 0.5,
      scrollTrigger: {
        trigger: block,
        scrub: 5,
        start: () => `top-=${PAD} 45%`,
        end: () => {
          const rect = block.getBoundingClientRect();
          const wrapperTop = rect.top + window.scrollY - PAD;
          return wrapperTop + (rect.height + 2 * PAD) * 0.7 - window.innerHeight * 0.75;
        },
        invalidateOnRefresh: true,
      },
    });
    // a re-split (resize, font swap) lands at the current scroll state instead of replaying
    if (resplit) tween.progress(tween.scrollTrigger.progress);
  };

  // re-split on the next frame: splitting inside the observer callback changes layout and
  // triggers "ResizeObserver loop completed with undelivered notifications"
  const observer = new ResizeObserver(() => window.requestAnimationFrame(build));
  observer.observe(statement);
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      lastWidth = 0;
      build();
      ScrollTrigger.refresh();
    });
  }
}

/**
 * Statement reveal: large pull quote whose rendered lines fill dark as it scrolls into view.
 * The first row is the statement; an optional last row (when there are two or more rows) is
 * the attribution, shown static.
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
  normalizeParagraphs(statement);

  let attribution = null;
  if (attributionRow && attributionRow.textContent.trim()) {
    attribution = document.createElement('div');
    attribution.className = 'statement-reveal-attribution';
    [...attributionRow.children].forEach((cell) => {
      while (cell.firstChild) attribution.append(cell.firstChild);
    });
  }

  block.replaceChildren(statement);
  if (attribution) block.append(attribution);

  if (prefersReducedMotion()) return;
  // without GSAP the statement simply stays solid dark text
  animate(block, statement).catch(() => {});
}
