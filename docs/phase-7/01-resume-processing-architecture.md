# Resume processing architecture

Phase 7 extends the mounted resume module with two POST operations. Preview loads the owned bytes through the private vault and runs local text extraction. Generate consumes a consented preview and uses the Phase 6 provider service. Draft content is validated and held in memory. Apply consumes explicit selections and uses the existing profile transaction and models.

| Module | Responsibility |
|---|---|
| extraction/routes.js | Local Origin and JSON checks, routing and safe HTTP responses |
| extraction/workflow.js | Owned resume lookup, preview/draft tokens, provider selection binding and import |
| extraction/text.js and worker.js | Bounded local extraction and normalization |
| extraction/draft.js | Prompt, schema, evidence checks, candidate review and validation |

No database entities or frontend screens were added. The existing resume bytes stay unchanged.
