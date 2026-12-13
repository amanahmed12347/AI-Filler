import { authorizedAutofillPage, websiteOrigin } from './protocol.mjs';
import { readiness, requestReview } from './ai-review.mjs';
import { readStatus } from './api.mjs';

const records = new Map();
const sites = new Map();
const offered = new Map();
const siteKey = id => 'authorized-document:' + id;
export function revokeWebsite(id) {
  sites.delete(id);
  offered.delete(id);
  void chrome.storage.session.remove(siteKey(id)).catch(() => {});
}

async function authorizationFor(id, url) {
  if (id == null || !url) return null;
  if (sites.has(id)) return sites.get(id);
  const stored = (await chrome.storage.session.get(siteKey(id)))[siteKey(id)];
  if (sites.has(id)) return sites.get(id);
  if (stored?.url !== url || !stored.documentId) return null;
  sites.set(id, stored);
  return stored;
}
const storageKey = id => 'direct:' + id;
const busy = state => ['DETECTING', 'MATCHING', 'FILLING', 'AI_PROCESSING'].includes(state);
const retryable = row => ['FAILED', 'UNAVAILABLE', 'STALE'].includes(row.status);
const tell = (tab, documentId, message) => chrome.tabs.sendMessage(tab, message, { documentId });
const markField = (tab, run, fieldId) => run.documentId
  ? tell(tab, run.documentId, { type: 'MARK_DIRECT', run: run.id, fieldId }).catch(() => false)
  : Promise.resolve(false);
const profileStamp = () => readStatus('profile', fetch, 4000, true);

async function checkFresh(run) {
  if (!run.profileStamp || await profileStamp() !== run.profileStamp) {
    throw new Error('Local profile changed or was removed. Clear the review and scan again.');
  }
}

export function invalidateDirect(id) {
  records.get(id)?.controller?.abort();
  records.delete(id);
  return chrome.storage.session.remove(storageKey(id));
}

async function publish(id, run) {
  if (records.get(id) !== run) return;
  await chrome.storage.session.set({ [storageKey(id)]: { state: run.state, rows: run.rows, current: run.current ?? null, fallbackAuthorized: run.fallbackAuthorized ?? null, error: run.error ?? null, run: run.id } });
}

function endObservation(id, run) {
  if (run?.documentId) void tell(id, run.documentId, { type: 'END_DIRECT', run: run.id }).catch(() => {});
}

function cancelPending(run) {
  for (const row of run.rows) if (run.mappings.has(row.fieldId) || row.status === 'ELIGIBLE') row.status = 'CANCELED';
  run.mappings.clear();
}

async function analyze(fields, signal) {
  const body = JSON.stringify({ fields });
  if (new TextEncoder().encode(body).length > 32 * 1024) throw new Error('Local field metadata exceeds the request limit.');
  const response = await fetch('http://127.0.0.1:8082/api/autofill/analyze', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
    redirect: 'error', credentials: 'omit', signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
  });
  const result = await response.json();
  if (!response.ok || result?.success !== true || result.data?.provider !== null || !Array.isArray(result.data?.mappings)) {
    throw new Error('Local matching unavailable. Check the backend and saved profile.');
  }
  const seen = new Set();
  const ids = new Set(fields.map(field => field.fieldId));
  for (const mapping of result.data.mappings) {
    if (!ids.has(mapping.fieldId) || seen.has(mapping.fieldId)) throw new Error('Unexpected local matching response.');
    seen.add(mapping.fieldId);
  }
  return result.data.mappings;
}

