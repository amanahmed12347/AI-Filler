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
    if (!node.matches(selector) || node.matches('select,button:not([type=button]),a,input:not([type=text],[type=search],[type=""],:not([type]))')) return null;
    const list = listFor(node);
    const displayed = list === node ? '' : compact(node.matches('input') ? node.value : node.textContent);
    const selected = [...list?.querySelectorAll('[role=option][aria-selected=true]') ?? []];
    const occupied = node.matches('input') ? displayed : displayed && !prompt.test(displayed);
    const options = [...list?.querySelectorAll('[role=option]') ?? []]
      .filter(item => enabled(item) && item.closest('[role=listbox]') === list &&
        !item.closest('a,button:not([type=button]),[aria-disabled=true]') &&
        !item.querySelector('a,input,button,select,textarea'))
      .map(item => ({ node: item, label: compact(item.getAttribute('aria-label') || item.textContent),
        value: item.dataset.value || compact(item.getAttribute('aria-label') || item.textContent) }));
    return { type: 'combobox', label: labelOf(node), options, controlText: displayed,
      current: occupied || node.dataset.value || selected.length ? [displayed] : [],
      apply(option) { option.node.click(); } };
  }
  const selector = '[role=listbox][tabindex]:not([aria-multiselectable=true]),[role=combobox],[aria-haspopup=listbox],input[aria-autocomplete][aria-controls]';
  const prompt = /^(?:please\s+)?(?:select|choose)(?:\s+[\w -]+)?[.…\s-]*$/i;
  function listFor(node) {
    if (node.matches('[role=listbox]')) return node;
    const root = node.getRootNode();
    const id = node.getAttribute('aria-controls') || node.getAttribute('aria-owns');
    if (!id || /\s/.test(id) || root.querySelectorAll('#' + CSS.escape(id)).length !== 1) return null;
    const list = root.getElementById(id);
    return list.matches('[role=listbox]:not([aria-multiselectable=true])') ? list : null;
  }

  function waitFor(root, check, signal, limit = 1300) {
    return new Promise(resolve => {
      const done = result => {
        clearTimeout(timer);
        observer.disconnect();
        signal.removeEventListener('abort', cancel);
        resolve(result);
      };
      const cancel = () => done(false);
      const inspect = () => {
        if (signal.aborted) cancel();
        else if (check()) done(true);
      };
      const observer = new MutationObserver(inspect);
      const timer = setTimeout(cancel, limit);
      signal.addEventListener('abort', cancel);
      observer.observe(root, { subtree: true, attributes: true, childList: true, characterData: true });
      inspect();
    });
  }
  function searchFor(node, list) {
    if (node.matches('input:not([readonly])')) return [node];
    return [...node.getRootNode().querySelectorAll('input[type=search],input[role=searchbox],input[aria-autocomplete]')]
      .filter(input => enabled(input) && (list.contains(input) || listFor(input) === list));
  }
  function typeQuery(input, value) {
    const prototype = input.ownerDocument.defaultView.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  }
  function close(session, rollback) {
    if (!session) return;
    const { node, search, query, opened } = session;
    if (rollback && search?.isConnected && search.value === query &&
        !listFor(node)?.querySelector('[aria-selected=true]')) typeQuery(search, '');
    if (opened && node.isConnected && (node.getAttribute('aria-expanded') === 'true' || visibleList(node))) {
      (search?.isConnected ? search : node).dispatchEvent(new KeyboardEvent('keydown',
        { key: 'Escape', code: 'Escape', bubbles: true, composed: true }));
      node.blur();
      if (node.matches('button[type=button]') && node.getAttribute('aria-expanded') === 'true' && visibleList(node)) node.click();
    }
  }
  const visibleList = node => {
    const list = listFor(node);
    return list && visible(list) ? list : null;
  };
  async function open(session, signal, safe, labelOf) {
    const { node, query } = session;
    const root = node.getRootNode();
    if (!visibleList(node)) {
      session.opened = true;
      node.focus({ preventScroll: true });
      if (!visibleList(node) && node.getAttribute('aria-expanded') !== 'true') {
        node.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
        if (!visibleList(node) && node.getAttribute('aria-expanded') !== 'true') node.click();
      }
    }
    const inline = node.matches('input[aria-autocomplete][aria-controls]:not([readonly])');
    const ready = inline || await waitFor(root, () => visibleList(node), signal);
    if (!ready || !safe()) return 'No accessible linked listbox';
    const list = listFor(node);
    if (describe(node, labelOf)?.current.length) return 'Existing selection preserved';
    if (list && !searchFor(node, list).length && !describe(node, labelOf).options.length) {
      await waitFor(root, () => searchFor(node, list).length || describe(node, labelOf)?.options.length, signal, 450);
      if (!safe() || listFor(node) !== list) return 'Listbox changed while loading';
    }
    const searches = searchFor(node, list);
    if (searches.length && !query) return 'No unique saved search term';
    if (searches.length > 1) return 'Ambiguous search input';
    if (searches.length && query) {
      const input = searches[0];
      if (!input.matches('input:is([type=text],[type=search],:not([type])):not([readonly])') ||
          input.value || !enabled(input) || !safe(input)) return 'Search input unavailable or populated';
      session.search = input;
      input.focus({ preventScroll: true });
      if (!safe(input) || !enabled(input) || input.value) return 'Search input changed';
      typeQuery(input, query);
    }
    const available = () => visibleList(node) && describe(node, labelOf)?.options.length;
    if (!await waitFor(root, available, signal)) return 'No enabled options appeared';
    if (session.search && !describe(node, labelOf).options.some(o => o.label.toLowerCase() === query.toLowerCase())) {
      await waitFor(root, () => describe(node, labelOf)?.options.some(o => o.label.toLowerCase() === query.toLowerCase()), signal, 500);
    }
    return safe() ? null : 'Dropdown changed while opening';
  }
  globalThis.aiFillerAdvanced = { describe, enabled, groupSelector, selector, open, close, visibleList, listFor, waitFor };
})();
