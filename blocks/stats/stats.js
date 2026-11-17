import { createOptimizedPicture } from '../../scripts/aem.js';
import { loadLottie, loadMotion, prefersReducedMotion } from '../../scripts/motion.js';

const HEADING = 'h1, h2, h3, h4, h5, h6';
const LOOKS = ['row', 'heading-above', 'heading-above-staggered'];
const DESKTOP = '(min-width: 900px)';
const MOBILE = '(max-width: 899.98px)';

/*
 * Source Lotties (bestbuyads.com /content/dam/bestbuyads/graphic/animation/), self-hosted in
 * ./lottie/. `frames` are the scroll steps of the pinned sequence (one per headline figure).
 */
const CHARTS = {
  morph: { file: 'Home_DataMorph_ALL.json', ratio: 1, frames: [0, 30, 48, 85] },
  bars: { file: 'DataMorph_Alt.json', ratio: 440 / 165, frames: [0, 30] },
};

const CLIP = {
  shown: 'inset(0% 0% 0% 0%)',
  below: 'inset(0% 0% 100% 0%)',
  above: 'inset(100% 0% 0% 0%)',
  left: 'inset(0% 100% 0% 0%)',
  open: 'inset(-10% -10% -10% -10%)',
};

function div(className) {
  const el = document.createElement('div');
  el.className = className;
  return el;
}

function chartUrl(chart) {
  return new URL(`./lottie/${chart.file}`, import.meta.url).href;
}

function looksLikeStat(text) {
  return /\d/.test(text) && text.length <= 24;
}

function hasContent(cell) {
  return cell.textContent.trim() || cell.querySelector('picture, img, svg');
}

/**
 * When the author did not emphasise anything, wrap the trailing unit (e.g. "M+") or the
 * emphasised part of a ratio ("1 in 3", "1/3") as suffix. Figures are static text, as on
 * the source (no count-up).
 */
function decorateValue(value) {
  const plain = value.textContent.trim();
  const m = !value.querySelector('em, strong') && (plain.match(/^(\d[\d.,]*\s+in\s+)(\d[\d.,]*)$/i)
    || plain.match(/^(\d[\d.,]*\s*\/\s*)(\d[\d.,]*)$/)
    || plain.match(/^([\d.,]+)\s*([^\d\s][^\d]*)$/));
  if (m) {
    const [, numText, suffixText] = m;
    const num = document.createElement('span');
    num.textContent = numText;
    const suffix = document.createElement('span');
    suffix.className = 'stats-suffix';
    suffix.textContent = suffixText;
    value.replaceChildren(num, suffix);
  }
  // the number is its own inline box, so a long figure may break before its unit
  const walker = document.createTreeWalker(value, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const found = node.textContent.match(/\d[\d,]*(\.\d+)?/);
    if (found) {
      const [digits] = found;
      const box = document.createElement('span');
      box.className = 'stats-number';
      box.textContent = digits;
      node.replaceWith(
        node.textContent.slice(0, found.index),
        box,
        node.textContent.slice(found.index + digits.length),
      );
      break;
    }
  }
}

function buildStat(cells) {
  const item = div('stats-item');
  const value = document.createElement('p');
  value.className = 'stats-value';
  const caption = div('stats-caption');
  const media = div('stats-media');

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

/**
 * Loads a source Lottie into a container (svg renderer, no autoplay).
 * @returns {Promise<object>} the animation, resolved once its DOM is built
 */
async function mountChart(container, chart) {
  const lottie = await loadLottie();
  return new Promise((resolve, reject) => {
    const anim = lottie.loadAnimation({
      container,
      renderer: 'svg',
      loop: false,
      autoplay: false,
      path: chartUrl(chart),
      rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
    });
    anim.addEventListener('data_failed', () => {
      anim.destroy();
      reject(new Error(`stats: ${chart.file} failed to load`));
    });
    anim.addEventListener('DOMLoaded', () => {
      container.querySelector('svg')?.setAttribute('aria-hidden', 'true');
      resolve(anim);
    });
  });
}

/**
 * Default look with a single figure: the source "DataMorph_Alt" Lottie plays once when the
 * stat scrolls into view (no pin). The CSS bar chart stays as the fallback (reduced motion,
 * player or file failing to load).
 * @param {Element} item
 */
function initPlayOnceChart(item) {
  const container = div('stats-chart');
  container.setAttribute('aria-hidden', 'true');
  item.append(container);
  let animPromise;
  const load = () => {
    animPromise ||= mountChart(container, CHARTS.bars).then((anim) => {
      anim.goToAndStop(0, true);
      item.classList.add('stats-chart-loaded');
      return anim;
    }).catch(() => {
      container.remove();
      return null;
    });
    return animPromise;
  };
  // fetch a little ahead so the chart is ready (and empty) before it is seen
  const preload = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    preload.disconnect();
    load();
  }, { rootMargin: '0px 0px 300px 0px' });
  // source: plays once as soon as any part of the stat is visible
  const play = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    play.disconnect();
    load().then((anim) => anim?.play());
  }, { threshold: 0 });
  preload.observe(item);
  play.observe(item);
}

