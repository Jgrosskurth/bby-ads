import { createOptimizedPicture } from '../../scripts/aem.js';

/**
 * Featured item columns: label + title (+ optional link) beside an image.
 * Cells may come in any order; a cell with only media is the image column.
 * A short first paragraph before the heading becomes the eyebrow label.
 * @param {Element} block
 */
export default function decorate(block) {
  [...block.children].forEach((row) => {
    row.classList.add('columns-featured-row');
    [...row.children].forEach((cell) => {
      const hasMedia = cell.querySelector('picture, img');
      if (!cell.textContent.trim() && !hasMedia) {
        cell.remove();
        return;
      }
      if (hasMedia && !cell.textContent.trim()) {
        cell.classList.add('columns-featured-media');
        return;
      }
      cell.classList.add('columns-featured-text');
      const heading = cell.querySelector('h1, h2, h3, h4, h5, h6');
      const first = cell.firstElementChild;
      if (heading && first && first.tagName === 'P' && [...cell.children].indexOf(heading) > 0) {
        first.classList.add('columns-featured-eyebrow');
      }
      // a media element inside a text cell is split into its own column
      const pic = cell.querySelector('picture');
      if (pic && !row.querySelector('.columns-featured-media')) {
        const media = document.createElement('div');
        media.className = 'columns-featured-media';
        const holder = pic.closest('p') || pic;
        media.append(pic);
        if (holder !== pic && !holder.textContent.trim()) holder.remove();
        row.append(media);
      }
    });
    if (!row.children.length) row.remove();

    // the image links to the featured item too, like the source (a.right-img)
    const media = row.querySelector('.columns-featured-media');
    const titleLink = row.querySelector('.columns-featured-text :is(h1, h2, h3, h4, h5, h6) a[href]');
    if (media && titleLink && !media.querySelector('a')) {
      const link = document.createElement('a');
      link.href = titleLink.href;
      link.tabIndex = -1;
      link.setAttribute('aria-hidden', 'true');
      link.append(...media.childNodes);
      media.append(link);
    }
  });

  block.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '900' }]));
  });
}
