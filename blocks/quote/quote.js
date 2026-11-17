/**
 * Pull quote with attribution.
 * Row 1: the quotation. Row 2 (optional): attribution, e.g. name, title, company
 * on separate lines/paragraphs. With a single row of two cells, the second cell
 * is the attribution. Option `boxed` frames the quote in a panel.
 * @param {Element} block
 */
export default function decorate(block) {
  const cells = [...block.querySelectorAll(':scope > div > div')].filter((c) => c.textContent.trim());
  if (!cells.length) {
    block.replaceChildren();
    return;
  }

  const figure = document.createElement('figure');
  figure.className = 'quote-figure';
  const blockquote = document.createElement('blockquote');
  blockquote.className = 'quote-text';

  const [quoteCell, ...rest] = cells;
  const existing = quoteCell.querySelector('blockquote');
  const source = existing || quoteCell;
  while (source.firstChild) blockquote.append(source.firstChild);
  // strip wrapping quotation marks the author typed; the design adds its own mark
  const firstText = blockquote.querySelector('p') || blockquote;
  if (firstText.firstChild?.nodeType === Node.TEXT_NODE) {
    firstText.firstChild.textContent = firstText.firstChild.textContent.replace(/^\s*[“"]/, '');
  }
  const paras = blockquote.querySelectorAll('p');
  const lastText = paras.length ? paras[paras.length - 1] : blockquote;
  if (lastText.lastChild?.nodeType === Node.TEXT_NODE) {
    lastText.lastChild.textContent = lastText.lastChild.textContent.replace(/[”"]\s*$/, '');
  }
  figure.append(blockquote);

  if (rest.length) {
    const caption = document.createElement('figcaption');
    caption.className = 'quote-attribution';
    rest.forEach((cell) => {
      while (cell.firstChild) caption.append(cell.firstChild);
    });
    figure.append(caption);
  }

  block.replaceChildren(figure);
}