/**
 * Which looks get the pinned, scroll-scrubbed sequence (source .statComponent):
 * - heading-above-staggered (capabilities/audiences): one headline figure, then the rest;
 * - default look with intro CTAs and 4+ figures (home): three headline figures, then the rest.
 * The last (up to) three figures form the bottom group; the others are headline figures.
 * @returns {object|null} plan, or null to keep the static layout
 */
function sequencePlan(block, intro, items) {
  if (prefersReducedMotion()) return null;
  if (items.some((item) => item.querySelector('.stats-media'))) return null;
  const ctas = [...intro.children].filter((el) => {
    const links = el.querySelectorAll('a');
    return links.length === 1 && el.textContent.trim() === links[0].textContent.trim();
  });
  const staggered = block.classList.contains('heading-above-staggered');
  const plain = !LOOKS.some((look) => block.classList.contains(look));
  const home = plain && items.length >= 4 && ctas.length;
  if (!(staggered && items.length >= 2) && !home) return null;
  const rest = Math.min(3, items.length - 1);
  return { leads: items.slice(0, items.length - rest), figures: items.slice(-rest), ctas };
}

function sequenceFigure(item, cls) {
  const el = div(cls);
  const value = item.querySelector('.stats-value').cloneNode(true);
  value.className = `${cls}-value`;
  el.append(value);
  const caption = item.querySelector('.stats-caption')?.cloneNode(true);
  if (caption) {
    caption.className = `${cls}-caption`;
    el.append(caption);
  }
  return el;
}

/**
 * Builds the sequence markup from copies of the static stats (the static nodes are kept
 * aside as the fallback). CTAs exist twice, as on the source: beside the intro (desktop) and
 * inside the stage (mobile); CSS shows one per breakpoint.
 */
function buildSequence(intro, plan) {
  const seqIntro = intro.cloneNode(true);
  const introKids = [...intro.children];
  const sideCtas = plan.ctas.map((p) => seqIntro.children[introKids.indexOf(p)]);
  const copy = [...seqIntro.children].filter((el) => el.tagName === 'P' && !sideCtas.includes(el));
  const side = div('stats-ctas stats-ctas-side');
  side.append(...sideCtas);
  if (sideCtas.length) seqIntro.append(side);

  const stage = div('stats-stage');
  const rule = div('stats-rule');
  const leads = plan.leads.map((item) => sequenceFigure(item, 'stats-lead'));
  const chartKey = leads.length > 1 ? 'morph' : 'bars';
  const graph = div(`stats-graph stats-graph-${chartKey}`);
  graph.style.setProperty('--stats-graph-ratio', CHARTS[chartKey].ratio.toFixed(4));
  [rule, graph].forEach((el) => el.setAttribute('aria-hidden', 'true'));
  const group = div('stats-group');
  const figures = plan.figures.map((item) => {
    const figure = sequenceFigure(item, 'stats-figure');
    figure.append(div('stats-figure-bar'));
    return figure;
  });
  group.append(...figures);
  const stageCtas = plan.ctas.map((p) => p.cloneNode(true));
  const below = div('stats-ctas stats-ctas-stage');
  below.append(...stageCtas);
  stage.append(rule, ...leads, graph, group);
  if (stageCtas.length) stage.append(below);

  const links = (ps) => ps.map((p) => p.querySelector('a'));
  [...links(sideCtas), ...links(stageCtas)].forEach((a) => a.classList.add('button', 'primary'));

  return {
    nodes: [seqIntro, stage],
    parts: {
      copy,
      rule,
      leads: leads.map((el) => [...el.children]),
      graph,
      chart: CHARTS[chartKey],
      figures,
      bars: figures.map((el) => el.querySelector('.stats-figure-bar')),
      sideCtas: links(sideCtas),
      stageCtas: links(stageCtas),
    },
  };
}

