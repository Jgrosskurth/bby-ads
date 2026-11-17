import { createOptimizedPicture } from '../../scripts/aem.js';

const HEADING = 'h1, h2, h3, h4, h5, h6';
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function looksLikeStat(text) {
  return /\d/.test(text) && text.length <= 24;
}

function hasContent(cell) {
  return cell.textContent.trim() || cell.querySelector('picture, img, svg');
}

/**
 * Mark up the figure: wrap the first number for count-up, and when the author
 * did not emphasise anything, wrap a plain trailing unit (e.g. "M+") as suffix.
 */
function decorateValue(value) {
  const plain = value.textContent.trim();
  if (!value.querySelector('em, strong')) {
    // ratio figures ("1 in 3"): the trailing number is the emphasised part
    const ratio = plain.match(/^(\d[\d.,]*\s+in\s+)(\d[\d.,]*)$/i);
    const m = ratio || plain.match(/^([\d.,]+)\s*([^\d\s][^\d]*)$/);
    if (m) {
      const [, numText, suffixText] = m;
      value.innerHTML = '';
      const num = document.createElement('span');
      num.textContent = numText;
      const suffix = document.createElement('span');
      suffix.className = 'stats-suffix';
      suffix.textContent = suffixText;
      value.append(num, suffix);
    }
  }
  const walker = document.createTreeWalker(value, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const m = node.textContent.match(/\d[\d,]*(\.\d+)?/);
    if (m) {
      const [numText, fraction] = m;
      const before = node.textContent.slice(0, m.index);
      const after = node.textContent.slice(m.index + numText.length);
      const count = document.createElement('span');
      count.className = 'stats-count';
      count.dataset.target = numText.replace(/,/g, '');
      count.dataset.decimals = fraction ? String(fraction.length - 1) : '0';
      count.dataset.grouped = numText.includes(',') ? 'true' : 'false';
      count.textContent = numText;
      node.replaceWith(before, count, after);
      break;
    }
  }
}

function buildStat(cells) {
  const item = document.createElement('div');
  item.className = 'stats-item';
  const value = document.createElement('p');
  value.className = 'stats-value';
  const caption = document.createElement('div');
  caption.className = 'stats-caption';
  const media = document.createElement('div');
  media.className = 'stats-media';

  const nodes = [];
  cells.forEach((cell) => {
    if (cell.querySelector('picture, img, svg') && !cell.textContent.trim()) {
      media.append(...cell.childNodes);
      return;
    }
    const kids = [...cell.children];
    nodes.push(...(kids.length ? kids : [cell]));
  });

  nodes.forEach((el) => {
    const pic = el.querySelector?.('picture');
    if (pic && !el.textContent.trim()) {
      media.append(pic);
      return;
    }
    if (!value.textContent.trim() && el.textContent.trim()) {
      while (el.firstChild) value.append(el.firstChild);
      return;
    }
    if (el.textContent.trim()) caption.append(el);
  });

  if (!value.textContent.trim()) return null;
  decorateValue(value);
  item.append(value);
  if (caption.textContent.trim()) item.append(caption);
  if (media.childNodes.length) item.append(media);
  return item;
}

function formatNumber(n, decimals, grouped) {
  const fixed = n.toFixed(decimals);
  if (!grouped) return fixed;
  const [int, dec] = fixed.split('.');
  return `${int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${dec ? `.${dec}` : ''}`;
}

function animateCounts(block) {
  const counters = [...block.querySelectorAll('.stats-count')];
  if (!counters.length || prefersReducedMotion.matches) return;
  counters.forEach((c) => {
    c.dataset.final = c.textContent;
    c.style.minWidth = `${c.offsetWidth}px`;
  });
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    observer.disconnect();
    const duration = 1500;
    const startTime = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - ((1 - t) ** 3);
      counters.forEach((c) => {
        const target = parseFloat(c.dataset.target);
        c.textContent = t < 1
          ? formatNumber(target * eased, parseInt(c.dataset.decimals, 10), c.dataset.grouped === 'true')
          : c.dataset.final;
      });
      if (t < 1) window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  }, { threshold: 0.4 });
  observer.observe(block);
}

/**
 * Stats: optional intro (heading + copy) and one or more large statistics.
 * - A cell with a heading, or text that is not a figure, is intro copy.
 * - Every other row is one stat: figure, caption, optional chart/image, in
 *   separate cells or as consecutive paragraphs in one cell.
 * Options: `row` (stats in a row, no intro column), `heading-above`
 * (intro stacked above a row of stats), `heading-above-staggered` (same, stats offset).
 * @param {Element} block
 */
export default function decorate(block) {
  const intro = document.createElement('div');
  intro.className = 'stats-intro';
  const list = document.createElement('div');
  list.className = 'stats-list';

  [...block.children].forEach((row) => {
    const cells = [...row.children].filter(hasContent);
    if (!cells.length) return;
    const statCells = [];
    cells.forEach((cell) => {
      const firstText = (cell.querySelector('p, div, li') || cell).textContent.trim();
      const isIntro = cell.querySelector(HEADING)
        || (!statCells.length && firstText && !looksLikeStat(firstText));
      if (isIntro) {
        intro.append(...cell.childNodes);
      } else {
        statCells.push(cell);
      }
    });
    if (statCells.length) {
      const item = buildStat(statCells);
      if (item) list.append(item);
    }
  });

  const children = [];
  if (intro.textContent.trim()) children.push(intro);
  else block.classList.add('stats-no-intro');
  if (list.children.length) {
    list.dataset.count = String(list.children.length);
    children.push(list);
  }
  block.replaceChildren(...children);

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });

  animateCounts(block);
}
