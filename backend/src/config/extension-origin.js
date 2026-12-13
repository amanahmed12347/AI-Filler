const extensionOrigin = 'chrome-extension://npddmhiagahdmocfcpknjbachnekapck';

export function isDirectExtensionRequest(req) {
  return req.method === 'POST' && ['/api/autofill/analyze', '/api/agent/chat'].includes(req.originalUrl) &&
    req.get('Origin') === extensionOrigin;
}
