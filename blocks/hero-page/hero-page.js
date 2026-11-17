import { createOptimizedPicture } from '../../scripts/aem.js';

const HEADING = 'h1, h2, h3, h4, h5, h6';

function isLinksOnly(el) {
  const links = el.querySelectorAll('a');
  if (!links.length) return false;
  const linkText = [...links].map((a) => a.textContent).join('');
  // allow separators such as "|" between links
  return el.textContent.replace(/[|•·\s]/g, '').length <= linkText.replace(/\s/g, '').length;
}

/**
 * Page hero: optional eyebrow, headline, optional intro copy, optional row of
 * in-page links, and an optional framed image. Content may be authored in one
 * cell or split across cells/rows; a cell holding only a picture is the image.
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
  const afterTitle = heading ? [] : [...content.children];
  if (heading) {
    let next = heading.nextElementSibling;
    while (next) {
      afterTitle.push(next);
      next = next.nextElementSibling;
    }
  }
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
