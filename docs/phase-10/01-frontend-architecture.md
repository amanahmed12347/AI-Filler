# Frontend architecture

React and Vite serve a hash-routed workspace. Pages own form drafts and pending decisions. The shared API client uses relative `/api` URLs, passes abort signals, parses JSON envelopes and supports multipart and binary responses. Resource reads abort on view changes. Profile writes use the quoted server revision where required.
