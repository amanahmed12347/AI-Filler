# Autofill backend architecture

Express mounts the analysis and configuration-health routes at /api/autofill. Analysis validates field snapshots, classifies safety and fit, and retrieves only relevant saved fields from the existing models. Exact local mappings short-circuit provider work. Unresolved eligible items can enter the Phase 6 AI service only after request-scoped authorization. The mapping parser verifies each result independently.

The module is read-only. No raw requests, provider output, history or results are persisted. It does not scan webpages or update DOM controls. Browser-side matching and final value verification remain extension work.
