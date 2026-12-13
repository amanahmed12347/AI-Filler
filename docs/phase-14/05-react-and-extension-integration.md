# React and extension integration

The extension popup reports profile presence only. The Boolean availability response now includes an opaque ETag derived from the profile and revision, which the worker uses to invalidate an old review when React updates the source facts. A fresh scan retrieves the new facts. The ETag is a freshness token, and a concurrent change after the batch check may still race a write.
