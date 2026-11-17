/*
 * Page theme controller.
 * Source: bestbuyads.com repaints the whole page dark (#1D252C) or light (#F0F0F0) depending on
 * which section is in view. Sections authored with style dark / light are triggers; gradient
 * and unstyled sections leave the theme as it is.
 *
 * The theme is applied as body.theme-dark / body.theme-light (colours live in styles.css) and
 * announced with document event `bbyads:theme` ({ detail: { theme } }). No GSAP dependency.
 */

const THEMES = {
  dark: 'dark',
  light: 'light',
  highlight: 'light',
};
const SETTLE_MS = 150;

let current = null;

/**
 * Share of an element that is inside the viewport (0-100).
 * Source: Qa() in the site bundle measures against the element's own height. The source pins
 * its tall sections to 100vh; ours scroll freely, so a section taller than the viewport is
 * measured against the viewport height instead (otherwise it could never pass 50%).
 * @param {Element} el
 * @returns {number}
 */
function visiblePercent(el) {
  const rect = el.getBoundingClientRect();
  if (!rect.height) return 0;
  const viewport = window.innerHeight || document.documentElement.clientHeight;
  const visible = Math.max(0, Math.min(rect.bottom, viewport) - Math.max(rect.top, 0));
  return Math.min(100, (visible / Math.min(rect.height, viewport)) * 100);
}

/**
 * The authored theme of a section, if it is a trigger.
 * @param {Element} section
 * @returns {'dark'|'light'|null}
 */
function sectionTheme(section) {
  const key = Object.keys(THEMES).find((cls) => section.classList.contains(cls));
  return key ? THEMES[key] : null;
}

/**
 * How much of a section must be visible before it sets the theme.
 * Source: 50% default, 20% audienceComponent, 99% insight/listing heroes, 2% insight card grids.
 * @param {Element} section
 * @returns {number} percent
 */
function threshold(section) {
  if (section.querySelector('.audience-cloud')) return 20;
  if (section.querySelector('.columns-featured')) return 99;
  const cards = [...section.querySelectorAll('.cards-article')]
    .reduce((n, block) => n + (block.querySelectorAll('.cards-article-card').length
      || block.children.length), 0);
  if (cards >= 4) return 2;
  return 50;
}

/**
 * @returns {'dark'|'light'|null} the current page theme
 */
export function getTheme() {
  return current;
}

/**
 * Applies a page theme and announces it. No-op when unchanged.
 * Blocks running their own scroll scenes (pinned heroes) may call this directly.
 * @param {'dark'|'light'} theme
 */
export function setTheme(theme) {
  if (theme !== 'dark' && theme !== 'light') return;
  if (theme === current) return;
  current = theme;
  document.body.classList.toggle('theme-dark', theme === 'dark');
  document.body.classList.toggle('theme-light', theme === 'light');
  document.dispatchEvent(new CustomEvent('bbyads:theme', { detail: { theme } }));
}

/**
 * Picks the theme from the sections in view: in DOM order, every trigger section that is
 * visible beyond its threshold wins; the last winner sets the theme.
 * @param {Element} [main]
 */
export function evaluateTheme(main = document.querySelector('main')) {
  if (!main) return;
  let winner = null;
  main.querySelectorAll(':scope > .section').forEach((section) => {
    const theme = sectionTheme(section);
    if (theme && visiblePercent(section) > threshold(section)) winner = theme;
  });
  // source: while the listing title hero (insightHeroComponent) is over 90% in view the page
  // stays dark, whatever else is visible
  const listingHero = main.querySelector('.section:has(.columns-featured) .hero-page');
  if (listingHero && visiblePercent(listingHero) > 90) {
    winner = sectionTheme(listingHero.closest('.section')) || 'dark';
  }
  if (winner) setTheme(winner);
}

/**
 * Sets the theme from the first section before the page appears (no flash, no transition).
 * Falls back to the first trigger section, then light.
 * @param {Element} main
 */
export function applyInitialTheme(main) {
  if (!main) return;
  const sections = [...main.querySelectorAll(':scope > .section')];
  const first = sections[0] && sectionTheme(sections[0]);
  const fallback = sections.map(sectionTheme).find(Boolean);
  setTheme(first || fallback || 'light');
}

/**
 * Evaluates the theme now, after scrolling stops (150ms, as on the source) and after resizes.
 * @param {Element} main
 */
export function initThemeController(main) {
  if (!main || main.dataset.themeController) return;
  main.dataset.themeController = 'true';
  let timer;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => evaluateTheme(main), SETTLE_MS);
  };
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  window.addEventListener('load', schedule);
  evaluateTheme(main);
}
