import { toClassName } from '../../scripts/aem.js';

/**
 * Section Metadata: applies its key/value rows to the enclosing section, then removes itself.
 * `Style` values become section classes (comma-separated); any other key becomes a
 * `data-<key>` attribute on the section.
 * @param {Element} block
 */
export default function decorate(block) {
  const section = block.closest('.section');
  if (section) {
    [...block.querySelectorAll(':scope > div')].forEach((row) => {
      const [keyCell, valueCell] = row.children;
      if (!keyCell || !valueCell) return;
      const key = toClassName(keyCell.textContent);
      const value = valueCell.textContent.trim();
      if (!key || !value) return;
      if (key === 'style') {
        value.split(',').map((v) => toClassName(v)).filter(Boolean)
          .forEach((cls) => section.classList.add(cls));
      } else {
        section.dataset[key.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
      }
    });
  }
  const wrapper = block.parentElement;
  block.remove();
  if (wrapper && wrapper.classList.contains('section-metadata-wrapper') && !wrapper.children.length) {
    wrapper.remove();
  }
}
