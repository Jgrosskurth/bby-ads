import { createOptimizedPicture } from '../../scripts/aem.js';
import { loadMotion, loadLottie, prefersReducedMotion } from '../../scripts/motion.js';

const HEADING = 'h1, h2, h3, h4, h5, h6';

/*
 * Pinned home hero (source: section.heroComponent on bestbuyads.com/Home.html).
 * Rule: a hero-page without an image whose heading is an h1 and which is the first block of
 * the page becomes the pinned, scroll-scrubbed hero when
 *   - the page is the site root ("/", "/index", "/index.html"; "/content/index" in local
 *     preview), or
 *   - the block is authored with the variant "pinned" (hero-page (pinned)) on any page.
 * Article pages (body.article) never get it.
 */
const HOME_PATH = /^(\/content)?\/(index(\.html)?)?$/;
const PIN_DISTANCE = 2600;
// timeline units are scrubbed over PIN_DISTANCE px: 0-1 line 2, 1-2 line 3, 2-3 subcopy
const LOTTIE = {
  desktop: { file: 'BBYAds_Homepage_Hero_FullVideo.json', frames: [0, 50, 107, 174] },
  mobile: { file: 'BBYAds_Homepage_Hero_FullVideo_MOBILE.json', frames: [0, 40, 85, 150] },
};
const CLIP_SHOWN = 'inset(-30% -50% -30% -50%)';
const CLIP_BELOW = 'inset(0% 0% 100% 0%)';
const CLIP_ABOVE = 'inset(100% 0% 0% 0%)';

function isLinksOnly(el) {
  const links = el.querySelectorAll('a');
  if (!links.length) return false;
  const linkText = [...links].map((a) => a.textContent).join('');
  // allow separators such as "|" between links
  return el.textContent.replace(/[|•·\s]/g, '').length <= linkText.replace(/\s/g, '').length;
}

function isPinnedHero(block, heading, hasMedia) {
  if (hasMedia || !heading || heading.tagName !== 'H1') return false;
  if (document.body.classList.contains('article')) return false;
  const main = block.closest('main');
  if (!main || main.querySelector('.block') !== block) return false;
  return block.classList.contains('pinned') || HOME_PATH.test(window.location.pathname);
}

/**
 * Splits an element's content into word units, keeping inline markup (em, strong, a...):
 * each word is wrapped in shallow clones of the inline elements it sat in.
 * <br> becomes a 'break' marker.
 * @param {Element} root
 * @returns {Array<{nodes: Node[]}|'break'>}
 */
function wordUnits(root) {
  const units = [];
  let glue = false; // previous text did not end in whitespace: next word continues it
  const walk = (node, wrap) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent;
        if (/^\s/.test(text)) glue = false;
        text.split(/\s+/).filter(Boolean).forEach((word, i) => {
          const piece = wrap(document.createTextNode(word));
          const last = units[units.length - 1];
          if (i === 0 && glue && last && last !== 'break') last.nodes.push(piece);
          else units.push({ nodes: [piece] });
        });
        if (text.trim()) glue = !/\s$/.test(text);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        if (child.tagName === 'BR') {
          units.push('break');
          glue = false;
          return;
        }
        walk(child, (n) => {
          const clone = child.cloneNode(false);
          clone.removeAttribute('id');
          clone.append(n);
          return wrap(clone);
        });
      }
    });
  };
  walk(root, (n) => n);
  return units;
}

function wordSpan(unit) {
  const span = document.createElement('span');
  span.className = 'hero-page-word';
  span.append(...unit.nodes);
  return span;
}

/**
 * Line groups of the heading. Authored <br>s win; otherwise the words are split in three
 * (source: "Data-driven advertising" / "for results" / "beyond imagination.").
 * @param {Array} units
 * @returns {Array<Array>} groups of word units
 */
function lineGroups(units) {
  if (units.includes('break')) {
    const groups = [[]];
    units.forEach((u) => (u === 'break' ? groups.push([]) : groups[groups.length - 1].push(u)));
    const filled = groups.filter((g) => g.length);
    // the scene has three steps: extra authored lines join the last one
    return filled.length > 3 ? [...filled.slice(0, 2), filled.slice(2).flat()] : filled;
  }
  const count = Math.min(3, units.length);
  const base = Math.floor(units.length / count);
  const rest = units.length % count;
  const groups = [];
  let at = 0;
  for (let i = 0; i < count; i += 1) {
    const size = base + (i < rest ? 1 : 0);
    groups.push(units.slice(at, at + size));
    at += size;
  }
  return groups;
}

/**
 * Fills a container with one visual line holding the given words (natural wrapping).
 * @param {Element} container
 * @param {Element[]} words
 * @param {string} lineClass
 */
