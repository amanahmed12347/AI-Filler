import { connection } from './api.mjs';
import { authorizedPage, validRequest } from './protocol.mjs';
import { directAction, invalidateDirect, revokeWebsite } from './direct.mjs';

const workspace = 'http://127.0.0.1:5173/';
const pending = new Map();
const key = id => 'tab:' + id;

function clear(id) {
  revokeWebsite(id);
  void invalidateDirect(id);
  pending.delete(id);
  void chrome.storage.session.remove(key(id));
}
chrome.tabs.onRemoved.addListener(clear);
chrome.tabs.onUpdated.addListener((id, change) => {
  if (change.status === 'loading' || change.url) clear(id);
});

async function handle(message) {
  const { type } = message;
  if (type === 'GET_CONNECTION_STATUS') return connection();
  if (type === 'OPEN_WORKSPACE') {
    const tabs = await chrome.tabs.query({ url: workspace + '*' });
    const existing = tabs.find(tab => tab.url?.split(/[?#]/)[0] === workspace);
    if (existing) {
      await chrome.windows.update(existing.windowId, { focused: true });
      await chrome.tabs.update(existing.id, { active: true });
    } else await chrome.tabs.create({ url: workspace });
    return null;
  }
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (type.startsWith('DIRECT_')) return directAction(type, tab, message);
  if (tab?.id == null) throw new Error('No active tab found.');
  if (!authorizedPage(tab.url)) throw new Error('Activate an authorized local connection fixture.');
  const id = key(tab.id);
  if (type === 'GET_TAB_STATE') return (await chrome.storage.session.get(id))[id] ?? { connected: false };

  const token = Symbol();
  pending.set(tab.id, token);
  try {
    const [result] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['fixture.js'] });
    if (!result?.documentId) throw new Error();
    const reply = await chrome.tabs.sendMessage(tab.id, { type: 'PING_FIXTURE' }, { documentId: result.documentId });
    if (reply?.connected !== true || pending.get(tab.id) !== token) throw new Error();
    const state = { connected: true };
    await chrome.storage.session.set({ [id]: state });
    if (pending.get(tab.id) !== token) {
      if (!pending.has(tab.id)) await chrome.storage.session.remove(id);
      throw new Error();
    }
    return state;
  } catch {
    throw new Error('The fixture did not respond. Check site access and retry.');
  } finally {
    if (pending.get(tab.id) === token) pending.delete(tab.id);
  }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!validRequest(message, sender, chrome.runtime)) {
    respond({ ok: false, error: 'Unsupported or unauthorized extension request.' });
    return false;
  }
  handle(message).then(data => respond({ ok: true, data }), error => respond({
    ok: false, error: /^(Local |Unexpected |Activate |No active |The fixture |Authorize |Reopen |This page )/.test(error.message)
      ? error.message : 'Local extension operation failed. Try again.',
  }));
  return true;
});
