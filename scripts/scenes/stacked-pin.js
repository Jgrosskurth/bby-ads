/*
 * Stacked pin scene: the page hero and the slides after it are stacked in one place and pinned
 * while the scroll swaps them one by one.
 * Source: bestbuyads.com .sitePageContainer (advertisers role heroes, capabilities hero +
 * teaser): ScrollTrigger pin "top top" for +=2200 (+=1100 with two slides), scrub 2.5,
 * one 0.5 unit power2.out transition per slide.
 *
 * - Transition 1: the hero photo clips away (inset bottom 0 -> 100%) while the next one is
 *   revealed from the bottom (inset top 100% -> 0); hero copy y 0 -> -100vh, next copy
 *   100vh -> 0; decorations fade out / in; the page theme flips to the incoming slide's theme
 *   at 40% of the transition.
 * - Later transitions: next photo revealed, previous clipped away; next copy 100vh -> 0 and
 *   fades in, previous copy y -> -300px and fades out.
 * - Phones and tablets in portrait: the hero photo slides up onto the next slide's photo first,
 *   then the next photo is revealed (source label typo: transition 1 takes two phases).
 *
 * Slides are treated as opaque content: the photo cell is the ancestor of the first picture
 * that sits beside the heading, the copy is everything beside it.
 *
 * Usage (from a block's decorate, once every slide is decorated):
 *   await stackedPin(heroSection, [wrapper, wrapper, ...]);
 */
import { loadCSS, toClassName } from '../aem.js';
import { loadMotion, prefersReducedMotion } from '../motion.js';
import { getTheme, setTheme } from '../theme.js';

const HEADING = 'h1, h2, h3, h4, h5, h6';
const DURATION = 0.5;
const EASE = 'power2.out';
const THEME_FLIP = 0.4;
const SCRUB = 2.5;
const PORTRAIT = '(max-width: 1024px) and (orientation: portrait)';
const THEMES = { dark: 'dark', light: 'light', highlight: 'light' };
const SHOWN = 'inset(0% 0% 0% 0%)';
const HIDDEN_TOP = 'inset(100% 0% 0% 0%)';
const HIDDEN_BOTTOM = 'inset(0% 0% 100% 0%)';

/**
 * Scroll distance of the pin. Source: 1100px for two slides, 2200px otherwise (it handles up to
 * four); longer stacks keep the four-slide pace.
 * @param {number} count slides
 * @returns {number} px
 */
function distance(count) {
  if (count === 2) return 1100;
  return Math.max(2200, Math.round((2200 / 3) * (count - 1)));
}

/**
 * @param {Element} section
 * @returns {'dark'|'light'|null}
 */
function sectionTheme(section) {
  const key = Object.keys(THEMES).find((cls) => section.classList.contains(cls));
  return key ? THEMES[key] : null;
}

/**
 * The photo cell, photo and copy cells of a slide.
 * @param {Element} slide
 * @returns {{el: Element, media: Element|null, img: Element|null, text: Element[],
 *   theme: string|null}}
 */
function describe(slide) {
  const img = slide.querySelector('img');
  let media = img ? (img.closest('picture') || img) : null;
  while (media && media.parentElement !== slide
    && !media.parentElement.querySelector(HEADING)) {
    media = media.parentElement;
  }
  if (media?.parentElement === slide) media = null;
  const text = media
    ? [...media.parentElement.children].filter((cell) => cell !== media)
    : [...slide.children];
  return {
    el: slide,
    media,
    img: media ? img : null,
    text,
    theme: sectionTheme(slide),
  };
}

/**
 * The section-metadata wrapper of a section, if its block has not run yet.
 * @param {Element} wrapper
 * @returns {boolean}
 */
function isMetadata(wrapper) {
  return wrapper.classList.contains('section-metadata-wrapper')
    || !!wrapper.querySelector(':scope > .section-metadata');
}

