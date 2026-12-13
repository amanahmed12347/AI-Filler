const node = id => document.getElementById(id);
const set = (id, value) => {
  if (node(id).textContent !== String(value)) node(id).textContent = value;
};

async function request(type, payload = {}) {
  const reply = await chrome.runtime.sendMessage({ type, ...payload }).catch(() => null);
  if (!reply?.ok) throw new Error(reply?.error ?? 'Extension unavailable. Reopen the popup and retry.');
  return reply.data;
}
async function refresh() {
  ready = false;
  node('refresh').disabled = true;
  set('status', '');
  set('backend', 'Checking…');
  for (const id of ['database', 'profile', 'autofill', 'assistant']) set(id, '—');
  try {
    const status = await request('GET_CONNECTION_STATUS');
    set('backend', 'Connected');
    for (const [key, value] of Object.entries(status)) set(key, value);
    ready = status.database === 'Ready' && status.profile === 'Available';
    if (ready && !activated) {
      activated = true;
      await request('DIRECT_ACTIVATE').catch(error => { commandError = error.message; });
    }
    if (status.database !== 'Ready') set('status', 'Start local MongoDB, then refresh.');
    else if (status.profile === 'Missing') set('status', 'Open the workspace to create your profile.');
  } catch (error) {
    set('backend', 'Check failed');
    set('status', error.message);
  } finally {
    node('refresh').disabled = false;
    void updateDirect();
  }
}

node('refresh').addEventListener('click', refresh);
node('workspace').addEventListener('click', () => request('OPEN_WORKSPACE').catch(error => set('status', error.message)));
node('fixture').addEventListener('click', async () => {
  node('fixture').disabled = true;
  try {
    await request('TEST_CONTENT_CONNECTION');
    set('fixture-status', 'Fixture connected.');
  } catch (error) { set('fixture-status', error.message); }
  finally { node('fixture').disabled = false; }
});
let ready = false;
let activated = false;
let displayed = '';
let commandError = '';
let updating = false;
let sending = false;
let currentRun;
let authorizationTarget;
let aiAvailable = false;
let currentRows = [];
let aiReadiness = [];
let lastFallbackConsent = null;
let aiFieldSignature = '';
const stages = { IDLE: 'Ready to scan.', UNAUTHORIZED: 'Authorize this page to get started.',
  UNSUPPORTED: 'Open AI Filler from the toolbar on a supported HTTPS page.',
  DETECTING: 'Detecting controls…', MATCHING: 'Checking local matches…', AWAITING_REVIEW: 'Review the remaining suggestions.',
  FILLING: 'Filling verified matches…', AI_PROCESSING: 'Processing the authorized AI request…',
  COMPLETED: 'Finished processing.', STOPPED: 'Stopped. Existing field values are preserved.', FAILED: 'Autofill could not finish.' };
const outcomes = { ELIGIBLE: 'Eligible', MATCHED: 'Verified match', VERIFIED: 'Verified filled', REVIEW: 'Review required',
  STALE: 'Changed since scanning', SKIPPED: 'Skipped', ALREADY_PRESENT: 'Existing value preserved', UNAVAILABLE: 'No direct match',
  FAILED: 'Verification failed', CANCELED: 'Canceled before application', REJECTED: 'Rejected', AI_MATCHED: 'AI-reviewed match', GENERATED: 'Generated suggestion',
  PENDING_APPROVAL: 'Assistant proposal · Pending approval' };

