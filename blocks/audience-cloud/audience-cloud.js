import { createOptimizedPicture } from '../../scripts/aem.js';
import { loadMotion, prefersReducedMotion } from '../../scripts/motion.js';

/* rows of words rendered inside the circle (source shows 10 rows of 86px text) */
const ROW_COUNT = 10;
/* each row starts this many terms after the previous one */
const ROW_STEP = 2;
/* terms per row: enough to overflow the circle at every width */
const TERMS_PER_ROW = 5;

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

/**
 * Source scroll scene (bestbuyads.com Home .audienceComponent, GSAP ScrollTrigger). The source
 * section spans the photo top to the circle bottom; the block reproduces that box as an offset
 * inside itself so the photo margin above does not shift the timing.
 * - photo: y 50% -> 0, scrub 5, default ease (power1.out; the source's `ease: 'linear'` sits in
 *   the scrollTrigger vars and is ignored), from scene top at viewport bottom to scene 50% at
 *   viewport top.
 * - rows: even rows x 0 -> -7%, odd rows 0 -> +7% of their width, ease none, scrub 5, from scene
 *   top at viewport bottom to scene 150% at viewport top.
 * The source's on-leave tween of the circle mask fill animates transparent -> transparent (no
 * visible change), so it is not reproduced.
 * @param {Element} block
 * @param {Element|null} media photo frame
 * @param {Element|null} cloud word circle
 */
async function animate(block, media, cloud) {
  const rows = cloud ? [...cloud.querySelectorAll('.audience-cloud-line')] : [];
  const { gsap } = await loadMotion();
  const first = media || cloud;
  const last = cloud || media;
  // scene box relative to the block (offsetTop ignores the transforms applied below)
  const sceneTop = () => first.offsetTop;
  const sceneHeight = () => last.offsetTop + last.offsetHeight - first.offsetTop;
  const scene = (endFraction) => ({
    trigger: block,
    start: () => `top+=${sceneTop()} bottom`,
    end: () => `top+=${sceneTop() + sceneHeight() * endFraction} top`,
    scrub: 5,
    invalidateOnRefresh: true,
    // refresh after pinned scenes higher up the page so their spacing is counted
    refreshPriority: -1,
  });

  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    if (media) {
      gsap.fromTo(media, { y: '50%' }, {
        y: '0%',
        ease: 'power1.out',
        scrollTrigger: scene(0.5),
      });
    }
    if (rows.length) {
      const timeline = gsap.timeline({ scrollTrigger: scene(1.5) });
      rows.forEach((row, i) => {
        timeline.to(row, { x: i % 2 === 0 ? '-7%' : '7%', ease: 'none', duration: 1 }, 0);
      });
    }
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
  let cloud = null;
  if (media.firstChild) children.push(media);
  if (terms.length) {
    cloud = document.createElement('div');
    cloud.className = 'audience-cloud-words';
    cloud.setAttribute('role', 'img');
    cloud.setAttribute('aria-label', terms.map((t) => t.text).join(', '));
    cloud.append(buildRows(terms));
    children.push(cloud);
  }
  block.replaceChildren(...children);
  if (!media.firstChild) block.classList.add('audience-cloud-no-image');
  optimizePictures(block);
  if (!prefersReducedMotion() && (cloud || media.firstChild)) {
    animate(block, media.firstChild ? media : null, cloud);
  }
}