/**
 * Style classes a section will get from its section-metadata block. The stack forms while the
 * section is still loading, before that block (authored last) has run.
 * @param {Element} section
 * @returns {string[]}
 */
function pendingStyles(section) {
  const rows = section.querySelectorAll(':scope > div > .section-metadata > div');
  return [...rows].flatMap((row) => {
    const [key, value] = row.children;
    if (!key || !value || toClassName(key.textContent) !== 'style') return [];
    return value.textContent.split(',').map((v) => toClassName(v)).filter(Boolean);
  });
}

/**
 * Wraps a block wrapper in its own section shell, carrying the classes of its section
 * (theme, container classes) so section-scoped styles keep applying.
 * @param {Element} wrapper
 * @returns {Element} the new section
 */
function sectionFor(wrapper) {
  const origin = wrapper.closest('.section');
  const section = document.createElement('div');
  section.className = origin ? origin.className : 'section';
  if (origin) section.classList.add(...pendingStyles(origin));
  section.dataset.sectionStatus = 'loaded';
  section.append(wrapper);
  return section;
}

/**
 * Moves the hero section and the slides into one pinned stack (`.section.stacked-pin`).
 * Sections emptied by the move (bar their metadata) are removed.
 * @param {Element} heroSection
 * @param {Element[]} wrappers
 * @returns {Element} the stack
 */
function buildStack(heroSection, wrappers) {
  const stack = document.createElement('div');
  stack.className = 'section stacked-pin';
  stack.dataset.sectionStatus = 'loaded';
  heroSection.before(stack);
  const origins = new Set(wrappers.map((wrapper) => wrapper.closest('.section')));
  stack.append(heroSection, ...wrappers.map(sectionFor));
  // a section left with only its metadata would remain as an empty padded band
  origins.forEach((section) => {
    if (section && section !== heroSection && [...section.children].every(isMetadata)) {
      section.remove();
    }
  });
  [...stack.children].forEach((slide) => slide.classList.add('stacked-pin-slide'));
  return stack;
}

/**
 * Vertical offset from a photo cell to another one, ignoring the cell's own translation.
 * @param {object} gsap
 * @param {Element} from
 * @param {Element} to
 * @returns {number} px
 */
function offset(gsap, from, to) {
  const fromTop = from.getBoundingClientRect().top - (parseFloat(gsap.getProperty(from, 'y')) || 0);
  return fromTop - to.getBoundingClientRect().top;
}

/**
 * Builds the pinned, scrubbed timeline. Slide visibility and the page theme follow the
 * timeline position, so scrubbing either way lands in a consistent state.
 * @param {{gsap: object}} motion
 * @param {Element} stack
 * @param {Array} slides described slides
 * @param {boolean} portrait phone / tablet portrait variant
 * @returns {Function} cleanup
 */
