# Assistant health endpoint

GET /api/agent/health returns HTTP 200 and an envelope whose data holds available, configuration, provider and model. Available indicates that the route exists. Configuration is configured, missing or invalid. Provider and model may be null. Health reads the existing adapter’s readiness flags and does not need a profile, send a provider request or test quota. It never returns keys. As with other read endpoints, requests with a supplied Origin are subject to the global origin policy.
