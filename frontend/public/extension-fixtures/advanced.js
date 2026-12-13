const combo = document.querySelector('[role=combobox]');
const options = [...document.querySelectorAll('[role=option]')];
for (const option of options) option.addEventListener('click', () => {
  for (const other of options) other.setAttribute('aria-selected', String(other === option));
  combo.textContent = option.textContent;
});
const outer = document.getElementById('nested').attachShadow({ mode: 'open' });
const inner = document.createElement('div');
outer.append(inner);
const root = inner.attachShadow({ mode: 'open' });
const label = document.createElement('label');
label.textContent = 'First name ';
const input = document.createElement('input');
input.autocomplete = 'given-name';
label.append(input);
root.append(label);

document.getElementById('replace-email').addEventListener('click', () => {
  const old = document.getElementById('email');
  old.replaceWith(old.cloneNode());
});
document.getElementById('add-location').addEventListener('click', event => {
  if (document.getElementById('new-location')) return;
  const label = document.createElement('label');
  label.textContent = 'Current location ';
  const input = document.createElement('input');
  input.id = 'new-location';
  label.append(input);
  event.currentTarget.before(label);
});
document.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  event.currentTarget.dataset.submitted = 'yes';
});
