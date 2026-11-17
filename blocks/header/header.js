// header: announcement banner + fixed bar (logo, menu toggle) + full-screen menu panel.
// All copy comes from the nav fragment; this file only builds controls and behavior.

const isDesktop = window.matchMedia('(width >= 900px)');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const BANNER_KEY = 'nav-banner-dismissed';

/**
 * Fetches the nav fragment. Metadata-independent: /content first (local preview),
 * then the site root (DA / EDS).
 * @returns {Promise<HTMLElement|null>} container holding the fragment sections
 */
async function fetchNav() {
  let resp = await fetch('/content/nav.plain.html');
  if (!resp.ok) resp = await fetch('/nav.plain.html');
  if (!resp.ok) return null;
  const container = document.createElement('div');
  container.innerHTML = await resp.text();
  // image paths in the fragment are relative to the fragment, not the page
  const base = new URL(resp.url || '/nav.plain.html', window.location.href);
  container.querySelectorAll('img[src]').forEach((img) => {
    img.src = new URL(img.getAttribute('src'), base).href;
  });
  return container;
}

function hashText(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash * 31) + text.charCodeAt(i)) % 2147483647;
  }
  return String(hash);
}

function isExternal(a) {
  try {
    return new URL(a.href, window.location.href).origin !== window.location.origin;
  } catch (e) {
    return false;
  }
}

function markExternal(a) {
  if (!isExternal(a)) return;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
}

/**
 * Builds the dismissible announcement banner from a fragment section.
 * @param {Element} section fragment section
 */
function buildBanner(section) {
  const text = section.textContent.trim();
  if (!text) return null;
  const banner = document.createElement('div');
  banner.className = 'header-banner';
  banner.setAttribute('role', 'region');
  banner.setAttribute('aria-label', 'Announcement');
  const inner = document.createElement('div');
  inner.className = 'header-banner-inner';

  const content = document.createElement('div');
  content.className = 'header-banner-content';
  content.append(...section.childNodes);
  content.querySelectorAll('a').forEach(markExternal);

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'header-banner-close';
  close.setAttribute('aria-label', 'Close announcement');
  close.textContent = '×';

  inner.append(content, close);
  banner.append(inner);

  const key = hashText(text);
  try {
    if (window.sessionStorage.getItem(BANNER_KEY) === key) banner.hidden = true;
  } catch (e) {
    // storage unavailable: always show
  }
  close.addEventListener('click', () => {
    banner.hidden = true;
    try {
      window.sessionStorage.setItem(BANNER_KEY, key);
    } catch (e) {
      // ignore
    }
    window.dispatchEvent(new Event('scroll'));
  });
  return banner;
}

/**
 * Builds the brand link: logo image + full wordmark that collapses to the short one.
 * Expects a linked image, then up to two text paragraphs (full name, short name).
 * @param {Element} section fragment section
 */
function buildBrand(section) {
  const link = section.querySelector('a') || document.createElement('a');
  const brand = document.createElement('a');
  brand.className = 'nav-brand';
  brand.href = link.getAttribute('href') || '/';
  const img = section.querySelector('img');
  if (img) {
    img.loading = 'eager';
    img.className = 'nav-brand-logo';
    brand.append(img);
  }
  const [fullName, shortName] = [...section.querySelectorAll('p')]
    .filter((p) => !p.querySelector('img') && p.textContent.trim())
    .map((p) => p.textContent.trim());
  if (fullName) {
    const full = document.createElement('span');
    full.className = 'nav-brand-full';
    full.textContent = fullName;
    brand.append(full);
    brand.setAttribute('aria-label', fullName);
  }
  if (shortName) {
    const short = document.createElement('span');
    short.className = 'nav-brand-short';
    short.setAttribute('aria-hidden', 'true');
    short.textContent = shortName;
    brand.append(' ', short);
  }
  if (img && fullName) img.alt = '';
  return brand;
}

/**
 * Builds the menu panel from the primary section and any following sections.
 * @param {Element} primary fragment section with toggle labels + main list
 * @param {Element[]} extras fragment sections rendered as the bottom bar
 */
function buildPanel(primary, extras) {
  const panel = document.createElement('div');
  panel.className = 'nav-menu-panel';
  panel.id = 'nav-menu';

  const list = primary.querySelector('ul');
  if (list) {
    list.className = 'nav-primary';
    list.querySelectorAll('a').forEach(markExternal);
    panel.append(list);
  }

  // bottom bar: one full-width list; text links first (with separators), icons pushed right
  const bottom = document.createElement('ul');
  bottom.className = 'nav-secondary';
  extras.forEach((section) => {
    section.querySelectorAll(':scope > ul').forEach((ul) => {
      const iconOnly = [...ul.querySelectorAll('a')].every((a) => a.querySelector('img') && !a.textContent.trim());
      [...ul.children].forEach((li) => {
        li.className = iconOnly ? 'nav-secondary-social' : 'nav-secondary-link';
        li.querySelectorAll('a').forEach((a) => {
          markExternal(a);
          const img = a.querySelector('img');
          if (iconOnly) {
            if (img && !a.getAttribute('aria-label')) a.setAttribute('aria-label', img.alt);
          } else {
            if (isExternal(a)) a.classList.add('nav-link-external');
            if (img) img.className = 'nav-link-icon';
          }
        });
        bottom.append(li);
      });
    });
  });
  const textItems = [...bottom.querySelectorAll('.nav-secondary-link')];
  textItems.slice(0, -1).forEach((li) => li.classList.add('has-separator'));
  bottom.querySelector('.nav-secondary-social')?.classList.add('is-first-social');
  if (bottom.children.length) panel.append(bottom);
  return panel;
}

