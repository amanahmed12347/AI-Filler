# Backend foundation

The Express app factory accepts validated configuration and a readiness callback. Starting the process first connects to Mongoose, then binds HTTP to 127.0.0.1:8082. Unavailable MongoDB at startup yields a sanitized startup failure. After a successful start, liveness remains independent of readiness. The readiness check probes for a writable replica-set primary.

Host and Origin checks run before restricted CORS and the 32 KiB JSON parser. Helmet installs standard headers. JSON responses use success, message, timestamp and optional data. Malformed input, payload limits, disallowed callers, unknown paths and internal errors return safe envelopes. Signal handling closes HTTP and Mongoose.

The Phase 0 inventory lists 38 business operations but leaves process and database probes unspecified. The Phase 1 foundation adds GET /api/health and GET /api/ready as operational probes only. Business operations implemented this phase total zero.

Configuration keys are HOST, PORT, MONGODB_URI, NODE_ENV, FRONTEND_ORIGIN and PRIVATE_STORAGE_DIR. Native Node environment loading replaces dotenv. Private storage is reserved for a later phase.