function fillLine(container, words, lineClass) {
  const line = document.createElement('span');
  line.className = lineClass;
  words.forEach((w, i) => line.append(...(i ? [' ', w] : [w])));
  container.replaceChildren(line);
}

/**
 * Re-wraps a container's words into one span per rendered line (source: the bundle's line
 * splitter wraps each rendered line of .hero__heading > div / .multiple-line in a div).
 * @param {Element} container
 * @param {string} lineClass
 */
function splitLines(container, lineClass) {
  const words = [...container.querySelectorAll('.hero-page-word')];
  if (!words.length) return;
  container.replaceChildren();
  words.forEach((w, i) => container.append(...(i ? [' ', w] : [w])));
  const rows = [];
  let top = null;
  words.forEach((w) => {
    const t = Math.round(w.getBoundingClientRect().top);
    if (top === null || Math.abs(t - top) > 2) {
      rows.push([]);
      top = t;
    }
    rows[rows.length - 1].push(w);
  });
  container.replaceChildren(...rows.map((row) => {
    const line = document.createElement('span');
    line.className = lineClass;
    row.forEach((w, i) => line.append(...(i ? [' ', w] : [w])));
    line.append(' ');
    return line;
  }));
}

function splitAll(block) {
  block.querySelectorAll('.hero-page-line').forEach((g) => splitLines(g, 'hero-page-vline'));
  block.querySelectorAll('.hero-page-sub-text').forEach((p) => splitLines(p, 'hero-page-sub-line'));
}

/**
 * Builds the pinned hero markup: Lottie layer, three heading line groups with a 2px rule,
 * and the subcopy (with its own rule) that replaces the heading at the end of the scene.
 * @param {Element} block
 * @param {Element} heading
 * @param {Element[]} bodyEls elements authored after the heading
 */
function decoratePinned(block, heading, bodyEls) {
  block.classList.add('hero-page-pinned');

  const units = wordUnits(heading);
  const groups = lineGroups(units).map((group, i) => {
    const span = document.createElement('span');
    span.className = `hero-page-line hero-page-line-${i + 1}`;
    fillLine(span, group.map(wordSpan), 'hero-page-vline');
    return span;
  });
  const rule = document.createElement('span');
  rule.className = 'hero-page-title-rule';
  rule.setAttribute('aria-hidden', 'true');
  heading.replaceChildren(...groups, rule);
  heading.classList.add('hero-page-title');

  const sub = document.createElement('div');
  sub.className = 'hero-page-sub';
  const subRule = document.createElement('span');
  subRule.className = 'hero-page-sub-rule';
  subRule.setAttribute('aria-hidden', 'true');
  sub.append(subRule);
  bodyEls.forEach((el) => {
    const plain = el.tagName === 'P' && !el.querySelector('a, picture, img');
    if (plain) {
      const p = document.createElement('p');
      p.className = 'hero-page-sub-text';
      fillLine(p, wordUnits(el).filter((u) => u !== 'break').map(wordSpan), 'hero-page-sub-line');
      sub.append(p);
    } else {
      el.classList.add('hero-page-sub-line');
      sub.append(el);
    }
  });

  const scene = document.createElement('div');
  scene.className = 'hero-page-scene';
  scene.setAttribute('aria-hidden', 'true');
  const lottie = document.createElement('div');
  lottie.className = 'hero-page-lottie';
  scene.append(lottie);

  const content = document.createElement('div');
  content.className = 'hero-page-content';
  const text = document.createElement('div');
  text.className = 'hero-page-text';
  text.append(heading);
  content.append(text);

  block.replaceChildren(scene, content, ...(sub.children.length > 1 ? [sub] : []));
}

/** Source picks the file and the frame stops separately (bundle: heroComponent init). */
function lottieVariant() {
  const desktopFile = window.innerWidth > 767 || window.innerHeight <= 430;
  return {
    file: (desktopFile ? LOTTIE.desktop : LOTTIE.mobile).file,
    frames: (window.innerWidth > 767 ? LOTTIE.desktop : LOTTIE.mobile).frames,
  };
}

function whenLaidOut(el) {
  return new Promise((resolve) => {
    if (el.getBoundingClientRect().width) {
      resolve();
      return;
    }
    const ro = new ResizeObserver((entries) => {
      if (entries.some((e) => e.contentRect.width)) {
        ro.disconnect();
        resolve();
      }
    });
    ro.observe(el);
  });
}

/**
 * Loads the scene's Lottie into the block (svg renderer, driven by goToAndStop).
 * @param {Element} block
 * @param {object} state shared { file, frame, anim }
 */