/**
 * loads and decorates the header
 * @param {Element} block The header block element
 */
export default async function decorate(block) {
  const fragment = await fetchNav();
  block.textContent = '';
  if (!fragment) return;

  const sections = [...fragment.children].filter((el) => el.tagName === 'DIV');
  // the brand section is the first one with an image; sections before it are banners
  let brandIndex = sections.findIndex((s) => s.querySelector('img'));
  if (brandIndex < 0) brandIndex = 0;
  const bannerSections = sections.slice(0, brandIndex);
  const brandSection = sections[brandIndex];
  const primarySection = sections.slice(brandIndex + 1).find((s) => s.querySelector('ul'));
  const extraSections = primarySection
    ? sections.slice(sections.indexOf(primarySection) + 1)
    : [];

  // toggle labels: first two text-only paragraphs of the primary section
  const labels = primarySection
    ? [...primarySection.querySelectorAll(':scope > p')].map((p) => p.textContent.trim()).filter(Boolean)
    : [];
  const openLabel = labels[0] || 'Menu';
  const closeLabel = labels[1] || openLabel;

  const banners = bannerSections.map(buildBanner).filter(Boolean);

  // nav: brand row, then the toggle and the panel it controls
  const nav = document.createElement('nav');
  nav.id = 'nav';
  nav.className = 'nav-bar';
  nav.setAttribute('aria-label', 'Main');

  const row = document.createElement('div');
  row.className = 'nav-row';
  nav.append(row);

  const brand = brandSection ? buildBrand(brandSection) : null;
  if (brand) row.append(brand);

  let panel = null;
  let toggle = null;
  if (primarySection) {
    panel = buildPanel(primarySection, extraSections);
    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'nav-toggle';
    toggle.setAttribute('aria-controls', panel.id);
    toggle.setAttribute('aria-expanded', 'false');
    toggle.textContent = openLabel;
    // toggle sits right before the panel it controls (focus order: toggle -> menu links)
    nav.append(toggle, panel);
  }

  const navWrapper = document.createElement('div');
  navWrapper.className = 'nav-wrapper';
  navWrapper.append(nav);

  // in-flow spacer reserves the bar height so the fixed bar never covers content
  const spacer = document.createElement('div');
  spacer.className = 'header-spacer';
  spacer.setAttribute('aria-hidden', 'true');

  block.append(...banners, spacer, navWrapper);

  const isOpen = () => navWrapper.classList.contains('is-open');

  function setOpen(open) {
    if (!toggle) return;
    navWrapper.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.textContent = open ? closeLabel : openLabel;
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    // closed panel is clipped away and inert: not focusable, not in the a11y tree
    panel.inert = !open;
    panel.setAttribute('aria-hidden', open ? 'false' : 'true');
    document.body.style.overflowY = open ? 'hidden' : '';
    navWrapper.classList.remove('is-hidden');
    window.dispatchEvent(new Event('scroll'));
  }

  if (toggle) {
    setOpen(false);
    toggle.addEventListener('click', () => setOpen(!isOpen()));
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && isOpen()) {
        setOpen(false);
        toggle.focus();
      }
    });
    // close the menu when crossing breakpoints so no stale state survives a resize
    isDesktop.addEventListener('change', () => setOpen(false));
  }

  // collapse the full wordmark to the short one shortly after load
  if (brand && brand.querySelector('.nav-brand-short')) {
    if (reduceMotion.matches) brand.classList.add('is-collapsed');
    else setTimeout(() => brand.classList.add('is-collapsed'), 1500);
  }

  // light bar on light pages: follows the page theme (scripts/theme.js), no pixel sampling
  const applyTheme = (theme) => navWrapper.classList.toggle('is-light', theme === 'light');
  applyTheme(document.body.classList.contains('theme-light') ? 'light' : 'dark');
  document.addEventListener('bbyads:theme', (e) => applyTheme(e.detail?.theme));

  // scroll behavior (source: window.onscroll in the site bundle): the bar follows the banner,
  // jumps out of view on any downward scroll and back on any upward scroll (no slide).
  // iPhone never hides it.
  const neverHide = /iPhone/i.test(navigator.userAgent);
  let lastY = window.scrollY;
  let ticking = false;
  function update() {
    ticking = false;
    const y = window.scrollY;
    const bannerHeight = banners.reduce((h, b) => h + (b.hidden ? 0 : b.offsetHeight), 0);
    const open = isOpen();
    navWrapper.style.top = open ? '0px' : `${Math.max(0, bannerHeight - y)}px`;

    if (open || neverHide || y <= 0) navWrapper.classList.remove('is-hidden');
    else if (y > lastY) navWrapper.classList.add('is-hidden');
    else if (y < lastY) navWrapper.classList.remove('is-hidden');
    lastY = y;
  }
  const requestUpdate = () => {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(update);
    }
  };
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  update();
}
