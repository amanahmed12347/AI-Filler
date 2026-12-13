# AI assistant architecture

Phase 0 recovered an instruction-driven assistant for demo forms, limited to proposals with user approval. Phase 9 implements it as a stateless, read-only Express module. Chat validates the origin and JSON, resolves the local profile, classifies fields with Phase 8 rules, and projects only relevant facts. An authorized request goes through the Phase 6 provider factory. The server validates the structured reply, reconstructs proposal values and returns review data.

The two business operations are POST /api/agent/chat and GET /api/agent/health. There is no persistence, action executor or apply operation. The recognized intent names and JSON shape are reconstruction decisions. [Approved API baseline](../phase-0/06-api-contracts.md) · [Implementation](../../backend/src/modules/agent/assistant.js)