async function mountLottie(block, state) {
  const container = block.querySelector('.hero-page-lottie');
  const lottie = await loadLottie();
  if (state.anim) state.anim.destroy();
  const anim = lottie.loadAnimation({
    container,
    renderer: 'svg',
    loop: false,
    autoplay: false,
    path: new URL(`./lottie/${state.file}`, import.meta.url).href,
    rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
  });
  state.anim = anim;
  anim.addEventListener('DOMLoaded', () => {
    // source: clip paths are stripped so shapes can leave the 1440x810 artboard
    container.querySelectorAll('svg g').forEach((g) => g.removeAttribute('clip-path'));
    container.querySelector('svg')?.setAttribute('aria-hidden', 'true');
    anim.goToAndStop(Math.round(state.frame), true);
  });
}

/**
 * Source timeline (bundle: heroComponent, ScrollTrigger pin +2600px, scrub 5):
 *   0-0.5   line 2 rises in, the heading rule grows from 40% to 60%
 *   1-1.5   line 3 rises in, the rule grows to full height (power1.out)
 *   2-2.5   heading + rule leave upwards, subcopy lines rise in, subcopy rule wipes in (0.2)
 *   0-3     Lottie frames 0 -> 50 -> 107 -> 174 (mobile 0 -> 40 -> 85 -> 150)
 * @returns {object} the gsap context holding the timeline
 */
function buildScene(block, gsap, ScrollTrigger, state) {
  return gsap.context(() => {
    const q = (sel) => [...block.querySelectorAll(sel)];
    const groups = q('.hero-page-line');
    const vlines = (n) => q(`.hero-page-line-${n} .hero-page-vline`);
    const rule = q('.hero-page-title-rule');
    const subLines = q('.hero-page-sub-line');
    const subRule = q('.hero-page-sub-rule');
    const headingParts = [...groups, ...q('.hero-page-vline'), ...rule];
    const { frames } = state;
    const ease = 'power2.inOut';
    const opts = { immediateRender: false };

    gsap.set([...groups, ...vlines(1)], { y: 0, yPercent: 0, clipPath: CLIP_SHOWN });
    // y: 0 drops the CSS start offset so it is not added to yPercent
    gsap.set([...vlines(2), ...vlines(3), ...subLines], {
      y: 0, yPercent: 50, clipPath: CLIP_BELOW,
    });
    gsap.set(rule, { clipPath: 'inset(0% 0% 60% 0%)' });
    gsap.set(subRule, { clipPath: CLIP_BELOW });

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: block,
        start: 'top top',
        end: `+=${PIN_DISTANCE}`,
        pin: true,
        scrub: 5,
        anticipatePin: 1,
        refreshPriority: 1,
      },
    });
    // one driver tween for the Lottie: each timeline unit eases (power2.inOut) between two
    // frame stops, like the source's three chained frame tweens
    const frameEase = gsap.parseEase(ease);
    const driver = { t: 0 };
    const showFrame = () => {
      const i = Math.min(Math.floor(driver.t), frames.length - 2);
      state.frame = frames[i] + (frames[i + 1] - frames[i]) * frameEase(driver.t - i);
      state.anim?.goToAndStop(Math.round(state.frame), true);
    };
    const reveal = {
      yPercent: 0, clipPath: CLIP_SHOWN, duration: 0.5, ease, ...opts,
    };
    const hidden = { yPercent: 50, clipPath: CLIP_BELOW };

    tl.addLabel('section1')
      .fromTo(vlines(2), hidden, reveal, 'section1')
      .fromTo(rule, { clipPath: 'inset(0% 0% 60% 0%)' }, {
        clipPath: 'inset(0% 0% 40% 0%)', duration: 0.5, ease, ...opts,
      }, 'section1')
      .fromTo(driver, { t: 0 }, {
        t: frames.length - 1, duration: frames.length - 1, ease: 'none', onUpdate: showFrame, ...opts,
      }, 'section1')
      .addLabel('section2', 1)
      .fromTo(vlines(3), hidden, reveal, 'section2')
      .fromTo(rule, { clipPath: 'inset(0% 0% 40% 0%)' }, {
        clipPath: 'inset(0% 0% 0% 0%)', duration: 0.5, ease: 'power1.out', ...opts,
      }, 'section2')
      .addLabel('section3', 2)
      .fromTo(headingParts, { yPercent: 0, clipPath: CLIP_SHOWN }, {
        yPercent: -100, clipPath: CLIP_ABOVE, duration: 0.5, ease, ...opts,
      }, 'section3')
      .fromTo(subLines, hidden, reveal, 'section3')
      .fromTo(subRule, { clipPath: CLIP_BELOW }, {
        clipPath: 'inset(0% 0% 0% 0%)', duration: 0.2, ease, ...opts,
      }, 'section3')
      .addLabel('section4', 3);

    // a rebuilt scene starts where the scroll position already is (no 5s catch-up)
    tl.progress(tl.scrollTrigger.progress);
    ScrollTrigger.refresh();
  });
}

