const STORAGE_KEY = 'announcement-bar-dismissed';

function hashText(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash * 31) + text.charCodeAt(i)) % 2147483647;
  }
  return String(hash);
}

/**
 * Announcement bar: one line of text with an optional link, dismissible.
 * Authors may add extra rows/cells; all content is merged into one line.
 * @param {Element} block
 */
export default function decorate(block) {
  const content = document.createElement('div');
  content.className = 'announcement-bar-content';
  [...block.querySelectorAll(':scope > div > div')].forEach((cell) => {
    while (cell.firstChild) content.append(cell.firstChild);
  });
  // drop empty paragraphs authors may leave behind
  content.querySelectorAll('p').forEach((p) => {
    if (!p.textContent.trim() && !p.querySelector('img, picture')) p.remove();
  });
  content.querySelectorAll('a').forEach((a) => a.classList.add('announcement-bar-link'));

  const text = content.textContent.trim();
  if (!text) {
    block.closest('.section')?.classList.add('announcement-bar-empty');
    block.remove();
    return;
  }

  const key = hashText(text);
  try {
    if (window.sessionStorage.getItem(STORAGE_KEY) === key) {
      block.hidden = true;
      return;
    }
  } catch (e) {
    // storage unavailable; always show
  }

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'announcement-bar-close';
  close.setAttribute('aria-label', 'Dismiss announcement');
  close.addEventListener('click', () => {
    block.hidden = true;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, key);
    } catch (e) {
      // ignore
    }
  });

  block.setAttribute('role', 'region');
  block.setAttribute('aria-label', 'Announcement');
  block.replaceChildren(content, close);
}