async function detect(id, url, run, previous) {
  try {
    const active = await chrome.tabs.get(id);
    if (!active?.active || active.url !== url) throw new Error('The active page changed. Start again.');
    if (run.controller.signal.aborted || records.get(id) !== run) return;
    const target = { tabId: id, ...(run.authorization ? { documentIds: [run.authorization.documentId] } : {}) };
    const [{ documentId }] = await chrome.scripting.executeScript({ target,
      files: ['advanced-controls.js', 'autofill-content.js'] }).catch(() => {
      throw new Error('Unable to access this document. Reopen AI Filler from the Chrome toolbar on the form.');
    });
    if (run.controller.signal.aborted || records.get(id) !== run) return;
    const current = await chrome.tabs.get(id);
    if (!documentId || (previous && documentId !== previous.documentId) || current.url !== url ||
        !current.active) throw new Error('The active page changed. Start again.');
    run.documentId = documentId;
    const result = await tell(id, documentId, { type: 'SCAN_DIRECT', run: run.id, previousRun: previous?.id ?? null });
    if (run.controller.signal.aborted || records.get(id) !== run) return;
    run.profileStamp = await profileStamp();
    await updateQueue(id, run, result, previous);
    await writeMatches(id, run);
    for (let pass = 0; pass < 5 && !previous && !run.controller.signal.aborted && run.rows.length < 100; pass++) {
      await new Promise(resolve => setTimeout(resolve, 150));
      if (records.get(id) !== run || run.controller.signal.aborted) break;
      const next = await tell(id, documentId, { type: 'DISCOVER_DIRECT', run: run.id });
      if (next?.order || next?.rows?.length) {
        await updateQueue(id, run, next);
        await writeMatches(id, run);
      }
    }
    finishFill(run);
  } catch (error) {
    if (!run.controller.signal.aborted && records.get(id) === run) {
      markStale(run);
      run.state = 'FAILED';
      run.error = /^(Local |Unable to access|The active page changed)/.test(error.message) ? error.message :
        'Autofill could not finish. Check this page, backend and saved profile, then try again.';
    }
  }
  if (run.state !== 'AWAITING_REVIEW') endObservation(id, run);
  await publish(id, run);
}

function* fieldBatches(fields) {
  let batch = [];
  const encoder = new TextEncoder();
  for (const field of fields) {
    if (batch.length === 20 || encoder.encode(JSON.stringify([...batch, field])).length > 24 * 1024) {
      yield batch;
      batch = [];
    }
    batch.push(field);
  }
  if (batch.length) yield batch;
}

function verifiedMapping(mapping) {
  return mapping?.status === 'MATCHED' && mapping.source === 'PROFILE' &&
    (typeof mapping.suggestedValue === 'string' || Number.isFinite(mapping.suggestedValue));
}

async function updateQueue(id, run, result, previous) {
  if (!Array.isArray(result?.fields) || !Array.isArray(result.rows) || result.rows.length > 100) {
    throw new Error('Unexpected form scan response.');
  }
  const previousRows = previous && new Map(previous.rows.map(row => [row.fieldId, row]));
  const retryIds = previous && new Set(previous.rows.filter(retryable).map(row => row.fieldId));
  const rows = result.rows.map(row => {
    const prior = previousRows?.get(row.fieldId);
    return prior && ['VERIFIED', 'REJECTED'].includes(prior.status) ? { ...prior } : { ...row };
  });
  const fields = result.fields.filter(field => !retryIds || retryIds.has(field.fieldId));
  const candidates = new Set(fields.map(field => field.fieldId));
  for (const row of rows) {
    row.eligible = row.status === 'VERIFIED' || candidates.has(row.fieldId);
    if (!row.eligible && row.status === 'ELIGIBLE') row.status = 'SKIPPED';
  }
  for (const row of rows) {
    run.mappings.delete(row.fieldId);
    const index = run.rows.findIndex(item => item.fieldId === row.fieldId);
    if (index === -1) run.rows.push(row);
    else run.rows[index] = row;
  }
  const changedIds = new Set(rows.map(row => row.fieldId));
  run.fields = [...run.fields.filter(field => !changedIds.has(field.fieldId)), ...fields];
  if (Array.isArray(result.order)) {
    const position = new Map(result.order.map((fieldId, index) => [fieldId, index]));
    run.rows.sort((a, b) => (position.get(a.fieldId) ?? Infinity) - (position.get(b.fieldId) ?? Infinity));
  }
  await publish(id, run);
}

