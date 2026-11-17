import { createOptimizedPicture } from '../../scripts/aem.js';
import { loadLottie, prefersReducedMotion } from '../../scripts/motion.js';
import stackedPin from '../../scripts/scenes/stacked-pin.js';

const JSON_URL = /^https?:\/\/\S+\.json(?:[?#]\S*)?$/i;

function isMediaCell(cell) {
  const hasMedia = cell.querySelector('picture, img, video, iframe, .columns-feature-lottie');
  return !!hasMedia && !cell.textContent.trim();
}

/**
 * The Lottie animation URL of a cell whose only content is a `.json` link or URL text.
 * @param {Element} cell
 * @returns {string|null}
 */
function lottieUrl(cell) {
  if (cell.querySelector('picture, img, video, iframe')) return null;
  const text = cell.textContent.trim();
  const links = cell.querySelectorAll('a[href]');
  if (links.length > 1) return null;
  const href = links[0]?.href || text;
  if (!JSON_URL.test(href) || (text && text !== links[0]?.textContent.trim() && text !== href)) {
    return null;
  }
  return href;
}

/**
 * Starts a looping animation while it is on screen and pauses it off screen,
 * unless the visitor paused it with the toggle.
 * @param {Element} container
 * @param {object} anim lottie AnimationItem
 * @returns {{userPaused: boolean, visible: boolean}} state shared with the toggle
 */
function playWhileVisible(container, anim) {
  const state = { userPaused: false, visible: true };
  if (!('IntersectionObserver' in window)) {
    anim.play();
    return state;
  }
  state.visible = false;
  new IntersectionObserver(([entry]) => {
    state.visible = entry.isIntersecting;
    if (state.visible && !state.userPaused) anim.play();
    else if (!state.visible) anim.pause();
  }).observe(container);
  return state;
}

/**
 * Plays an animation once, the first time half of it is in view.
 * @param {Element} container
 * @param {object} anim lottie AnimationItem
 */
function playOnceInView(container, anim) {
  if (!('IntersectionObserver' in window)) {
    anim.play();
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    anim.play();
  }, { threshold: 0.5 });
  observer.observe(container);
}

/**
 * Plays the cell's Lottie animation (lottie-web, see scripts/motion.js) once the block is near.
 * Source (.solutionLottie): data-lottie-loop="true" (the ad-product rows, `columns-feature-listed`)
 * plays once when half visible, without a control; every other animation (attribute "false" or
 * missing) loops with a pause/play toggle. Looping animations pause while off screen.
 * With reduced motion the last frame is shown. If the player or the animation fails to load,
 * the media cell is dropped so the copy stands alone.
 * @param {Element} block
 * @param {Array<{container: Element, url: string}>} animations
 */
function loadAnimations(block, animations) {
  const reduceMotion = prefersReducedMotion();
  const fail = ({ container }) => {
    const cell = container.closest('.columns-feature-media');
    cell?.closest('.columns-feature-row')?.classList.add('columns-feature-no-media');
    cell?.remove();
  };

  const start = async () => {
    let lottie;
    try {
      lottie = await loadLottie();
    } catch (e) {
      animations.forEach(fail);
      return;
    }
    animations.forEach((item) => {
      const once = !!item.container.closest('.columns-feature-listed');
      const anim = lottie.loadAnimation({
        container: item.container,
        renderer: 'svg',
        loop: !once,
        autoplay: false,
        path: item.url,
        rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
      });
      anim.addEventListener('data_failed', () => {
        anim.destroy();
        fail(item);
      });
      anim.addEventListener('DOMLoaded', () => {
        item.container.classList.add('is-loaded');
        if (reduceMotion) {
          anim.goToAndStop(anim.totalFrames - 1, true);
          return;
        }
        if (once) {
          playOnceInView(item.container, anim);
          return;
        }
        const state = playWhileVisible(item.container, anim);
        // source: .lottie-toggle pause/play control over the animation
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'columns-feature-lottie-toggle';
        toggle.innerHTML = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">'
          + '<path class="pause" d="M5 3h3v14H5zM12 3h3v14h-3z"/><path class="play" d="M6 3l11 7-11 7z"/></svg>';
        const sync = () => {
          toggle.setAttribute('aria-label', state.userPaused ? 'Play animation' : 'Pause animation');
          toggle.classList.toggle('is-paused', state.userPaused);
        };
        toggle.addEventListener('click', () => {
          state.userPaused = !state.userPaused;
          if (state.userPaused) anim.pause();
          else if (state.visible) anim.play();
          sync();
        });
        sync();
        item.container.after(toggle);
      });
    });
  };

  if (!('IntersectionObserver' in window)) {
    start();
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    start();
  }, { rootMargin: '200px 0px' });
  observer.observe(block);
}

/**
 * Restores the word space the source keeps inside its emphasis span
 * (`Media<span> Agencies</span>`) but the authored heading lost (`Media<em>Agencies</em>`).
 * @param {Element} heading
 */
function spaceEmphasis(heading) {
  heading.querySelectorAll(':scope > em, :scope > strong').forEach((em) => {
    const text = em.textContent;
    const prev = em.previousSibling;
    const next = em.nextSibling;
    if (prev?.nodeType === Node.TEXT_NODE && /\S$/.test(prev.textContent) && /^\S/.test(text)) {
      prev.textContent += ' ';
    }
    if (next?.nodeType === Node.TEXT_NODE && /^[\p{L}\p{N}]/u.test(next.textContent) && /\S$/.test(text)) {
      next.textContent = ` ${next.textContent}`;
    }
  });
}

