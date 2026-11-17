const FIELD_TYPES = ['text', 'email', 'tel', 'number', 'url', 'select', 'textarea', 'checkbox', 'submit', 'hidden'];
const CONFIG_KEYS = ['action', 'endpoint', 'confirmation', 'thank you', 'thanks', 'success'];

let formCounter = 0;

function toName(label) {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'field';
}

function cellText(cell) {
  return cell ? cell.textContent.trim() : '';
}

/**
 * Parse the third cell: comma/line-separated options for selects,
 * keywords `required` / `optional`, and `max N` for a character limit.
 */
function parseExtras(cell) {
  const extras = { required: true, options: [], maxLength: null };
  if (!cell) return extras;
  const items = cell.querySelectorAll('li');
  const raw = items.length ? [...items].map((li) => li.textContent) : cellText(cell).split(/[,\n]/);
  raw.map((s) => s.trim()).filter(Boolean).forEach((token) => {
    const lower = token.toLowerCase();
    if (lower === 'required') extras.required = true;
    else if (lower === 'optional') extras.required = false;
    else if (/^max\s*\d+$/.test(lower)) extras.maxLength = parseInt(lower.replace(/\D/g, ''), 10);
    else extras.options.push(token);
  });
  return extras;
}

function buildField(label, type, extras, formId) {
  const name = toName(label);
  const id = `${formId}-${name}`;
  const wrapper = document.createElement('div');
  wrapper.className = `contact-form-field contact-form-field-${type}`;

  if (type === 'submit') {
    const button = document.createElement('button');
    button.type = 'submit';
    button.className = 'button';
    button.textContent = label || 'Submit';
    wrapper.append(button);
    return wrapper;
  }

  if (type === 'hidden') {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = extras.options[0] || '';
    wrapper.hidden = true;
    wrapper.append(input);
    return wrapper;
  }

  const labelEl = document.createElement('label');
  labelEl.setAttribute('for', id);
  labelEl.textContent = label;

  let control;
  if (type === 'select') {
    control = document.createElement('select');
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = label;
    placeholder.disabled = true;
    placeholder.selected = true;
    control.append(placeholder);
    extras.options.forEach((opt) => {
      const option = document.createElement('option');
      option.value = opt;
      option.textContent = opt;
      control.append(option);
    });
  } else if (type === 'textarea') {
    control = document.createElement('textarea');
    control.rows = 5;
    control.placeholder = label;
  } else {
    control = document.createElement('input');
    control.type = type;
    control.placeholder = label;
    if (type === 'email') control.autocomplete = 'email';
  }

  control.id = id;
  control.name = name;
  if (extras.required && type !== 'checkbox') control.required = true;

  if (type === 'checkbox') {
    wrapper.append(control, labelEl);
  } else {
    wrapper.append(labelEl, control);
  }

  if (extras.maxLength && (type === 'textarea' || type === 'text')) {
    control.maxLength = extras.maxLength;
    const counter = document.createElement('span');
    counter.className = 'contact-form-counter';
    counter.setAttribute('aria-live', 'polite');
    const update = () => { counter.textContent = `${control.value.length} / ${extras.maxLength}`; };
    control.addEventListener('input', update);
    update();
    wrapper.append(counter);
  }
  return wrapper;
}

async function submitForm(form, action, confirmation) {
  const status = form.querySelector('.contact-form-status');
  const button = form.querySelector('button[type="submit"]');
  const data = Object.fromEntries(new FormData(form).entries());
  if (button) button.disabled = true;
  try {
    if (action) {
      const resp = await fetch(action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data }),
      });
      if (!resp.ok) throw new Error(`Submission failed: ${resp.status}`);
    }
    form.reset();
    form.querySelectorAll('textarea, input').forEach((el) => el.dispatchEvent(new Event('input')));
    status.textContent = confirmation || 'Thank you. We will be in touch soon.';
    status.classList.remove('is-error');
    form.classList.add('is-submitted');
  } catch (e) {
    status.textContent = 'Something went wrong. Please try again.';
    status.classList.add('is-error');
  } finally {
    if (button) button.disabled = false;
  }
}

/**
 * Contact form. Authoring rows:
 * - `| Field label | type | options / required / optional / max N |` builds one field
 *   (types: text, email, tel, number, url, select, textarea, checkbox, submit, hidden)
 * - `| action | https://endpoint |` sets the POST endpoint (optional)
 * - `| confirmation | message |` sets the thank-you text (optional)
 * - any other row (e.g. heading + copy) is copy shown beside/above the form.
 * Option `copy-left` lays copy and form out side by side.
 * @param {Element} block
 */
export default function decorate(block) {
  formCounter += 1;
  const formId = `contact-form-${formCounter}`;
  const copy = document.createElement('div');
  copy.className = 'contact-form-copy';
  const form = document.createElement('form');
  form.className = 'contact-form-form';
  form.noValidate = false;
  let action = '';
  let confirmation = '';
  let hasSubmit = false;

  [...block.children].forEach((row) => {
    const cells = [...row.children];
    const key = cellText(cells[0]);
    const type = cellText(cells[1]).toLowerCase();

    if (cells.length >= 2 && CONFIG_KEYS.includes(key.toLowerCase())) {
      if (['action', 'endpoint'].includes(key.toLowerCase())) {
        action = cells[1].querySelector('a')?.href || cellText(cells[1]);
      } else {
        confirmation = cellText(cells[1]);
      }
      return;
    }

    if (cells.length >= 2 && FIELD_TYPES.includes(type) && key) {
      if (type === 'submit') hasSubmit = true;
      form.append(buildField(key, type, parseExtras(cells[2]), formId));
      return;
    }

    cells.forEach((cell) => {
      while (cell.firstChild) copy.append(cell.firstChild);
    });
  });

  if (!hasSubmit) form.append(buildField('Submit', 'submit', parseExtras(null), formId));

  const status = document.createElement('p');
  status.className = 'contact-form-status';
  status.setAttribute('role', 'status');
  form.append(status);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    submitForm(form, action, confirmation);
  });

  const children = [];
  if (copy.textContent.trim()) children.push(copy);
  else block.classList.add('contact-form-no-copy');
  children.push(form);
  block.replaceChildren(...children);
}