function finishFill(run) {
  run.current = null;
  run.aiConsent = null;
  if (run.controller.signal.aborted) {
    cancelPending(run);
    run.state = 'STOPPED';
  } else run.state = run.mappings.size ? 'AWAITING_REVIEW' : 'COMPLETED';
}

async function fill(id, run, selected) {
  try {
    await writeMatches(id, run, selected);
    finishFill(run);
  } catch (error) {
    markStale(run);
    run.error = error.message;
    run.state = 'FAILED';
  }
  if (run.state !== 'AWAITING_REVIEW') endObservation(id, run);
  await publish(id, run);
}

function markStale(run) {
  run.current = null;
  for (const row of run.rows) if (run.mappings.has(row.fieldId)) row.status = 'STALE';
  run.mappings.clear();
}

async function matchField(id, run, row) {
  const field = run.fields.find(item => item.fieldId === row.fieldId);
  if (!field) { row.status = 'STALE'; return; }
  let mapping;
  try {
    [mapping] = await analyze([field], run.controller.signal);
  } catch {
    if (!run.controller.signal.aborted) {
      row.status = 'FAILED';
      row.diagnostic = { ...row.diagnostic, direct: 'Analysis failed', reason: 'Local matching request failed' };
    }
    return;
  }
  if (run.controller.signal.aborted || records.get(id) !== run) return;
  await checkFresh(run);
  row.matched = verifiedMapping(mapping);
  row.diagnostic = { ...row.diagnostic, direct: mapping?.status ?? 'NOT_AVAILABLE',
    ...(mapping?.strategy ? { strategy: mapping.strategy } : {}),
    ...(mapping?.candidate ? { candidate: mapping.candidate } : {}),
    validation: row.matched ? 'Verified saved match' : 'No verified direct match',
    ...(!row.matched && mapping?.note ? { reason: mapping.note } : {}) };
  if (!row.matched && mapping?.note) row.reason = mapping.note;
  row.status = row.matched ? 'MATCHED' : mapping?.status === 'NEEDS_REVIEW' ? 'REVIEW' : 'UNAVAILABLE';
  if (row.matched) {
    run.mappings.set(field.fieldId, { ...mapping, channel: 'direct' });
    return;
  }
  const consent = run.aiConsent;
  if (row.status !== 'UNAVAILABLE' || consent?.fields.get(field.fieldId) !== JSON.stringify(field)) return;
  if (!await activeDocument(id, run)) { run.controller.abort(); return; }
  if (run.controller.signal.aborted || records.get(id) !== run) return;
  consent.fields.delete(field.fieldId);
  row.diagnostic.ai = 'Requested with consent';
  try {
    const review = await requestReview(consent.message, [field], run.controller.signal);
    if (run.controller.signal.aborted || records.get(id) !== run) return;
    const proposal = review.proposals.get(field.fieldId);
    if (review.providerError?.match(/^AI_[A-Z_]+$/)) {
      run.summary = (review.provider ? review.provider + ' used after ' : 'AI unavailable · ') + review.providerError;
    }
    if (proposal) {
      if (proposal.status === 'MATCHED') {
        const [confirmed] = await analyze([field], run.controller.signal);
        await checkFresh(run);
        if (verifiedMapping(confirmed) && confirmed.suggestedValue === proposal.suggestedValue &&
            (confirmed.optionLabel ?? null) === (proposal.optionLabel ?? null)) {
          row.diagnostic.validation = 'AI match independently verified';
          row.status = 'MATCHED';
          run.mappings.set(field.fieldId, { ...confirmed, channel: 'direct' });
          return;
        }
      }
      row.diagnostic.validation = 'User review required';
      row.status = proposal.status === 'GENERATED' ? 'GENERATED' : 'AI_MATCHED';
      run.mappings.set(field.fieldId, proposal);
    } else if (review.outcomes.get(field.fieldId) === 'NEEDS_REVIEW') row.status = 'REVIEW';
  } catch {
    row.diagnostic.reason = 'AI unavailable or request canceled';
  }
}

