# Tab state and lifecycle

Session storage keys use the tab ID and hold only the connection flag. Navigation and closure remove the record. A short-lived request token prevents stale acknowledgements during a pending ping. [Chrome storage](https://developer.chrome.com/docs/extensions/reference/api/storage)
