import { createOptimizedPicture } from '../../scripts/aem.js';
import { prefersReducedMotion } from '../../scripts/motion.js';

const VISIBLE = 0.1;
const STAGGER_MS = 75;
const FADE = 'cards-article-fade';
const SHOWN = 'is-shown';

const isVisible = (entry) => entry.isIntersecting && entry.intersectionRatio >= VISIBLE - 0.001;

/**
 * Source .fadeUp (bestbuyads.com Za()): cards rise 100px and fade in once 10% is visible.
 * - row of cards / logo row (.article-carousel-component): the whole section is watched;
 *   cards show with a 75ms stagger and hide again below 10%, so the effect replays.
 * - listing grid (.insightCardWrapper .cardItem): each card is watched on its own and shows
 *   once.
 * - profile grid (/wegotnext speakers, one .adsDetailComponent each): only the image fades
 *   (.ads-img-container); each is watched on its own and replays.
 * The hidden state is only applied here, so cards stay visible without JS or with reduced
 * motion.
 * @param {Element} block
 * @param {Element[]} cards
 */
function setupFadeUp(block, cards) {
  if (!cards.length || block.classList.contains('no-images') || prefersReducedMotion()) return;
  if (!('IntersectionObserver' in window)) return;

  const show = (el) => el.classList.add(SHOWN);
  const hide = (el) => el.classList.remove(SHOWN);

  if (cards.length >= 4) {
    const linked = cards.some((card) => card.classList.contains('cards-article-card-linked'));
    const items = linked ? cards
      : cards.map((card) => card.querySelector('.cards-article-card-image') || card);
    block.dataset.fade = 'grid';
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (isVisible(entry)) {
          show(entry.target);
          if (linked) observer.unobserve(entry.target);
        } else if (!linked) {
          hide(entry.target);
        }
      });
    }, { threshold: VISIBLE });
    items.forEach((el) => {
      el.classList.add(FADE);
      observer.observe(el);
    });
    return;
  }

  block.dataset.fade = 'row';
  cards.forEach((card) => card.classList.add(FADE));
  const target = block.closest('.section') || block;
  let timers = [];
  const observer = new IntersectionObserver((entries) => {
    const entry = entries[entries.length - 1];
    timers.forEach(clearTimeout);
    timers = [];
    if (isVisible(entry)) {
      cards.forEach((card, i) => {
        timers.push(setTimeout(() => show(card), i * STAGGER_MS));
      });
    } else {
      cards.forEach(hide);
    }
  }, { threshold: VISIBLE });
  observer.observe(target);
}

/**
 * Article teaser cards: one row per card (image cell optional, body cell with
 * headline, optional text and link). Option `no-images` drops image cells and
 * renders text teasers only.
 * @param {Element} block
 */
export default function decorate(block) {
  const noImages = block.classList.contains('no-images');
  const ul = document.createElement('ul');

  [...block.children].forEach((row) => {
    const cells = [...row.children].filter((cell) => cell.textContent.trim() || cell.querySelector('picture, img'));
    if (!cells.length) return;

    const li = document.createElement('li');
    li.className = 'cards-article-card';
    const body = document.createElement('div');
    body.className = 'cards-article-card-body';

    cells.forEach((cell) => {
      const pic = cell.querySelector('picture');
      const isImageOnly = pic && !cell.textContent.trim();
      if (isImageOnly) {
        if (noImages) return;
        if (!li.querySelector('.cards-article-card-image')) {
          cell.className = 'cards-article-card-image';
          li.append(cell);
        }
        return;
      }
      if (noImages) {
        cell.querySelectorAll('picture').forEach((p) => (p.closest('p') || p).remove());
      }
      while (cell.firstChild) body.append(cell.firstChild);
    });

    if (!body.textContent.trim() && !li.children.length) return;

    // a single destination link makes the whole card clickable
    const links = [...body.querySelectorAll('a[href]')];
    const hrefs = [...new Set(links.map((a) => a.href))];
    if (hrefs.length === 1) {
      li.classList.add('cards-article-card-linked');
      links[0].classList.add('cards-article-card-link');
    }

    // image without a headline = brand/press logo card (source capabilities carousel)
    if (li.querySelector('.cards-article-card-image') && !body.querySelector('h1, h2, h3, h4, h5, h6')) {
      li.classList.add('cards-article-card-logo');
    }

    if (body.textContent.trim() || body.querySelector('picture, img')) li.append(body);
    ul.append(li);
  });

  ul.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });

  block.replaceChildren(ul);
  setupFadeUp(block, [...ul.children]);
}