async function activeDocument(id, run) {
  const tab = await chrome.tabs.get(id).catch(() => null);
  return Boolean(tab?.active && tab.url === run.url && (!run.authorization || sites.get(id) === run.authorization));
}

async function prepareChoice(id, run, row, selected) {
  const field = run.fields.find(item => item.fieldId === row.fieldId);
  if (!field || field.type !== 'combobox') return true;
  // A lookup without choices supplies a search term only. The live choices
  // must pass a second, independent local analysis before a direct write.
  const [lookup] = await analyze([{ ...field, type: 'text', options: undefined }], run.controller.signal);
  await checkFresh(run);
  if (!await activeDocument(id, run)) run.controller.abort();
  if (run.controller.signal.aborted) return false;
  if (lookup?.strategy === 'excluded' || lookup?.strategy === 'conflict') {
    row.status = 'REVIEW';
    row.reason = lookup.note;
    return false;
  }
  const query = verifiedMapping(lookup) ? String(lookup.suggestedValue) : '';
  const result = await tell(id, run.documentId, { type: 'OPEN_DIRECT', run: run.id, fieldId: field.fieldId, query });
  if (!result?.options || (selected && JSON.stringify(result.options) !== JSON.stringify(field.options))) {
    row.status = 'STALE';
    row.reason = result?.reason || 'Options changed since review';
    return false;
  }
  field.options = result.options;
  return true;
}

async function closeChoice(id, run, row) {
  if (row.type !== 'combobox' || run.controller.signal.aborted) return;
  const closed = await tell(id, run.documentId, { type: 'CLOSE_DIRECT', run: run.id, rollback: row.status !== 'VERIFIED' });
  if (!closed) throw new Error('Local dropdown remained open. Close it before retrying.');
}

