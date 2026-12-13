# Autofill health endpoint

GET /api/autofill/health returns 200 with available true, configuration state, and provider/model or null. Supported states are configured, missing and invalid. The response reports local configuration only. It performs no provider request and does not prove model reachability or output accuracy. It is separate from the existing liveness and MongoDB readiness endpoints.

Example offline data `{"available":true,"configuration":"missing","provider":null,"model":null}`.
