# Extension architecture

The MV3 popup requests status through the worker. The worker uses an enumerated loopback API client and sends a document-scoped ping to an explicitly authorized fixture. Inter and system fallbacks render locally.
