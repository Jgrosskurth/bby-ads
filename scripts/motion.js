/*
 * Shared motion foundation: lazy loaders for GSAP + ScrollTrigger and lottie-web.
 * Source: bestbuyads.com runs GSAP 3.13 + ScrollTrigger and lottie-web for its scroll scenes.
 *
 * Blocks import from '../../scripts/motion.js':
 *   const { gsap, ScrollTrigger } = await loadMotion();
 *   const lottie = await loadLottie();
 * Every loader resolves the same instance on repeat calls; scripts are fetched once.
 */
import { loadScript } from './aem.js';

const LOTTIE_SRC = 'https://cdn.jsdelivr.net/npm/lottie-web@5.13.0/build/player/lottie_light.min.js';
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

let motionPromise;
let lottiePromise;

/**
 * Whether the visitor asked for reduced motion.
 * @returns {boolean}
 */
export function prefersReducedMotion() {
  return reducedMotionQuery.matches;
}

/**
 * Lazy sections, images and fonts keep changing the page height after blocks set up their
 * triggers; refresh ScrollTrigger once the document height settles.
 * @param {object} ScrollTrigger
 */
function watchLayout(ScrollTrigger) {
  if (!('ResizeObserver' in window)) return;
  let timer;
  let lastHeight = document.body.scrollHeight;
  new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const height = document.body.scrollHeight;
      if (height === lastHeight) return;
      lastHeight = height;
      ScrollTrigger.refresh();
    }, 200);
  }).observe(document.body);
}

/**
 * Loads GSAP 3.13 and ScrollTrigger (self-hosted under /scripts/vendor/) once and registers
 * the plugin.
 * @returns {Promise<{gsap: object, ScrollTrigger: object}>}
 */
export function loadMotion() {
  if (!motionPromise) {
    motionPromise = (async () => {
      const base = `${window.hlx?.codeBasePath || ''}/scripts/vendor`;
      if (!window.gsap) await loadScript(`${base}/gsap.min.js`);
      if (!window.ScrollTrigger) await loadScript(`${base}/ScrollTrigger.min.js`);
      const { gsap, ScrollTrigger } = window;
      if (!gsap || !ScrollTrigger) throw new Error('GSAP failed to load');
      gsap.registerPlugin(ScrollTrigger);
      watchLayout(ScrollTrigger);
      return { gsap, ScrollTrigger };
    })();
  }
  return motionPromise;
}

/**
 * Loads the lottie-web light player (SVG renderer) once.
 * @returns {Promise<object>} the lottie global
 */
export function loadLottie() {
  if (!lottiePromise) {
    lottiePromise = (async () => {
      if (!window.lottie) await loadScript(LOTTIE_SRC);
      if (!window.lottie) throw new Error('lottie-web failed to load');
      return window.lottie;
    })();
  }
  return lottiePromise;
}
