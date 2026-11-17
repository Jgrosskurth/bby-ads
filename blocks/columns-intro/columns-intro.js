/**
 * Intro columns: a statement heading beside a wider paragraph, no media.
 * If the author puts everything in one cell, the heading is split out into
 * its own column. Extra cells are kept as additional text columns.
 * @param {Element} block
 */
export default function decorate(block) {
  [...block.children].forEach((row) => {
    row.classList.add('columns-intro-row');
    let cells = [...row.children].filter((cell) => {
      if (cell.textContent.trim()) return true;
      cell.remove();
      return false;
    });

    if (cells.length === 1) {
      const cell = cells[0];
      const heading = cell.querySelector('h1, h2, h3, h4, h5, h6');
      if (heading && cell.children.length > 1) {
        const headingCell = document.createElement('div');
        // move the heading and anything before it into the first column
        while (cell.firstElementChild && cell.firstElementChild !== heading) {
          headingCell.append(cell.firstElementChild);
        }
        headingCell.append(heading);
        row.prepend(headingCell);
        cells = [headingCell, cell];
      }
    }

    cells.forEach((cell, i) => {
      cell.classList.add(i === 0 ? 'columns-intro-heading' : 'columns-intro-body');
    });
    if (!row.children.length) row.remove();
  });
}