/**
 * Whether a row's cell holds a bare photo (picture/img and no text), decorated or not.
 * @param {Element} row
 * @returns {boolean}
 */
function isPhotoRow(row) {
  return [...row.children].some((cell) => cell.querySelector('picture, img') && !cell.textContent.trim());
}

/**
 * Photo rows come as a run when the page holds two or more of them (advertisers roles), whether
 * authored as blocks in one section or one section each. Blocks decorate one by one, so the
 * count reads every columns-feature block in main, decorated or not.
 * @returns {boolean}
 */
function isPhotoRun() {
  const rows = document.querySelectorAll('main .columns-feature:not(.image-left-boxed) > div');
  return [...rows].filter(isPhotoRow).length > 1;
}

/**
 * The photo-row blocks that directly follow the page hero (advertisers roles, capabilities
 * teaser), in order, decorated or not. The hero must be the only content of the first section;
 * the run stops at the first other content.
 * @returns {{hero: Element, blocks: Element[]}|null}
 */
function heroRun() {
  const sections = [...document.querySelectorAll('main > .section')];
  const first = sections[0];
  if (!first || first.children.length !== 1 || !first.querySelector(':scope > div > .hero-page')) {
    return null;
  }
  const isPhotoBlock = (wrapper) => {
    const block = wrapper.querySelector(':scope > .columns-feature:not(.image-left-boxed)');
    return !!block && wrapper.children.length === 1 && block.children.length > 0
      && [...block.children].every(isPhotoRow);
  };
  const wrappers = sections.slice(1).flatMap((section) => [...section.children]);
  const end = wrappers.findIndex((wrapper) => !isPhotoBlock(wrapper));
  const blocks = wrappers.slice(0, end < 0 ? wrappers.length : end)
    .map((wrapper) => wrapper.firstElementChild);
  return blocks.length ? { hero: first, blocks } : null;
}

/**
 * Source .sitePageContainer: the hero and the photo rows after it are stacked and pinned
 * (scripts/scenes/stacked-pin.js). Built by the last of those blocks to decorate, so the
 * section holding it is still hidden while the stack forms.
 * @param {Element} block
 */
async function stackHeroRun(block) {
  const run = heroRun();
  if (!run || !run.blocks.includes(block)) return;
  if (!run.blocks.every((b) => b.querySelector(':scope > .columns-feature-row'))) return;
  if (run.hero.querySelector('.hero-page')?.dataset.blockStatus !== 'loaded') return;
  await stackedPin(run.hero, run.blocks.map((b) => b.parentElement));
}

/**
 * Feature columns: heading + copy (+ optional CTA) beside an illustration.
 * Each row is one feature; cell order is free, the media cell is detected.
 * A cell holding only a `.json` URL is rendered as a Lottie animation.
 * Row looks (classes on the row):
 * - `columns-feature-photo`: photo beside the copy, on a chamfered gradient panel.
 *   In a run of photo rows (`columns-feature-role`) the heading is the source display size.
 * - `columns-feature-listed`: Lottie beside copy that ends in a list (ad products), half/half.
 * Option `image-left-boxed` puts the illustration first (wide column).
 * A paragraph holding only a plain link is rendered as the source primary CTA.
 * @param {Element} block
 */
export default async function decorate(block) {
  const animations = [];
  const boxed = block.classList.contains('image-left-boxed');
  const photoRun = !boxed && isPhotoRun();

  [...block.children].forEach((row) => {
    row.classList.add('columns-feature-row');
    const cells = [...row.children];
    cells.forEach((cell) => {
      const url = lottieUrl(cell);
      if (url) {
        const container = document.createElement('div');
        container.className = 'columns-feature-lottie';
        container.setAttribute('aria-hidden', 'true');
        cell.replaceChildren(container);
        animations.push({ container, url });
      }
      if (!cell.textContent.trim() && !cell.querySelector('picture, img, video, iframe, .columns-feature-lottie')) {
        cell.remove();
        return;
      }
      cell.classList.add(isMediaCell(cell) ? 'columns-feature-media' : 'columns-feature-text');
    });
    const media = row.querySelector('.columns-feature-media');
    if (!media) row.classList.add('columns-feature-no-media');
    if (media && !boxed && media.querySelector('picture, img')) {
      row.classList.add('columns-feature-photo');
      if (photoRun) row.classList.add('columns-feature-role');
    }
    if (media?.querySelector('.columns-feature-lottie') && row.querySelector('.columns-feature-text > ul')) {
      row.classList.add('columns-feature-listed');
    }
    if (!row.children.length) row.remove();
  });

  block.querySelectorAll('.columns-feature-text :is(h1, h2, h3, h4, h5, h6)').forEach(spaceEmphasis);

  // a paragraph holding only a plain link is the source primary CTA (.button.primaryCTA)
  block.querySelectorAll('.columns-feature-text p > a[href]:not(.button)').forEach((a) => {
    const p = a.parentElement;
    if (p.textContent.trim() !== a.textContent.trim() || a.querySelector('img')) return;
    p.classList.add('button-wrapper');
    a.classList.add('button', 'primary');
  });

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });

  if (animations.length) loadAnimations(block, animations);
  await stackHeroRun(block);
}