/**
 * Source timeline (bundle: statComponent; ScrollTrigger pin top top, +650px per headline
 * figure plus one for the bottom group, scrub 5). Units, with n headline figures (home 3,
 * audiences 1) and the step T = n (n > 1) or 1.5 (n = 1):
 *   0-1, i-(i+1)  Lottie frames 0 -> 30 (-> 48 -> 85), power2.inOut
 *   i-(i+0.5)     figure i-1 + caption clip up and out, figure i rises in (clip from below)
 *   n-1           first CTA wipes in L->R (desktop 0.3, mobile 1)
 *   T-(T+0.5)     last headline figure fades up (n > 1), graph fades up, rule fades down,
 *                 first CTA leaves, intro copy rises in again (mobile: clips out and collapses)
 *   T-(T+1.5)     bottom figures fade up (0.5 each, stagger 0.5)
 *   T+1.8-        bars clip in from below (0.3 each, stagger 0.3)
 *   T+0.5-(T+1)   last CTA wipes in (mobile: T-(T+0.5))
 * The source's second, conflicting bar tween on pages without a third headline figure is a
 * bug and is not reproduced.
 */
function buildTimeline({
  block, gsap, ScrollTrigger, parts, chartState, desktop,
}) {
  const {
    copy, rule, leads, graph, chart, figures, bars, sideCtas, stageCtas,
  } = parts;
  const ease = 'power2.inOut';
  const opts = { immediateRender: false };
  const n = leads.length;
  const ctas = desktop ? sideCtas : stageCtas;
  const earlyCta = n > 1 && ctas.length > 1 ? ctas[0] : null;
  const lastCta = ctas.length ? ctas[ctas.length - 1] : null;

  [
    [leads.slice(1).flat(), { y: 0, yPercent: 100, clipPath: CLIP.below }],
    [figures, { opacity: 0, y: 100 }],
    [bars, { clipPath: CLIP.above }],
    [ctas, { clipPath: CLIP.left }],
  ].forEach(([els, vars]) => els.length && gsap.set(els, vars));

  // the source pins its whole 100vh section; ours does that when the block has it to itself
  const section = block.closest('.section');
  const alone = section && [...section.children].every((el) => el.contains(block));
  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: alone ? section : block,
      start: 'top top',
      end: `+=${650 * (n + 1)}`,
      pin: block,
      scrub: 5,
      anticipatePin: 1,
    },
  });

  const showFrame = () => chartState.anim?.goToAndStop(Math.round(chartState.frame), true);
  const frameStep = (from, to, at) => tl.fromTo(chartState, { frame: from }, {
    frame: to, duration: 1, ease, onUpdate: showFrame, ...opts,
  }, at);
  const leave = (els, at) => tl.fromTo(els, { yPercent: 0, clipPath: CLIP.shown }, {
    yPercent: -100, clipPath: CLIP.above, duration: 0.5, ease, ...opts,
  }, at);
  const enter = (els, at) => tl.fromTo(els, { yPercent: 100, clipPath: CLIP.below }, {
    yPercent: 0, clipPath: CLIP.shown, duration: 0.5, ease, ...opts,
  }, at);
  const wipe = (el, at, duration, to = desktop ? CLIP.open : CLIP.shown) => el && tl.fromTo(
    el,
    { clipPath: CLIP.left },
    {
      clipPath: to, duration, ease, ...opts,
    },
    at,
  );

  frameStep(chart.frames[0], chart.frames[1], 0);
  if (n === 1) leave(leads[0], 1);
  for (let i = 1; i < n; i += 1) {
    leave(leads[i - 1], i);
    enter(leads[i], i);
    if (chart.frames[i + 1] !== undefined) frameStep(chart.frames[i], chart.frames[i + 1], i);
  }
  const step = n > 1 ? n : 1.5;

  if (earlyCta) {
    wipe(earlyCta, n - 1, desktop ? 0.3 : 1);
    if (desktop) {
      tl.fromTo(earlyCta, { clipPath: CLIP.open }, {
        clipPath: CLIP.left, duration: 0.5, ease, ...opts,
      }, step);
    } else {
      tl.fromTo(earlyCta, { opacity: 1 }, {
        opacity: 0, duration: 0.5, ease, ...opts,
      }, step);
    }
  }
  if (n > 1) {
    tl.fromTo(leads[n - 1], { opacity: 1, y: 0 }, {
      opacity: 0, y: -100, duration: 0.5, ...opts,
    }, step);
  }
  if (copy.length) {
    if (desktop) {
      tl.fromTo(copy, { y: 100, clipPath: CLIP.below }, {
        y: 0, clipPath: CLIP.shown, duration: 0.5, ease, ...opts,
      }, step);
    } else {
      // source: the copy is swapped out at once and its mobile replacement is hidden
      tl.set(copy, { display: 'none' }, step);
    }
  }
  tl.fromTo(graph, { opacity: 1, y: 0 }, {
    opacity: 0, y: -100, duration: 0.5, ease, ...opts,
  }, step)
    .fromTo(rule, { opacity: 1, y: 0 }, {
      opacity: 0, y: 90, duration: 0.5, ease, ...opts,
    }, step)
    .fromTo(figures, { opacity: 0, y: 100 }, {
      opacity: 1, y: 0, duration: 0.5, stagger: 0.5, ease, ...opts,
    }, step);
  if (lastCta) wipe(lastCta, desktop ? step + 0.5 : step, 0.5);
  const barsAt = step + 0.5 * figures.length + 0.3;
  tl.fromTo(bars, { clipPath: CLIP.above }, {
    clipPath: CLIP.shown, duration: 0.3, stagger: 0.3, ease, ...opts,
  }, barsAt);
  // source: a closing 0.3 tween (.cta-section) keeps the bars from ending on the last pixel
  tl.to({}, { duration: 0.3 }, barsAt + 0.3 * bars.length);

  // keyboard: a focused CTA scrolls the pin to where that CTA is shown
  const total = tl.duration();
  const focusAt = (unit) => () => {
    const st = tl.scrollTrigger;
    window.scrollTo(0, st.start + ((st.end - st.start) * unit) / total);
    ScrollTrigger.update();
    st.getTween()?.progress(1);
  };
  const handlers = [];
  if (earlyCta) handlers.push([earlyCta, focusAt(n - 0.5)]);
  if (lastCta) handlers.push([lastCta, focusAt(total)]);
  handlers.forEach(([el, fn]) => el.addEventListener('focus', fn));

  // a rebuilt sequence (breakpoint change) starts where the page already is
  tl.progress(tl.scrollTrigger.progress);
  return () => handlers.forEach(([el, fn]) => el.removeEventListener('focus', fn));
}