/**
 * Drives the pinned hero. Reduced motion (or GSAP failing) shows the end state of the
 * heading with the subcopy over the Lottie's opening frame (its later frames run grid lines
 * and rings through the copy), without a pin.
 * @param {Element} block
 */
async function initPinned(block) {
  const state = { ...lottieVariant(), frame: 0, anim: null };
  const showStatic = () => {
    block.classList.add('hero-page-static');
    [state.frame] = state.frames;
    mountLottie(block, state).catch(() => {});
  };
  if (prefersReducedMotion()) {
    showStatic();
    return;
  }

  let motion;
  try {
    [motion] = await Promise.all([loadMotion(), whenLaidOut(block), document.fonts?.ready]);
  } catch (e) {
    showStatic();
    return;
  }
  const { gsap, ScrollTrigger } = motion;
  mountLottie(block, state).catch(() => {});

  splitAll(block);
  let scene = buildScene(block, gsap, ScrollTrigger, state);

  // line splits depend on the width and on the web font (loaded lazily, after this block):
  // rebuild the scene when either changes
  let width = window.innerWidth;
  let timer;
  const rebuild = () => {
    scene.revert();
    const next = lottieVariant();
    const fileChanged = next.file !== state.file;
    Object.assign(state, next);
    splitAll(block);
    scene = buildScene(block, gsap, ScrollTrigger, state);
    if (fileChanged) mountLottie(block, state).catch(() => {});
  };
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(rebuild, 300);
  };
  window.addEventListener('resize', () => {
    if (window.innerWidth === width) return;
    width = window.innerWidth;
    schedule();
  });
  document.fonts?.addEventListener('loadingdone', schedule);
}

/**
 * Page hero: optional eyebrow, headline, optional intro copy, optional row of
 * in-page links, and an optional framed image. Content may be authored in one
 * cell or split across cells/rows; a cell holding only a picture is the image.
 * The home page hero (see isPinnedHero) becomes the pinned, scroll-scrubbed scene.
 * @param {Element} block
 */
export default function decorate(block) {
  const content = document.createElement('div');
  content.className = 'hero-page-content';
  const media = document.createElement('div');
  media.className = 'hero-page-media';

  [...block.querySelectorAll(':scope > div > div')].forEach((cell) => {
    [...cell.children].forEach((el) => {
      const pic = el.matches('picture') ? el : el.querySelector('picture');
      if (pic && !el.textContent.trim()) {
        if (!media.firstChild) media.append(pic);
        return;
      }
      content.append(el);
    });
    // bare text nodes authored directly in a cell
    if (cell.textContent.trim()) {
      const p = document.createElement('p');
      p.textContent = cell.textContent.trim();
      content.append(p);
    }
  });

  const heading = content.querySelector(HEADING);
  const afterTitle = heading ? [] : [...content.children];
  if (heading) {
    let next = heading.nextElementSibling;
    while (next) {
      afterTitle.push(next);
      next = next.nextElementSibling;
    }
  }

  if (isPinnedHero(block, heading, !!media.firstChild)) {
    block.classList.add('hero-page-no-media');
    decoratePinned(block, heading, afterTitle);
    initPinned(block);
    return;
  }

  if (heading) {
    heading.classList.add('hero-page-title');
    const before = [];
    let prev = heading.previousElementSibling;
    while (prev) {
      before.unshift(prev);
      prev = prev.previousElementSibling;
    }
    const eyebrow = before.find((el) => el.tagName === 'P' && !isLinksOnly(el));
    if (eyebrow) eyebrow.classList.add('hero-page-eyebrow');
  }

  const body = document.createElement('div');
  body.className = 'hero-page-body';
  afterTitle.forEach((el) => {
    if (el.tagName === 'P' && isLinksOnly(el)) {
      el.classList.add('hero-page-links');
      el.querySelectorAll('a').forEach((a) => a.classList.remove('button'));
    }
    body.append(el);
  });
  // heading + body share the left vertical rule; the eyebrow sits above it
  const text = document.createElement('div');
  text.className = 'hero-page-text';
  if (heading) text.append(heading);
  if (body.children.length) text.append(body);
  if (text.children.length) content.append(text);

  const children = [content];
  if (media.firstChild) {
    children.push(media);
  } else {
    block.classList.add('hero-page-no-media');
  }
  block.replaceChildren(...children);

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    // hero image is usually the LCP element: load eagerly
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, true, [{ media: '(width >= 900px)', width: '1200' }, { width: '750' }]));
  });
}
