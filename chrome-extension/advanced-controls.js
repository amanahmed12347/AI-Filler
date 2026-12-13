(() => {
  if (window !== window.top || globalThis.aiFillerAdvanced) return;
  const groupSelector = 'fieldset,[role="radiogroup"],[role="group"]';

  const compact = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const visible = node => node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
    !node.closest('[hidden],[inert],[aria-hidden="true"]');
  const enabled = node => visible(node) && !node.matches(':disabled,[aria-disabled="true"]') && !node.closest('[aria-busy="true"]');
  function describe(node, labelOf) {
    if (node.matches(groupSelector)) {
      const children = [...node.querySelectorAll('input[type=radio], input[type=checkbox]')]
        .filter(input => input.closest(groupSelector) === node);
      const first = children[0];
      if (!first || (first.type === 'radio' && !first.name) || children.some(input => input.type !== first.type || (first.type === 'radio' && input.name !== first.name))) return null;
      // A native radio name is scoped to form owner and tree, not fieldset.
      if (first.type === 'radio' && [...node.getRootNode().querySelectorAll('input[type=radio]')]
        .some(input => input.name === first.name && input.form === first.form && !children.includes(input))) return null;
      const options = children.filter(enabled).map(input => ({ node: input, label: labelOf(input), value: input.value }));
      return { type: first.type, label: compact(node.querySelector(':scope > legend')?.textContent) || labelOf(node),
        current: children.filter(input => input.checked).map(input => input.value),
        options, apply(option) { option.node.click(); } };
    }
    if (!node.matches('button[type=button][role=combobox][aria-expanded=true][aria-controls]')) return null;
    const list = node.getRootNode().getElementById(node.getAttribute('aria-controls'));
    if (!list?.matches('[role=listbox]:not([aria-multiselectable=true])') || !visible(list)) return null;
    const children = [...list.querySelectorAll('button[type=button][role=option][data-value]')];
    if (children.some(option => !['true', 'false'].includes(option.getAttribute('aria-selected')))) return null;
    const options = children.filter(enabled).map(option => ({ node: option, label: compact(option.textContent), value: option.dataset.value }));
    return { type: 'combobox', label: labelOf(node), options,
      controlText: compact(node.textContent),
      current: children.filter(option => option.getAttribute('aria-selected') === 'true').map(option => option.dataset.value),
      apply(option) { option.node.click(); } };
  }
  globalThis.aiFillerAdvanced = { describe, enabled, groupSelector };
})();
