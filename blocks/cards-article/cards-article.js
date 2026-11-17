import { createOptimizedPicture } from '../../scripts/aem.js';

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
}
