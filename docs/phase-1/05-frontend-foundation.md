# Frontend foundation

React renders a local connection screen with Backend and MongoDB status. It distinguishes a pending check, a successful connection, a connected backend with unavailable database, and an unreachable backend. The user can recheck. Status updates are announced politely and state uses visible text.

Vite binds to 127.0.0.1:5173 with strictPort, forwarding relative /api requests to Express on port 8082 by default. For a custom Express port, set the same PORT in the frontend terminal environment. The Vite build produces static assets and does not bundle proxy behavior. Browser verification used Microsoft Edge against the live development proxy.

The screen is a foundation check. Product routes and application screens are Phase 10 scope.