/**
 * Drives the pinned sequence; GSAP failing restores the static layout.
 */
async function initSequence(block, staticNodes, parts) {
  let motion;
  try {
    motion = await loadMotion();
  } catch (e) {
    block.classList.remove('stats-sequence');
    block.replaceChildren(...staticNodes);
    return;
  }
  const { gsap, ScrollTrigger } = motion;
  const chartState = { frame: parts.chart.frames[0], anim: null };
  mountChart(parts.graph, parts.chart).then((anim) => {
    chartState.anim = anim;
    anim.goToAndStop(Math.round(chartState.frame), true);
  }).catch(() => parts.graph.replaceChildren());

  gsap.matchMedia().add({ desktop: DESKTOP, mobile: MOBILE }, (ctx) => buildTimeline({
    block, gsap, ScrollTrigger, parts, chartState, desktop: ctx.conditions.desktop,
  }));
  ScrollTrigger.sort();
  ScrollTrigger.refresh();
}

/**
 * Stats: optional intro (heading + copy) and one or more large statistics.
 * - A cell with a heading, or text that is not a figure, is intro copy.
 * - Every other row is one stat: figure, caption, optional chart/image, in
 *   separate cells or as consecutive paragraphs in one cell.
 * Options: `row` (stats in a row, no intro column), `heading-above`
 * (intro stacked above a row of stats), `heading-above-staggered` (same, stats offset).
 * The home look (intro with CTAs, 4+ figures) and `heading-above-staggered` play the source's
 * pinned, scroll-scrubbed sequence unless the visitor prefers reduced motion.
 * @param {Element} block
 */
export default function decorate(block) {
  const intro = div('stats-intro');
  const list = div('stats-list');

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

  const items = [...list.children];
  const plan = sequencePlan(block, intro, items);
  if (plan) {
    const { nodes, parts } = buildSequence(intro, plan);
    block.classList.add('stats-sequence');
    block.replaceChildren(...nodes);
    initSequence(block, children, parts);
    return;
  }

  const single = !LOOKS.some((look) => block.classList.contains(look)) && items.length === 1;
  if (single && !items[0].querySelector('.stats-media') && !prefersReducedMotion()) {
    initPlayOnceChart(items[0]);
  }
}