async function writeMatches(id, run, selected) {
  let steps = 0;
  while (!run.controller.signal.aborted && records.get(id) === run) {
    if (++steps > 400) throw new Error('Local form kept changing. Retry the remaining fields when it settles.');
    const index = run.rows.findIndex(row => selected ? row.fieldId === selected && run.mappings.has(selected)
      : row.status === 'ELIGIBLE' || run.mappings.get(row.fieldId)?.channel === 'direct');
    if (index < 0) break;
    if (!await activeDocument(id, run)) run.controller.abort();
    if (run.controller.signal.aborted || records.get(id) !== run) break;
    const row = run.rows[index];
    if (row.status === 'ELIGIBLE') {
      const refreshed = await tell(id, run.documentId, { type: 'DISCOVER_DIRECT', run: run.id, changedOnly: true });
      if (run.controller.signal.aborted || records.get(id) !== run) break;
      if (refreshed?.order || refreshed?.rows?.length) {
        await updateQueue(id, run, refreshed);
        if (refreshed.rows?.length || run.rows[index] !== row) continue;
      }
      run.state = 'MATCHING';
      run.current = { label: row.label, position: index + 1 };
      row.diagnostic = { order: ++run.sequence, ai: 'Not requested' };
      await publish(id, run);
      await markField(id, run, row.fieldId);
      if (await prepareChoice(id, run, row, false)) await matchField(id, run, row);
    } else if (selected && !await prepareChoice(id, run, row, true)) {
      run.mappings.delete(selected);
      selected = undefined;
    }
    const mapping = run.mappings.get(row.fieldId);
    if ((!selected && mapping?.channel !== 'direct') || !mapping) {
      await closeChoice(id, run, row);
      run.current = null;
      await publish(id, run);
      if (run.controller.signal.aborted || records.get(id) !== run) break;
      const changes = await tell(id, run.documentId, { type: 'DISCOVER_DIRECT', run: run.id, changedOnly: true });
      if (changes?.order || changes?.rows?.length) await updateQueue(id, run, changes);
      continue;
    }
    await checkFresh(run);
    if (run.controller.signal.aborted || records.get(id) !== run) break;
    run.state = 'FILLING';
    run.current = { label: row.label, position: index + 1 };
    await publish(id, run);
    await markField(id, run, row.fieldId);
    if (!await activeDocument(id, run)) run.controller.abort();
    if (run.controller.signal.aborted || records.get(id) !== run) break;
    row.attempted = true;
    try {
      const outcome = await tell(id, run.documentId, { type: 'WRITE_DIRECT', run: run.id, mapping });
      if (outcome?.status === 'REVIEW' && typeof outcome.reason === 'string') {
        row.status = 'REVIEW';
        row.reason = outcome.reason;
        row.diagnostic = { ...row.diagnostic, reason: outcome.reason, validation: 'Manual verification required',
          write: outcome.written ? 'Attempted' : 'Blocked by live revalidation' };
      } else row.status = ['VERIFIED', 'REVIEW', 'STALE'].includes(outcome) ? outcome : 'FAILED';
    } catch { row.status = 'FAILED'; }
    await closeChoice(id, run, row);
    if (row.type === 'combobox' && row.status === 'FAILED') row.reason = 'Selection was not retained';
    row.diagnostic ??= { order: ++run.sequence, ai: 'Previously reviewed' };
    row.diagnostic.write ??= row.status === 'STALE' || row.status === 'REVIEW' ? 'Blocked by live revalidation' : 'Attempted';
    row.diagnostic.verification = row.status;
    if (row.status === 'VERIFIED') delete row.reason;
    run.mappings.delete(row.fieldId);
    run.current = null;
    await publish(id, run);
    selected = undefined;
    if (run.controller.signal.aborted || records.get(id) !== run) break;
    const changes = await tell(id, run.documentId, { type: 'DISCOVER_DIRECT', run: run.id, changedOnly: true });
    if ((changes?.order || changes?.rows?.length) && !run.controller.signal.aborted) await updateQueue(id, run, changes);
  }
  run.current = null;
}

async function assistantReview(id, run, message) {
  const controller = run.controller;
  try {
    const fields = run.fields.filter(field => {
      const row = run.rows.find(item => item.fieldId === field.fieldId);
      return ['UNAVAILABLE', 'REVIEW', 'MATCHED'].includes(row.status) && !row.attempted;
    });
    if (!fields.length || !message.instruction.trim()) throw new Error('Local AI review has no eligible fields or instruction.');
    await checkFresh(run);
    const result = { proposals: new Map(), outcomes: new Map(), summary: '' };
    for (const batch of fieldBatches(fields)) {
      const review = await requestReview(message, batch, controller.signal);
      for (const [key, value] of review.proposals) result.proposals.set(key, value);
      for (const [key, value] of review.outcomes) result.outcomes.set(key, value);
      const diagnostic = review.providerError?.match(/^AI_[A-Z_]+$/) ?
        (review.provider ? review.provider + ' used after ' : 'AI unavailable · ') + review.providerError : '';
      result.summary = [...new Set([result.summary, diagnostic, review.summary].filter(Boolean))].join(' · ').slice(0, 1000);
    }
    await checkFresh(run);
    if (controller.signal.aborted || records.get(id) !== run) return;
    for (const row of run.rows) {
      const proposal = result.proposals.get(row.fieldId);
      if (proposal) {
        run.mappings.set(row.fieldId, proposal);
        row.status = proposal.channel === 'direct' ? 'MATCHED' : proposal.status === 'MATCHED' ? 'AI_MATCHED' : proposal.status;
      } else if (result.outcomes.get(row.fieldId) === 'NEEDS_REVIEW') row.status = 'REVIEW';
    }
    run.summary = result.summary;
  } catch (error) {
    if (controller.signal.aborted || records.get(id) !== run) return;
    run.error = /^(Local |Unexpected )/.test(error.message) ? error.message : 'Local AI processing failed.';
  }
  if (controller !== run.controller || records.get(id) !== run) return;
  finishFill(run);
  if (run.state !== 'AWAITING_REVIEW') endObservation(id, run);
  await publish(id, run);
}