async function updateDirect() {
  if (updating) return;
  updating = true;
  try {
    const { state, rows, error, run, summary, changed, current, fallbackAuthorized, site, authorized, fixture, target } = await request('DIRECT_STATUS');
    if (currentRun !== run) resetAiConsent();
    currentRun = run;
    lastFallbackConsent = fallbackAuthorized ?? null;
    currentRows = rows;
    authorizationTarget = target;
    const busy = ['DETECTING', 'MATCHING', 'FILLING', 'AI_PROCESSING'].includes(state);
    const review = state === 'AWAITING_REVIEW';
    node('direct-start').disabled = sending || !ready || busy || review || !authorized;
    node('direct-start').hidden = state === 'UNAUTHORIZED';
    node('website-authorize').hidden = state !== 'UNAUTHORIZED';
    node('website-authorize').disabled = sending || !ready;
    node('website-help').hidden = state !== 'UNAUTHORIZED';
    set('website', fixture ? 'Local fixture · Available' : site ?
      new URL(site).host + (authorized ? ' · Authorized for this page' : ' · Authorization required') : 'No supported active page');
    node('direct-stop').hidden = !(busy || review);
    node('direct-retry').hidden = !ready || busy || review || !rows.some(row => ['FAILED', 'UNAVAILABLE', 'STALE'].includes(row.status));
    node('direct-clear').hidden = busy || ['IDLE', 'UNAUTHORIZED', 'UNSUPPORTED'].includes(state);
    node('result-review').hidden = rows.length === 0;
    aiAvailable = Boolean(run) && (!busy || ['MATCHING', 'FILLING'].includes(state));
    if (node('ai-review').open) renderAI();
    const signature = JSON.stringify([state, rows, error, commandError, summary, changed, site, run, current]);
    if (signature === displayed) return;
    displayed = signature;
    const verified = rows.filter(row => row.status === 'VERIFIED').length;
    set('count-detected', rows.length);
    set('count-filled', verified);
    set('count-pending', rows.filter(row => row.review || row.status === 'REVIEW').length);
    const remaining = rows.filter(row => ['ELIGIBLE', 'MATCHED'].includes(row.status)).length;
    const processed = rows.length - remaining;
    set('current-field', current ? 'Processing field ' + current.position + ' of ' + rows.length +
      ' · ' + current.label + (state === 'MATCHING' ? ' · Matching saved information' : ' · Verifying value') : '');
    const count = (...states) => rows.filter(row => states.includes(row.status)).length;
    const counts = rows.length ? [
      rows.length + ' detected', rows.filter(row => row.eligible).length + ' eligible',
      rows.filter(row => row.matched).length + ' matched',
      processed + ' processed', remaining + ' remaining', verified + ' verified',
      count('SKIPPED', 'ALREADY_PRESENT') + ' skipped', count('REVIEW', 'STALE') + ' for review',
      count('UNAVAILABLE') + ' unavailable', count('FAILED') + ' failed',
    ].join(' · ') : '';
    const completion = state === 'COMPLETED' && verified === 0 ?
      (rows.some(row => row.eligible) ? 'No verified saved match was filled.' : 'No eligible empty fields were found.') : '';
    set('direct-status', [commandError || error || stages[state], completion, counts,
      changed ? 'Form changed. Clear the results and scan again to review new fields.' : ''].filter(Boolean).join(' '));
    set('ai-summary', summary ?? '');
    const needsReview = row => row.review || row.status === 'REVIEW';
    const reviewRows = rows.filter(needsReview);
    node('field-review').hidden = reviewRows.length === 0;
    const renderRow = row => {
      const item = document.createElement('li');
      item.textContent = row.label + ' — ' + outcomes[row.status] + (row.proposed == null ? '' : ' · ' + String(row.proposed));
      if (row.reason) item.append(document.createTextNode(' · ' + row.reason));
      if (row.status === 'UNAVAILABLE' && row.diagnostic?.candidate) {
        item.append(document.createTextNode(' · saved field: ' +
          row.diagnostic.candidate.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()));
      }
      if (row.source === 'assistant' && row.review) item.append(document.createTextNode(' · Current at scan: empty'));
      let edit;
      if (row.editable) {
        const label = document.createElement('label');
        label.textContent = 'Edit proposed text';
        edit = document.createElement('textarea');
        edit.maxLength = 1000;
        edit.value = row.proposed;
        label.append(edit);
        item.append(label);
      }
      const decisions = document.createElement('div');
      decisions.className = 'review-actions';
      if (row.review) for (const decision of ['apply', 'reject']) {
        const button = document.createElement('button');
        button.textContent = decision === 'apply' ? 'Approve' : 'Reject';
        button.setAttribute('aria-label', button.textContent + ' ' + row.label);
        button.addEventListener('click', async () => {
          const edited = decision === 'apply' && edit && edit.value !== row.proposed ? edit.value : undefined;
          try { await request('DIRECT_DECIDE', { run, review: row.review, fieldId: row.fieldId, decision,
            ...(edited === undefined ? {} : { edited }) }); }
          catch (error) { commandError = error.message; }
          void updateDirect();
        });
        decisions.append(button);
      }
      if (decisions.childElementCount) item.append(decisions);
      return item;
    };
    node('direct-results').replaceChildren(...rows.filter(row => !needsReview(row)).map(renderRow));
    node('direct-review').replaceChildren(...reviewRows.map(renderRow));
  } catch (error) { set('direct-status', error.message); }
  finally { updating = false; }
}

for (const action of ['start', 'stop', 'retry', 'clear']) {
  node('direct-' + action).addEventListener('click', async () => {
    if (sending) return;
    sending = true;
    commandError = '';
    try { await request('DIRECT_' + action.toUpperCase()); }
    catch (error) { commandError = error.message; }
    finally { sending = false; void updateDirect(); }
  });
}

