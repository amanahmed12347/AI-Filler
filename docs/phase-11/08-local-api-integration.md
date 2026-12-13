# Local api integration

The worker uses GET /api/ready, GET /api/profile?projection=availability, GET /api/autofill/health and GET /api/agent/health. The existing profile operation now supports a Boolean-only projection. The local host and frontend Origin protections remain in force. [Chrome network requests](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests)