export async function directAction(type, tab, message = {}) {
  if (type === 'DIRECT_AI_INFO') return Promise.all(['autofill', 'assistant'].map(readiness));
  const fixture = authorizedAutofillPage(tab?.url);
  const site = websiteOrigin(tab?.url);
  const authorization = !fixture && site ? await authorizationFor(tab?.id, tab.url) : null;
  if (tab?.id == null || (!fixture && (!authorization || authorization.url !== tab.url))) {
    if (type === 'DIRECT_STATUS') {
      if (!site || tab?.id == null) return { state: 'UNSUPPORTED', rows: [] };
      let offer = offered.get(tab.id);
      if (offer?.url !== tab.url) {
        offer = { url: tab.url, token: crypto.randomUUID() };
        offered.set(tab.id, offer);
      }
      return { state: 'UNAUTHORIZED', rows: [], site, target: offer.token };
    }
    if (type === 'DIRECT_AUTHORIZE' && site && offered.get(tab?.id)?.token === message.target &&
        offered.get(tab.id).url === tab.url) {
      const offer = offered.get(tab.id);
      const [probe] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => location.href })
        .catch(() => { throw new Error('Reopen AI Filler from the browser toolbar on this page.'); });
      const current = await chrome.tabs.get(tab.id);
      if (!probe?.documentId || probe.result !== tab.url || !current.active || current.url !== tab.url || offered.get(tab.id) !== offer) {
        throw new Error('This page changed. Authorize the new document.');
      }
      const grant = { url: tab.url, documentId: probe.documentId };
      sites.set(tab.id, grant);
      await chrome.storage.session.set({ [siteKey(tab.id)]: grant });
      return directAction('DIRECT_ACTIVATE', current);
    }
    if (type === 'DIRECT_ACTIVATE') return null;
    throw new Error('Authorize the active website before starting autofill.');
  }
  const { id, url } = tab;
  const run = records.get(id);
  if (type === 'DIRECT_STATUS') {
    const saved = (await chrome.storage.session.get(storageKey(id)))[storageKey(id)];
    if (!saved) return { state: 'IDLE', rows: [], site, authorized: true, fixture };
    if (!run && (busy(saved.state) || saved.state === 'AWAITING_REVIEW')) {
      return { ...saved, state: 'STOPPED', error: 'Operation interrupted. Start again.', site, authorized: true, fixture };
    }
    if (run && ['AWAITING_REVIEW', 'COMPLETED'].includes(run.state)) {
      const changes = run.documentId && await tell(id, run.documentId, { type: 'DIRECT_CHANGES', run: run.id }).catch(() => null);
      return { ...saved, site, authorized: true, fixture, run: run.id, summary: run.summary, changed: run.state === 'AWAITING_REVIEW' && changes?.changed === true,
        rows: saved.rows.map(row => {
      const proposed = run.mappings.get(row.fieldId);
      const field = run.fields.find(item => item.fieldId === row.fieldId);
      return proposed ? { ...row, proposed: proposed.optionLabel ?? proposed.suggestedValue, source: proposed.channel,
        review: proposed.review, reason: proposed.reason,
        editable: proposed.channel !== 'direct' && field?.type === 'textarea' } : row;
      }) };
    }
    return { ...saved, site, authorized: true, fixture };
  }
  if (type === 'DIRECT_STOP' && run && (busy(run.state) || run.state === 'AWAITING_REVIEW')) {
    run.controller.abort();
    if (run.state === 'AI_PROCESSING') {
      run.controller = new AbortController();
      run.state = run.mappings.size ? 'AWAITING_REVIEW' : 'COMPLETED';
      run.error = 'Local AI processing canceled. Verified fills are preserved.';
      await publish(id, run);
      return null;
    }
    if (run.state !== 'FILLING') { run.state = 'STOPPED'; run.current = null; cancelPending(run); }
    endObservation(id, run);
    await publish(id, run);
    return null;
  }
  if (type === 'DIRECT_ACTIVATE') {
    if (run || !tab.active) return null;
    const saved = (await chrome.storage.session.get(storageKey(id)))[storageKey(id)];
    if (saved || records.has(id)) return null;
  }
  if (type === 'DIRECT_AI' && message.kind === 'autofill' && run?.id === message.run &&
      (busy(run.state) || ['COMPLETED', 'AWAITING_REVIEW'].includes(run.state))) {
    const fields = new Set(run.rows.filter(row => row.eligible && !row.attempted &&
      ['ELIGIBLE', 'UNAVAILABLE'].includes(row.status)).map(row => row.fieldId));
    if (!fields.size) throw new Error('Local AI review has no eligible fields.');
    run.aiConsent = { message, fields: new Map(run.fields.filter(field => fields.has(field.fieldId))
      .map(field => [field.fieldId, JSON.stringify(field)])) };
    run.fallbackAuthorized = message.fallback?.consent === true;
    for (const row of run.rows) if (fields.has(row.fieldId) && row.status === 'UNAVAILABLE') row.status = 'ELIGIBLE';
    if (!busy(run.state)) {
      run.state = 'MATCHING';
      await publish(id, run);
      void fill(id, run);
    }
    return null;
  }
  if (run && busy(run.state)) throw new Error('Local autofill is already running.');
  if (type === 'DIRECT_CLEAR') { endObservation(id, run); await invalidateDirect(id); return null; }
  if (type === 'DIRECT_AI' && run?.id === message.run && ['COMPLETED', 'AWAITING_REVIEW'].includes(run.state)) {
    run.state = 'AI_PROCESSING';
    run.fallbackAuthorized = message.fallback?.consent === true;
    run.error = null;
    await publish(id, run);
    void assistantReview(id, run, message);
    return null;
  }
  if (type === 'DIRECT_DECIDE' && run?.id === message.run && run.state === 'AWAITING_REVIEW' &&
      run.mappings.get(message.fieldId)?.review === message.review) {
    if (message.decision === 'reject') {
      run.mappings.delete(message.fieldId);
      const row = run.rows.find(row => row.fieldId === message.fieldId);
      row.status = 'REJECTED';
      delete row.reason;
      delete row.proposed;
      if (!run.mappings.size) { run.state = 'COMPLETED'; endObservation(id, run); }
      await publish(id, run);
    } else {
      if (message.edited !== undefined) {
        const mapping = run.mappings.get(message.fieldId);
        const field = run.fields.find(item => item.fieldId === message.fieldId);
        if (mapping.channel === 'direct' || field?.type !== 'textarea' || !message.edited.trim()) {
          throw new Error('Local review edit is invalid.');
        }
        mapping.suggestedValue = message.edited.trim();
      }
      run.state = 'FILLING';
      await publish(id, run);
      void fill(id, run, message.fieldId);
    }
    return null;
  }
  if (!['DIRECT_START', 'DIRECT_ACTIVATE'].includes(type) && !(type === 'DIRECT_RETRY' && run?.url === url && run.rows.some(retryable))) {
    throw new Error('Local operation is no longer available. Start again.');
  }
  endObservation(id, run);
  const next = { id: crypto.randomUUID(), url, authorization, rows: [], fields: [], sequence: 0, mappings: new Map(), state: 'DETECTING', controller: new AbortController() };
  records.set(id, next);
  await publish(id, next);
  void detect(id, url, next, type === 'DIRECT_RETRY' ? run : null);
  return null;
}
