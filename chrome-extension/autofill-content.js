(() => {
  const localFixture = location.origin === 'http://127.0.0.1:5173' &&
    ['/extension-fixtures/autofill.html', '/extension-fixtures/react.html', '/extension-fixtures/advanced.html'].includes(location.pathname);
  const authorizedSurface = location.protocol === 'https:' ||
    (location.origin === 'http://127.0.0.1:5173' && location.pathname === '/extension-fixtures/recruitment.html');
  if (window !== window.top || (!localFixture && !authorizedSurface) || globalThis.aiFillerDirectBound) return;
  globalThis.aiFillerDirectBound = true;

  const allowed = new Set(['text', 'email', 'tel', 'url', 'number', 'date', 'month', 'textarea', 'select-one', 'search', 'contenteditable']);
  const personal = /\b(password|passcode|pin|secret|token|one time code|credit|debit|payment|card number|cardholder|cvv|cvc|security code|routing number|bank|salary|income|ssn|social security|passport|government|birth|age|older|over\s+\d+|at least\s+\d+|years old|gender|race|racial|ethnic\w*|disabilit\w*|veteran|citizen\w*|sponsor\w*|authori[sz]\w*|visa|eligib\w*|consent|agree\w*|terms|attest\w*|certify|signature|legal\w*|submit|file|resume|photo|captcha|religion|nationality|marital|caste|criminal|clearance|declar\w*)\b/i;
  const text = value => String(value ?? '').normalize('NFC').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const words = value => text(value.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' '));
  const normalize = value => text(value).toLowerCase();
  const roots = function* (root, budget = { remaining: 5000 }) {
    yield root;
    const owner = root.nodeType === Node.DOCUMENT_NODE ? root : root.ownerDocument ?? document;
    const walker = owner.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    while (budget.remaining > 0 && walker.nextNode()) {
      budget.remaining--;
      const node = walker.currentNode;
      if (node.shadowRoot) yield* roots(node.shadowRoot, budget);
      if (node.tagName === 'IFRAME') {
        try {
          // Same-origin frames only; cross-origin frames stay untouched.
          if (node.contentDocument) yield* roots(node.contentDocument, budget);
        } catch { /* Inaccessible frame */ }
      }
    }
  };
  const stripMarkers = value => text(value)
    .replace(/[*✱✳]/gu, ' ')
    .replace(/\(\s*(?:required|optional)\s*\)/giu, ' ')
    .replace(/\[\s*(?:required|optional)\s*\]/giu, ' ')
    .replace(/\b(?:required|optional)\b/giu, ' ')
    .replace(/\s+/gu, ' ').trim();
  const nearbyLabel = element => {
    const container = element.closest('[data-qa], [data-testid], [class*="question"], [class*="field"], [class*="form-group"]');
    if (!container) return '';
    if (container.querySelectorAll('input,textarea,select,[contenteditable],[role="combobox"]').length !== 1) return '';
    const label = container.querySelector('label, legend, [class*="label"], [class*="Label"]');
    return label && !label.contains(element) ? text(label.textContent) : '';
  };
  const labelText = label => {
    const copy = label.cloneNode(true);
    for (const control of copy.querySelectorAll('input,textarea,select,button,[contenteditable]')) control.remove();
    return copy.textContent;
  };
  const labelOf = element => {
    const root = element.getRootNode();
    const label = text(element.getAttribute('aria-labelledby')?.split(/\s+/).map(id => root.getElementById(id)?.textContent ?? '').join(' ')) ||
      text(element.getAttribute('aria-label')) ||
      text([...element.labels ?? []].map(labelText).join(' ')) ||
      text(element.closest('label') ? labelText(element.closest('label')) : '') ||
      nearbyLabel(element) ||
      text(element.getAttribute('placeholder')) || words(element.name || element.id);
    return stripMarkers(label);
  };
  const visible = element => element.isConnected && element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
    !element.closest('[hidden],[inert],[aria-hidden="true"]');
  const editableBox = element => {
    const rect = element.getBoundingClientRect();
    return rect.width >= 1 && rect.height >= 1;
  };
  const absoluteTop = element => {
    let top = element.getBoundingClientRect().top;
    let view = element.ownerDocument.defaultView;
    while (view && view !== window.top) {
      const frame = view.frameElement;
      if (!frame) break;
      top += frame.getBoundingClientRect().top;
      view = frame.ownerDocument.defaultView;
    }
    return top;
  };
  const contenteditable = element => element.isContentEditable && element.getAttribute('contenteditable') !== 'false' &&
    element.closest('[contenteditable]') === element && !element.matches('input,textarea,select');
  const typeOf = element => contenteditable(element) ? 'contenteditable' :
    element.tagName === 'TEXTAREA' ? 'textarea' : element.type;
  const currentValue = element => contenteditable(element) ? String(element.textContent ?? '') : element.value;
  const optionsOf = element => [...element.options ?? []].filter(option =>
    !option.disabled && !option.closest('optgroup[disabled]') && !option.hidden && option.value !== '')
    .map(option => ({ label: text(option.label), value: option.value }));
  function hasExistingValue(element) {
    const value = currentValue(element);
    if (value.trim() === '') return false;
    if (typeOf(element) !== 'select-one' || element.selectedIndex !== 0) return true;
    const option = element.options[0];
    // Some sites omit value="" on their initial Select... prompt.
    if (option && !option.hasAttribute('value') && /^(?:select|choose)[.…]*$/i.test(text(option.label))) return false;
    return !(option?.disabled && option.defaultSelected &&
      /^(?:[-–—]+\s*)?(?:(?:please\s+)?(?:select|choose)(?:\s+(?:an?|your)\s+[a-z][a-z -]*)?)\s*(?:[.\u2026-]+)?$/i.test(text(option.label)));
  }
  const invalidOption = option => !option.label || !option.value.trim() || option.value.length > 200 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(option.value);
  const restricted = (element, label) => /(?:^|\s)(?:cc-[\w-]+|bday(?:-[\w-]+)?|sex|one-time-code|current-password|new-password|transaction-[\w-]+)(?:\s|$)/i.test(element.autocomplete ?? '') ||
    personal.test([
    label, words(element.name || ''), words(element.id || ''), words(element.autocomplete || ''),
    text(element.closest('fieldset')?.querySelector('legend')?.textContent), text(element.getAttribute('aria-describedby')?.split(/\s+/)
      .map(id => element.getRootNode().getElementById(id)?.textContent ?? '').join(' ')),
  ].join(' '));
  const metadata = element => {
    const section = element.closest('fieldset')?.querySelector(':scope > legend')?.textContent ??
      element.closest('section,[role="group"]')?.getAttribute('aria-label');
    return Object.fromEntries(Object.entries({
      name: element.getAttribute('name'), id: element.getAttribute('id'),
      role: element.getAttribute('role'), placeholder: element.getAttribute('placeholder'),
      autocomplete: element.autocomplete, section,
    }).filter(([, value]) => text(value)).map(([key, value]) => [key, text(value)]));
  };
  const sameMetadata = (element, field) => Object.entries({
    name: undefined, id: undefined, role: undefined, placeholder: undefined,
    autocomplete: undefined, section: undefined, ...metadata(element),
  }).every(([key, value]) => field[key] === value);
  const ambiguousBinding = element => (element.labels?.length ?? 0) > 1 ||
    (element.id && element.getRootNode().querySelectorAll('#' + CSS.escape(element.id)).length > 1);
  const eligible = element => visible(element) && editableBox(element) && allowed.has(typeOf(element)) &&
    !element.matches(':disabled,[readonly],[aria-disabled="true"],[aria-readonly="true"]') &&
    !element.closest('[aria-busy="true"]') && !restricted(element, labelOf(element));
  let snapshot = new Map();
  let operation;
  let attempted = new Set();
  let writing = false;
  let pending;
  let lifetime = new AbortController();
  let observer;
  let observerLimit;
  let changed = false;
  const advanced = globalThis.aiFillerAdvanced;
  let known = new WeakMap();
  let rowCount = 0;
  let nextFieldNumber = 0;
  const choiceRows = control => control.options.map(({ label, value }) => ({ label, value }));
  const sameChoices = (a, b) => a.length === b.length && a.every((option, index) =>
    option.node === b[index].node && option.value === b[index].value && option.label === b[index].label);

  function disconnect() {
    observer?.disconnect();
    observer = null;
    clearTimeout(observerLimit);
  }

  let marked = null;
  let markedStyle = null;
  function unmark() {
    if (marked?.isConnected && markedStyle) {
      marked.style.outline = markedStyle.outline;
      marked.style.outlineOffset = markedStyle.outlineOffset;
    }
    marked?.removeAttribute('data-ai-filler-active');
    marked = null;
    markedStyle = null;
  }
  function mark(fieldId) {
    unmark();
    const element = snapshot.get(fieldId)?.element;
    if (!element?.isConnected || !visible(element)) return false;
    const rect = element.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
    marked = element;
    markedStyle = { outline: element.style.outline, outlineOffset: element.style.outlineOffset };
    element.style.outline = '3px solid #1a73e8';
    element.style.outlineOffset = '2px';
    element.setAttribute('data-ai-filler-active', 'true');
    const view = element.getRootNode().defaultView ?? window;
    if (rect.top < 0 || rect.bottom > view.innerHeight) {
      element.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
    return true;
  }

  function scan(run, previousRun, append = false) {
    disconnect();
    if (!append) { unmark(); lifetime.abort(); finishDropdown(true); lifetime = new AbortController(); }
    changed = false;
    const previous = previousRun === operation ? snapshot : null;
    const previousNodes = previousRun === operation ? known : null;
    if (!append) {
      snapshot = new Map();
      attempted = new Set();
      known = new WeakMap();
      rowCount = 0;
      if (!previousNodes) nextFieldNumber = 0;
    }
    operation = run;
    const fields = [];
    const rows = [];
    const observedRoots = [];
    const positions = [];
    for (const root of roots(document)) {
      if (observedRoots.length >= 30) break;
      observedRoots.push(root);
      for (const element of root.querySelectorAll('fieldset,[role="radiogroup"],[role="group"],input,textarea,select,[contenteditable],' + advanced.selector)) {
        if (element.matches('input') && (element.closest('[role=listbox]') || element.matches('[role=searchbox][aria-controls]'))) continue;
        if (element.matches('[role=listbox]') && element.id &&
            root.querySelector('[aria-controls~="' + CSS.escape(element.id) + '"],[aria-owns~="' + CSS.escape(element.id) + '"]')) continue;
        const group = advanced && element.closest(advanced.groupSelector);
        if (advanced && element.matches('input[type=radio],input[type=checkbox]') && group &&
            advanced.describe(group, labelOf)) continue;
        if (element.matches(advanced.groupSelector) && !element.querySelector('input[type=radio],input[type=checkbox]')) continue;
        const prior = known.get(element);
        if (!prior && rowCount >= 100) continue;
        const fieldId = prior?.fieldId ?? previousNodes?.get(element)?.fieldId ?? 'field-' + (++nextFieldNumber);
        const rect = element.getBoundingClientRect();
        positions.push({ fieldId, element, top: rect.height && visible(element) ? absoluteTop(element) : Infinity });
        if (prior && (attempted.has(prior.fieldId) || prior.status === 'STALE')) continue;
        const replaced = (label, type) => append && [...snapshot.values()].some(entry =>
          !entry.element.isConnected && entry.field.type === type &&
          (entry.field.label === label || (element.id && entry.element.id === element.id) ||
            (element.name && entry.element.name === element.name && entry.element.form === element.form)));
        const addRow = (label, status, entry, type, reason, skipReason) => {
          const old = snapshot.get(fieldId);
          const sameField = !entry || (JSON.stringify(old?.field) === JSON.stringify(entry.field) &&
            (!entry.control || old?.control && sameChoices(entry.control.options, old.control.options)));
          if (prior?.status === status && sameField) return;
          if (entry) {
            fields.push(entry.field);
            snapshot.set(fieldId, entry);
          } else if (old && old.element.isConnected) snapshot.delete(fieldId);
          if (!prior) rowCount++;
          known.set(element, { fieldId, status });
          rows.push({ fieldId, label, status, type: type || 'unsupported', reason, skipReason });
        };
        const custom = !element.matches('select') && element.matches(advanced.selector);
        if (custom && (!element.matches('[aria-controls],[aria-owns],[aria-expanded],[role=listbox]') ||
            !advanced.describe(element, labelOf))) {
          addRow(labelOf(element), 'SKIPPED', null, 'combobox', 'No supported listbox binding');
          continue;
        }
        const control = advanced?.describe(element, labelOf);
        if (control) {
          const label = text(control.label);
          const options = choiceRows(control);
          const manual = !advanced.enabled(element) || restricted(element, label) ||
            control.options.some(option => restricted(option.node, option.label) || personal.test(words(option.value)));
          const ambiguous = !label || (!custom && options.length === 0) || options.length > (custom ? 300 : 30) ||
            new TextEncoder().encode(JSON.stringify(options)).length > 20480 ||
            options.some(invalidOption) ||
            new Set(options.map(option => normalize(option.label))).size !== options.length ||
            new Set(options.map(option => option.value)).size !== options.length;
          let status = 'ELIGIBLE';
          if (manual) status = 'SKIPPED';
          else if (control.current.length) status = 'ALREADY_PRESENT';
          else if (ambiguous || ambiguousBinding(element) || control.options.some(option => ambiguousBinding(option.node))) {
            status = 'REVIEW';
          } else if (replaced(label, control.type)) status = 'STALE';
          else if (previousRun && previous?.get(fieldId)?.element !== element) status = 'SKIPPED';
          const field = { fieldId, label, type: control.type, ...metadata(element), options };
          addRow(manual ? 'Manual field' : label || 'Unlabeled choice', status,
            status === 'ELIGIBLE' ? { element, field, control } : null, control.type,
            manual ? 'Restricted or unavailable choice' : undefined);
          continue;
        }
        const label = labelOf(element);
        const options = optionsOf(element);
        const select = typeOf(element) === 'select-one';
        let status = 'ELIGIBLE';
        if (!eligible(element) || !label || options.some(option => personal.test(words(option.label + ' ' + option.value)))) status = 'SKIPPED';
        else if (hasExistingValue(element)) status = 'ALREADY_PRESENT';
        else if (ambiguousBinding(element)) status = 'REVIEW';
        else if (select && (!options.length || options.length > 300 ||
            new TextEncoder().encode(JSON.stringify(options)).length > 20 * 1024 || options.some(invalidOption) ||
            new Set(options.map(option => normalize(option.label))).size !== options.length ||
            new Set(options.map(option => option.value)).size !== options.length)) status = 'REVIEW';
        if (status === 'ELIGIBLE' && replaced(label, typeOf(element))) status = 'STALE';
        if (status === 'ELIGIBLE' && previousRun && previous?.get(fieldId)?.element !== element) status = 'SKIPPED';

        const field = { fieldId, label, type: typeOf(element), required: element.required,
          ...metadata(element),
          ...(select ? { options } : {}) };
        addRow(restricted(element, label) ? 'Manual field' : label || 'Unlabeled field', status,
          status === 'ELIGIBLE' ? { element, field, raw: currentValue(element) } : null, field.type,
          status === 'SKIPPED' ? (restricted(element, label) ? 'Restricted field' : 'Unsupported, unavailable or unlabeled control') : undefined,
          status === 'ALREADY_PRESENT' ? 'Existing value preserved' : !visible(element) ? 'Control hidden during scan' : undefined);
      }
    }
    if (append) for (const [fieldId, entry] of snapshot) {
      const prior = known.get(entry.element);
      if (entry.element.isConnected || prior?.status === 'STALE' || attempted.has(fieldId)) continue;
      known.set(entry.element, { fieldId, status: 'STALE' });
      rows.push({ fieldId, label: entry.field.label, type: entry.field.type, status: 'STALE', reason: 'Control removed' });
    }
    if (advanced || authorizedSurface) {
      observer = new MutationObserver(() => { changed = true; });
      for (const root of observedRoots) observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true,
        attributeFilter: ['disabled', 'hidden', 'inert', 'readonly', 'aria-disabled', 'aria-hidden', 'aria-label', 'aria-labelledby',
          'aria-controls', 'aria-expanded', 'value', 'data-value', 'name', 'type', 'class', 'style', 'selected', 'required', 'aria-busy'] });
      observerLimit = setTimeout(disconnect, 120000);
    }
    positions.sort((a, b) => {
      if (a.top !== b.top) return a.top - b.top;
      const relation = a.element.compareDocumentPosition(b.element);
      return relation & Node.DOCUMENT_POSITION_DISCONNECTED ? 0 :
        relation & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : Number(Boolean(relation & Node.DOCUMENT_POSITION_PRECEDING));
    });
    return { fields, rows, order: positions.map(position => position.fieldId) };
  }

  function settleRender() {
    return new Promise(resolve => {
      const timer = setTimeout(resolve, 80);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        clearTimeout(timer);
        resolve();
      }));
    });
  }

  const manualValidation = (reason, written) => ({
    status: 'REVIEW', reason: (written ? 'After filling: ' : 'Before filling: ') + reason + ' Check manually.',
    written,
  });

  // Chromium can log a pattern compilation error yet return valid=true.
  // Compile for syntax only. Leave matching and type semantics to the browser.
  function validateField(element, intended, written) {
    const reject = reason => manualValidation(reason, written);
    try {
      const input = element.tagName === 'INPUT';
      if (input && ['text', 'search', 'tel', 'url', 'email', 'password'].includes(element.type) &&
          element.hasAttribute('pattern')) {
        try {
          new RegExp(element.getAttribute('pattern'), 'v');
        } catch {
          return reject('The website pattern is invalid or unsupported with the v flag.');
        }
      }
      let control = element;
      if (!written) {
        control = element.ownerDocument.createElement(element.tagName);
        if (input) control.type = element.type;
        for (const attribute of ['min', 'max', 'step', 'pattern', 'minlength', 'maxlength', 'multiple', 'required']) {
          if (element.hasAttribute(attribute)) control.setAttribute(attribute, element.getAttribute(attribute));
        }
        control.value = intended;
        if (control.value !== intended) return reject('The browser changed the proposed value.');
      }
      const validity = control.validity;
      if (!validity.valid) {
        if (validity.patternMismatch) return reject('The value does not match the website pattern.');
        if (validity.typeMismatch) return reject('The value is not a valid ' + element.type + ' entry.');
        if (validity.rangeOverflow || validity.rangeUnderflow) return reject('The value is outside the allowed range.');
        if (validity.stepMismatch) return reject('The value does not match the required step.');
        if (validity.customError) return reject('The website rejected the value.');
        if (validity.valueMissing) return reject('A required value is missing.');
        return reject('The browser rejected the value.');
      }
      if ((element.maxLength >= 0 && intended.length > element.maxLength) ||
          (element.minLength >= 0 && intended.length < element.minLength)) {
        return reject('The value is outside the allowed length.');
      }
      if (element.type === 'url' && !/^https?:\/\//i.test(intended)) return reject('Only HTTP or HTTPS links are supported.');
      return null;
    } catch (error) {
      return reject(error instanceof SyntaxError ? 'Browser validation encountered an invalid expression.' :
        'Browser constraint validation could not be completed.');
    }
  }

  async function apply(run, mapping) {
    const entry = snapshot.get(mapping?.fieldId);
    if (run !== operation || !entry || !['MATCHED', 'GENERATED', 'PENDING_APPROVAL'].includes(mapping.status)) return 'STALE';
    const { element, field, raw } = entry;
    if (!sameMetadata(element, field)) return 'STALE';
    if (field.type === 'combobox') {
      if (pending?.node !== element || !pending.control) return 'STALE';
      return applyChoice({ ...entry, control: pending.control }, mapping);
    }
    if (entry.control) return applyChoice(entry, mapping);
    if (!eligible(element) || ambiguousBinding(element) || currentValue(element) !== raw || hasExistingValue(element) ||
        labelOf(element) !== field.label || typeOf(element) !== field.type ||
        element.required !== field.required) return 'STALE';
    const value = mapping.suggestedValue;
    if (!(typeof value === 'string' || Number.isFinite(value)) || !String(value).trim() ||
        String(value).length > 1000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|<\/?[a-z]|^(?:javascript|data|vbscript):/i.test(String(value))) return 'REVIEW';
    const intended = String(value);
    if (field.type === 'contenteditable') {
      if (!intended.trim()) return 'REVIEW';
    } else if (element.tagName === 'SELECT') {
      const options = optionsOf(element);
      const matches = options.filter(option => option.value === intended);
      if (JSON.stringify(options) !== JSON.stringify(field.options) || matches.length !== 1 ||
          matches[0].label !== mapping.optionLabel) return 'STALE';
    } else {
      const issue = validateField(element, intended, false);
      if (issue) return issue;
    }
    if (field.type === 'contenteditable') {
      element.textContent = intended;
    } else {
      const ownerView = element.ownerDocument.defaultView;
      const prototype = { INPUT: ownerView.HTMLInputElement, TEXTAREA: ownerView.HTMLTextAreaElement,
        SELECT: ownerView.HTMLSelectElement }[element.tagName].prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, intended);
    }
    element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    await settleRender();
    if (field.type === 'select-one') {
      const next = [...element.getRootNode().querySelectorAll('select')].find(node =>
        element.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING && visible(node));
      if (next && !optionsOf(next).length && !next.value) {
        await advanced.waitFor(next, () => optionsOf(next).length && !next.disabled, lifetime.signal, 900);
      }
    }
    const reflected = element.dataset.fixtureStateId;
    const rendered = reflected ? document.getElementById(reflected)?.textContent : intended;
    const optionVerified = element.tagName !== 'SELECT' ||
      (element.selectedOptions.length === 1 && text(element.selectedOptions[0].label) === mapping.optionLabel &&
      optionsOf(element).some(option => option.value === intended && option.label === mapping.optionLabel));
    if (field.type !== 'contenteditable') {
      const issue = validateField(element, intended, true);
      if (issue) return issue;
    }
    return eligible(element) && labelOf(element) === field.label && sameMetadata(element, field) && optionVerified &&
      currentValue(element) === intended && rendered === intended ? 'VERIFIED' : 'FAILED';
  }

  function finishDropdown(rollback) {
    const session = pending;
    pending = null;
    advanced.close(session, rollback);
    return !session?.opened || !advanced.visibleList(session.node);
  }

  async function prepareDropdown({ fieldId, query }) {
    const entry = snapshot.get(fieldId);
    if (pending || !entry || entry.field.type !== 'combobox') return { reason: 'Stale dropdown' };
    const { element, field } = entry;
    const signal = lifetime.signal;
    const safe = input => !signal.aborted && element.isConnected && advanced.enabled(element) &&
      !ambiguousBinding(element) && !restricted(element, field.label) && sameMetadata(element, field) &&
      labelOf(element) === field.label && (!input || !restricted(input, labelOf(input)));
    if (!safe() || advanced.describe(element, labelOf)?.current.length !== 0) return { reason: 'Dropdown changed or populated' };
    const session = pending = { node: element, query };
    const reason = await advanced.open(session, signal, safe, labelOf);
    if (reason || !safe()) return { reason: reason || 'Dropdown changed' };
    const control = advanced.describe(element, labelOf);
    const options = choiceRows(control);
    if (!options.length || options.length > 300 || new TextEncoder().encode(JSON.stringify(options)).length > 20480 ||
        options.some(option => invalidOption(option) || option.label.length > 200) ||
        control.options.some(option => ambiguousBinding(option.node) || restricted(option.node, option.label) ||
          personal.test(words(option.value))) ||
        new Set(options.map(option => normalize(option.label))).size !== options.length ||
        new Set(options.map(option => option.value)).size !== options.length) return { reason: 'Unsafe or ambiguous options' };
    // Keep the closed scan snapshot intact. Otherwise closing a no-match
    // menu looks like a new field and requeues it on every discovery pass.
    session.control = control;
    return { options };
  }

  async function applyChoice({ element, field, control: original }, mapping) {
    if (!element.isConnected || !advanced.enabled(element)) return 'STALE';
    const control = advanced.describe(element, labelOf);
    if (!control || text(control.label) !== field.label || control.type !== field.type ||
        control.controlText !== original.controlText ||
        (control.current.length && !(pending?.search === element && element.value === pending.query &&
          !advanced.listFor(element)?.querySelector('[aria-selected=true]'))) || !sameChoices(control.options, original.options)) return 'STALE';
    const option = control.options.find(candidate => candidate.value === mapping.suggestedValue &&
      candidate.label === mapping.optionLabel);
    if (!option || ambiguousBinding(element) || ambiguousBinding(option.node) || restricted(element, field.label) || restricted(option.node, option.label)) return 'REVIEW';
    control.apply(option);
    await settleRender();
    if (field.type === 'combobox') {
      const retained = () => {
        if (!element.isConnected || !advanced.enabled(element) || !sameMetadata(element, field) ||
            labelOf(element) !== field.label) return false;
        const list = advanced.listFor(element);
        const selected = [...list?.querySelectorAll('[role=option][aria-selected=true]') ?? []];
        const displayed = element.matches('input') ? element.value : element.textContent;
        const labelMatches = normalize(displayed) === normalize(option.label);
        if (selected.length) return selected.length === 1 &&
          normalize(selected[0].getAttribute('aria-label') || selected[0].textContent) === normalize(option.label) &&
          (list === element || labelMatches || element.matches('input') && !element.value);
        return labelMatches && !advanced.visibleList(element) && element.getAttribute('aria-expanded') === 'false' &&
          (pending?.search !== element || element.value !== pending.query || element.dataset.value === option.value);
      };
      if (!await advanced.waitFor(element.getRootNode(), retained, lifetime.signal, 650)) return 'FAILED';
      await settleRender();
      return retained() ? 'VERIFIED' : 'FAILED';
    }
    const current = advanced.describe(element, labelOf);
    return current?.current.length === 1 && current.current[0] === option.value &&
      text(current.label) === field.label && current.options.some(candidate => candidate.node === option.node &&
        candidate.value === option.value && candidate.label === option.label) ? 'VERIFIED' : 'FAILED';
  }

  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('worker.js') ||
        typeof message?.run !== 'string') return false;
    if (message.type === 'SCAN_DIRECT') { reply(scan(message.run, message.previousRun)); return false; }
    if (message.run === operation && message.type === 'DISCOVER_DIRECT') {
      reply(message.changedOnly && observer && !changed && !observer.takeRecords().length ? null : scan(message.run, null, true));
      return false;
    }
    if (message.run === operation && message.type === 'DIRECT_CHANGES') { reply({ changed }); return false; }
    if (message.run === operation && message.type === 'MARK_DIRECT') { reply(mark(message.fieldId)); return false; }
    if (message.run === operation && message.type === 'OPEN_DIRECT') {
      prepareDropdown(message).then(reply, () => reply({ reason: 'Could not inspect dropdown' }));
      return true;
    }
    if (message.run === operation && message.type === 'CLOSE_DIRECT') {
      reply(finishDropdown(message.rollback)); return false;
    }
    if (message.run === operation && message.type === 'END_DIRECT') { lifetime.abort(); finishDropdown(true); unmark(); disconnect(); reply(true); return false; }
    if (message.type === 'WRITE_DIRECT') {
      if (writing || message.run !== operation || attempted.has(message.mapping?.fieldId)) { reply('STALE'); return false; }
      writing = true;
      attempted.add(message.mapping?.fieldId);
      apply(message.run, message.mapping).then(
        result => { writing = false; reply(result); },
        () => { writing = false; reply('FAILED'); },
      );
      return true;
    }
    return false;
  });
})();