function resetAiConsent() {
  node('ai-consent').checked = false;
  node('ai-fallback-consent').checked = false;
}

function selectedAI() {
  return aiReadiness[node('ai-kind').value === 'assistant' ? 1 : 0];
}
function renderAI() {
  const assistant = node('ai-kind').value === 'assistant';
  const model = selectedAI();
  const rows = currentRows.filter(row => row.eligible && !row.attempted &&
    (assistant ? ['UNAVAILABLE', 'REVIEW', 'MATCHED'].includes(row.status) : ['UNAVAILABLE', 'ELIGIBLE'].includes(row.status)));
  const configured = model?.configuration === 'configured';
  set('ai-model', configured ? 'Configured locally · ' + model.provider + ' · ' + model.model :
    model ? 'AI configuration ' + model.configuration : 'AI readiness unavailable.');
  const priority = model?.priority;
  const describe = entry => [entry.provider, entry.model, entry.configuration, entry.availability, entry.issue].filter(Boolean).join(' · ');
  const fallback = priority?.fallback;
  if (priority) set('ai-model', 'Primary · ' + describe(priority.primary) + (ready ? ' · Local matching available' : ' · Local matching needs a saved profile and ready database'));
  set('ai-fallback', fallback ? 'Fallback · ' + describe(fallback) + ' · ' +
    (node('ai-fallback-consent').checked ? 'Selected for next request' :
      lastFallbackConsent === true ? 'Authorized on last request' : 'Separate consent required') : '');
  node('ai-fallback-control').hidden = fallback?.availability !== 'mock-ready';
  set('ai-setup', priority ? 'Live AI is disabled. Local matching remains available.' :
    'Configure a provider and model on the local backend, then restart Express.');
  node('ai-setup').hidden = configured && !priority;
  node('ai-scan').hidden = !configured || aiAvailable;
  node('ai-controls').hidden = !configured || !aiAvailable;
  node('assistant-fields').hidden = !assistant;
  const signature = JSON.stringify(rows.map(row => row.label));
  if (signature !== aiFieldSignature) {
    aiFieldSignature = signature;
    node('ai-fields').replaceChildren(...rows.map(row => {
      const item = document.createElement('li');
      item.textContent = row.label;
      return item;
    }));
  }
  node('ai-request').disabled = sending || !aiAvailable || !configured || !rows.length || !node('ai-consent').checked ||
    (assistant && (!node('ai-instruction').value.trim() || currentRows.some(row => row.status === 'ELIGIBLE')));
}
node('ai-review').addEventListener('toggle', async () => {
  if (!node('ai-review').open) return;
  resetAiConsent();
  aiReadiness = await request('DIRECT_AI_INFO').catch(() => []);
  renderAI();
});
node('assistant-open').addEventListener('click', () => {
  node('ai-kind').value = 'assistant';
  resetAiConsent();
  node('ai-review').open = true;
  node('ai-review').querySelector('summary').focus();
  renderAI();
});
node('website-authorize').addEventListener('click', async () => {
  if (sending || !authorizationTarget) return;
  sending = true;
  commandError = '';
  try { await request('DIRECT_AUTHORIZE', { target: authorizationTarget }); }
  catch (error) { commandError = error.message; }
  finally { sending = false; void updateDirect(); }
});
for (const name of ['ai-kind', 'ai-instruction', 'ai-job', 'ai-consent', 'ai-fallback-consent']) {
  node(name).addEventListener('input', () => {
    if (!['ai-consent', 'ai-fallback-consent'].includes(name)) resetAiConsent();
    renderAI();
  });
}
node('ai-request').addEventListener('click', async () => {
  if (sending || !node('ai-consent').checked) return;
  const { provider, model, priority } = selectedAI();
  const fallback = node('ai-fallback-consent').checked && priority?.fallback?.availability === 'mock-ready'
    ? { consent: true, provider: priority.fallback.provider, model: priority.fallback.model } : null;
  resetAiConsent();
  sending = true;
  commandError = '';
  renderAI();
  try {
    await request('DIRECT_AI', { run: currentRun, kind: node('ai-kind').value, provider, model,
      instruction: node('ai-instruction').value, jobDescription: node('ai-job').value, consent: true, ...(fallback ? { fallback } : {}) });
  } catch (error) { commandError = error.message; }
  finally { sending = false; void updateDirect(); }
});
setInterval(updateDirect, 400);
void refresh();
