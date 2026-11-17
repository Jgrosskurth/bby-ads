import { createOptimizedPicture } from '../../scripts/aem.js';

/* rows of words rendered inside the circle (source shows 10 rows of 86px text) */
const ROW_COUNT = 10;
/* each row starts this many terms after the previous one */
const ROW_STEP = 2;
/* terms per row: enough to overflow the circle at every width */
const TERMS_PER_ROW = 5;
/* maximum horizontal drift of a row, in % of its width, across a full scroll pass */
const MAX_DRIFT = 2;

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function optimizePictures(root) {
  root.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });
}

/**
 * Collect audience terms from list items, paragraphs, or comma-separated text.
 * Terms wrapped in <em>/<strong> (or a whole emphasised item) are highlighted.
 */
function collectTerms(cell) {
  const terms = [];
  const items = cell.querySelectorAll('li');
  const sources = items.length ? [...items] : [...cell.querySelectorAll('p')];
  if (!sources.length && cell.textContent.trim()) sources.push(cell);
  sources.forEach((el) => {
    const emph = el.querySelector('em, strong');
    const highlighted = !!emph && el.textContent.trim() === emph.textContent.trim();
    el.textContent.split(/[,\n]/).map((t) => t.trim()).filter(Boolean).forEach((text) => {
      terms.push({ text, highlighted });
    });
  });
  // alternate highlight when the author marked nothing
  if (terms.length && !terms.some((t) => t.highlighted)) {
    terms.forEach((t, i) => { t.highlighted = i % 2 === 1; });
  }
  return terms;
}

function buildRows(terms) {
  const track = document.createElement('div');
  track.className = 'audience-cloud-track';
  for (let i = 0; i < ROW_COUNT; i += 1) {
    const row = document.createElement('div');
    row.className = 'audience-cloud-line';
    const start = (i * ROW_STEP) % terms.length;
    for (let j = 0; j < TERMS_PER_ROW; j += 1) {
      const term = terms[(start + j) % terms.length];
      if (j) row.append(' ');
      if (term.highlighted) {
        const span = document.createElement('span');
        span.className = 'audience-cloud-highlight';
        span.textContent = term.text;
        row.append(span);
      } else {
        row.append(term.text);
      }
    }
    track.append(row);
  }
  return track;
}

/* scroll-linked drift: rows slide sideways (alternating directions) as the block scrolls by */
function initDrift(block) {
  let ticking = false;
  let active = false;
  const update = () => {
    ticking = false;
    const { top, height } = block.getBoundingClientRect();
    const vh = window.innerHeight;
    const progress = Math.min(1, Math.max(0, (vh - top) / (vh + height)));
    block.style.setProperty('--audience-cloud-drift', ((progress - 0.5) * 2 * MAX_DRIFT).toFixed(3));
  };
  const onScroll = () => {
    if (!ticking && active && !reduceMotion.matches) {
      ticking = true;
      window.requestAnimationFrame(update);
    }
  };
  const observer = new IntersectionObserver((entries) => {
    active = entries.some((e) => e.isIntersecting);
    onScroll();
  });
  observer.observe(block);
  window.addEventListener('scroll', onScroll, { passive: true });
  reduceMotion.addEventListener('change', () => {
    if (reduceMotion.matches) block.style.removeProperty('--audience-cloud-drift');
    else onScroll();
  });
}

/**
 * Audience cloud: a framed photo beside a circle filled with drifting audience terms.
 * Any cell holding a picture is the image; any other cell with text is the term list.
 * @param {Element} block
 */
export default function decorate(block) {
  const cells = [...block.querySelectorAll(':scope > div > div')];
  const media = document.createElement('div');
  media.className = 'audience-cloud-image';
  let terms = [];

  cells.forEach((cell) => {
    const pic = cell.querySelector('picture, img');
    if (pic && !media.firstChild) media.append(pic.closest('picture') || pic);
    if (cell.textContent.trim()) terms = terms.concat(collectTerms(cell));
  });

  const children = [];
  if (media.firstChild) children.push(media);
  if (terms.length) {
    const cloud = document.createElement('div');
    cloud.className = 'audience-cloud-words';
    cloud.setAttribute('role', 'img');
    cloud.setAttribute('aria-label', terms.map((t) => t.text).join(', '));
    cloud.append(buildRows(terms));
    children.push(cloud);
  }
  block.replaceChildren(...children);
  if (!media.firstChild) block.classList.add('audience-cloud-no-image');
  optimizePictures(block);
  if (terms.length) initDrift(block);
}
