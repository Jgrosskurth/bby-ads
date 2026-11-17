/**
 * Fetches the footer fragment.
 * Metadata-independent dual fetch: /content (local preview) first, then the
 * site root (DA / EDS preview and live).
 * @returns {Promise<HTMLElement|null>} wrapper holding the fragment sections
 */
async function fetchFooterFragment() {
  let resp = await fetch('/content/footer.plain.html');
  if (!resp.ok) resp = await fetch('/footer.plain.html');
  if (!resp.ok) return null;

  const wrapper = document.createElement('div');
  wrapper.innerHTML = await resp.text();

  // resolve relative media (images/x.png, ./media_x.png) against the fragment url
  const base = resp.url || window.location.href;
  wrapper.querySelectorAll('img[src]').forEach((img) => {
    img.src = new URL(img.getAttribute('src'), base).href;
  });
  wrapper.querySelectorAll('source[srcset]').forEach((source) => {
    source.srcset = new URL(source.getAttribute('srcset'), base).href;
  });
  return wrapper;
}

/**
 * Returns true when the paragraph holds nothing but one link.
 * @param {Element} p paragraph
 */
function isLinkOnly(p) {
  const a = p.querySelector(':scope > a');
  return !!a && p.children.length === 1 && p.textContent.trim() === a.textContent.trim();
}

/**
 * Returns true when the paragraph holds nothing but media.
 * @param {Element} p paragraph
 */
function isMediaOnly(p) {
  return !!p.querySelector('img, picture') && !p.textContent.trim() && !p.querySelector('a');
}

/**
 * Opens links to other sites in a new tab; site links stay in the same tab.
 * @param {Element} root container
 */
function decorateLinks(root) {
  root.querySelectorAll('a[href]').forEach((a) => {
    const url = new URL(a.href, window.location.href);
    if (a.title && !a.getAttribute('aria-label')) a.setAttribute('aria-label', a.title);
    if (url.origin !== window.location.origin && url.protocol.startsWith('http')) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
  });
}

/**
 * Promo band: heading, copy and call to action on one side, media on the other.
 * @param {Element} section fragment section
 */
function decoratePromo(section) {
  section.className = 'footer-promo';
  const text = document.createElement('div');
  text.className = 'footer-promo-text';
  const media = document.createElement('div');
  media.className = 'footer-promo-media';

  [...section.children].forEach((el) => {
    if (el.tagName === 'P' && isMediaOnly(el)) {
      el.querySelectorAll('img').forEach((img) => {
        img.loading = 'lazy';
        if (!img.alt) img.setAttribute('role', 'presentation');
      });
      media.append(el);
      return;
    }
    if (el.tagName === 'P' && isLinkOnly(el)) {
      el.className = 'footer-cta';
      el.querySelector('a').className = 'footer-cta-link';
    }
    text.append(el);
  });

  section.textContent = '';
  section.append(text);
  if (media.children.length) section.append(media);
}

/**
 * Link band: list of footer links laid out as a grid.
 * @param {Element} section fragment section
 */
function decorateLinkList(section) {
  section.className = 'footer-links';
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'Footer navigation');
  while (section.firstChild) nav.append(section.firstChild);
  section.append(nav);
}

/**
 * Bottom row: copyright text plus icon links (social).
 * @param {Element} section fragment section
 */
function decorateBottom(section) {
  section.className = 'footer-bottom';
  [...section.children].forEach((el) => {
    if (el.querySelector('a img, a picture, a .icon')) {
      el.classList.add('footer-social');
      el.querySelectorAll('img').forEach((img) => { img.loading = 'lazy'; });
    } else {
      el.classList.add('footer-copyright');
    }
  });
}

/**
 * loads and decorates the footer
 * @param {Element} block The footer block element
 */
export default async function decorate(block) {
  const fragment = await fetchFooterFragment();
  block.textContent = '';
  if (!fragment) return;

  const panel = document.createElement('div');
  panel.className = 'footer-panel';
  const inner = document.createElement('div');
  inner.className = 'footer-inner';

  const dots = document.createElement('div');
  dots.className = 'footer-dots';
  dots.setAttribute('aria-hidden', 'true');
  inner.append(dots);

  [...fragment.children].forEach((section) => {
    if (section.tagName !== 'DIV') return;
    if (section.querySelector('h1, h2, h3, h4, h5, h6')) decoratePromo(section);
    else if (section.querySelector(':scope > ul, :scope > ol')) decorateLinkList(section);
    else decorateBottom(section);
    inner.append(section);
  });

  decorateLinks(inner);
  panel.append(inner);
  block.append(panel);
}