function play({ gsap }, stack, slides, portrait) {
  const vh = () => window.innerHeight;
  const windows = [];
  const flips = [];
  let shown = [];

  const sync = (time) => {
    const last = slides.length - 1;
    shown = slides.map((slide, i) => {
      const entered = i === 0 ? time < windows[0][1] : time > windows[i - 1][0];
      const visible = entered && (i === last || time < windows[i][1]);
      if (shown[i] !== visible) slide.el.style.visibility = visible ? 'visible' : 'hidden';
      return visible;
    });
    let { theme } = slides[0];
    flips.forEach((at, i) => {
      if (time > at) theme = slides[i + 1].theme || theme;
    });
    if (theme && theme !== getTheme()) setTheme(theme);
  };

  const tl = gsap.timeline({
    defaults: { duration: DURATION, ease: EASE },
    scrollTrigger: {
      trigger: stack,
      start: 'top top',
      end: `+=${distance(slides.length)}`,
      pin: true,
      scrub: SCRUB,
      anticipatePin: 1,
      invalidateOnRefresh: true,
    },
    onUpdate() {
      sync(this.time());
    },
  });

  // slides may lack a photo or copy: skip missing targets. Only the first tween of an element
  // renders its start state up front, later ones would overwrite it.
  const tweened = new Set();
  const tween = (targets, from, to, position) => {
    const list = [targets].flat().filter(Boolean);
    if (!list.length) return;
    const immediateRender = list.every((el) => !tweened.has(el));
    list.forEach((el) => tweened.add(el));
    tl.fromTo(list, from, { ...to, immediateRender }, position);
  };
  const deco = (from, to, position) => {
    tween(from.el, { '--stacked-pin-deco': 1 }, { '--stacked-pin-deco': 0 }, position);
    tween(to.el, { '--stacked-pin-deco': 0 }, { '--stacked-pin-deco': 1 }, position);
  };

  let at = 0;
  slides.slice(1).forEach((next, index) => {
    const prev = slides[index];
    if (index === 0) {
      tween(prev.text, { y: 0 }, { y: () => -vh() }, at);
      tween(next.text, { y: () => vh() }, { y: 0 }, at);
      deco(prev, next, at);
      if (portrait) {
        // photo slides up onto the next photo, then the next photo cell is revealed over it
        if (prev.media && next.media) {
          tween(prev.media, { y: 0 }, { y: () => -offset(gsap, prev.media, next.media) }, at);
        }
        tween(prev.media, { clipPath: SHOWN }, { clipPath: HIDDEN_BOTTOM }, at + DURATION);
        tween(next.media, { clipPath: HIDDEN_TOP }, { clipPath: SHOWN }, at + DURATION);
        windows.push([at, at + 2 * DURATION]);
        flips.push(at + DURATION + THEME_FLIP * DURATION);
        at += 2 * DURATION;
        return;
      }
      tween(prev.img, { clipPath: SHOWN }, { clipPath: HIDDEN_BOTTOM }, at);
      tween(next.img, { clipPath: HIDDEN_TOP }, { clipPath: SHOWN }, at);
    } else {
      tween(next.img, { clipPath: HIDDEN_TOP }, { clipPath: SHOWN }, at);
      tween(prev.img, { clipPath: SHOWN }, { clipPath: HIDDEN_BOTTOM }, at);
      tween(next.text, { y: () => vh(), opacity: 0 }, { y: 0, opacity: 1 }, at);
      tween(prev.text, { y: 0, opacity: 1 }, { y: -300, opacity: 0 }, at);
      deco(prev, next, at);
    }
    windows.push([at, at + DURATION]);
    flips.push(at + THEME_FLIP * DURATION);
    at += DURATION;
  });

  sync(tl.time());
  return () => {
    slides.forEach((slide) => { slide.el.style.visibility = ''; });
  };
}

/**
 * Stacks the hero section and the given block wrappers in one pinned scene.
 * With reduced motion, or when GSAP fails to load, the page keeps its normal flow.
 * @param {Element} heroSection section holding the opening hero (only)
 * @param {Element[]} wrappers block wrappers to stack over the hero, in order
 * @returns {Promise<Element|null>} the stack, if built
 */
export default async function stackedPin(heroSection, wrappers) {
  if (prefersReducedMotion() || !heroSection || !wrappers.length) return null;
  const base = window.hlx?.codeBasePath || '';
  let motion;
  try {
    [motion] = await Promise.all([
      loadMotion(),
      loadCSS(`${base}/scripts/scenes/stacked-pin.css`),
    ]);
  } catch (e) {
    return null;
  }
  if (heroSection.closest('.stacked-pin')) return null;

  const stack = buildStack(heroSection, wrappers);
  const slides = [...stack.children].map(describe);
  const mm = motion.gsap.matchMedia();
  mm.add({ portrait: PORTRAIT, other: `not all and ${PORTRAIT}` }, (context) => (
    play(motion, stack, slides, context.conditions.portrait)
  ));
  return stack;
}
