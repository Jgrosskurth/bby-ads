import { decorateIcons } from '../../scripts/aem.js';

const NETWORKS = [
  {
    id: 'linkedin',
    test: (href, text) => /linkedin/i.test(href) || /linkedin/i.test(text),
    label: 'Share on LinkedIn',
    icon: 'linkedin',
    url: (page) => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(page)}`,
  },
  {
    id: 'email',
    test: (href, text) => /^mailto:/i.test(href) || /e-?mail/i.test(text),
    label: 'Share by email',
    icon: 'email',
    // keep an authored subject (e.g. "Check out this article from …"), share the current page
    url: (page, title, href) => {
      const authored = new URLSearchParams((href.split('?')[1] || '')).get('subject');
      return `mailto:?subject=${encodeURIComponent(authored || title)}&body=${encodeURIComponent(`${title}:\n${page}`)}`;
    },
  },
  {
    id: 'facebook',
    test: (href, text) => /facebook/i.test(href) || /facebook/i.test(text),
    label: 'Share on Facebook',
    url: (page) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(page)}`,
  },
  {
    id: 'x',
    test: (href, text) => /(twitter\.com|x\.com)/i.test(href) || /^(x|twitter)$/i.test(text),
    label: 'Share on X',
    url: (page, title) => `https://x.com/intent/tweet?url=${encodeURIComponent(page)}&text=${encodeURIComponent(title)}`,
  },
];

/**
 * Article meta and share bar.
 * Two-cell rows are label/value pairs (e.g. `Category | Audio`, `Read Time | 3 minutes`).
 * Rows containing links are share links; LinkedIn, email, Facebook and X links are
 * rewritten to share the current page. A heading or text-only single cell becomes
 * the share label (e.g. "Share this article").
 * @param {Element} block
 */
export default function decorate(block) {
  const meta = document.createElement('dl');
  meta.className = 'share-bar-meta';
  const share = document.createElement('div');
  share.className = 'share-bar-share';
  const shareList = document.createElement('ul');
  shareList.className = 'share-bar-links';
  let shareLabel = null;

  const page = window.location.href.split('#')[0];
  const { title } = document;

  [...block.children].forEach((row) => {
    const cells = [...row.children].filter((c) => c.textContent.trim() || c.querySelector('a, img, svg, .icon'));
    if (!cells.length) return;
    const links = [...row.querySelectorAll('a[href]')];

    if (links.length) {
      links.forEach((a) => {
        const network = NETWORKS.find((n) => n.test(a.getAttribute('href') || '', a.textContent.trim()));
        if (network) {
          a.href = network.url(page, title, a.getAttribute('href') || '');
          a.classList.add(`share-bar-${network.id}`);
          a.setAttribute('aria-label', network.label);
          if (network.icon && !a.querySelector('img, svg, .icon')) {
            const icon = document.createElement('span');
            icon.className = `icon icon-${network.icon}`;
            a.replaceChildren(icon);
            a.removeAttribute('title');
          }
        }
        if (/^https?:/i.test(a.href) && new URL(a.href).origin !== window.location.origin) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        a.classList.remove('button');
        a.parentElement?.classList.remove('button-container');
        const li = document.createElement('li');
        li.append(a);
        shareList.append(li);
      });
      // remaining non-link text in the row is the share label
      const leftover = row.textContent.trim();
      if (leftover && !shareLabel) {
        shareLabel = document.createElement('p');
        shareLabel.className = 'share-bar-label';
        shareLabel.textContent = leftover;
      }
      return;
    }

    if (cells.length >= 2) {
      const dt = document.createElement('dt');
      dt.textContent = cells[0].textContent.trim().replace(/:\s*$/, '');
      const dd = document.createElement('dd');
      while (cells[1].firstChild) dd.append(cells[1].firstChild);
      const item = document.createElement('div');
      item.className = 'share-bar-meta-item';
      item.append(dt, dd);
      meta.append(item);
      return;
    }

    // single cell "Label: value" or a share label
    const text = cells[0].textContent.trim();
    const match = text.match(/^([^:]{1,40}):\s*(.+)$/);
    if (match) {
      const item = document.createElement('div');
      item.className = 'share-bar-meta-item';
      const dt = document.createElement('dt');
      dt.textContent = match[1].trim();
      const dd = document.createElement('dd');
      dd.textContent = match[2].trim();
      item.append(dt, dd);
      meta.append(item);
    } else if (!shareLabel) {
      shareLabel = document.createElement('p');
      shareLabel.className = 'share-bar-label';
      shareLabel.textContent = text;
    }
  });

  const children = [];
  if (meta.children.length) children.push(meta);
  if (shareList.children.length) {
    if (shareLabel) share.append(shareLabel);
    share.append(shareList);
    children.push(share);
  } else if (shareLabel) {
    children.push(shareLabel);
  }
  block.replaceChildren(...children);
  decorateIcons(block);
}
