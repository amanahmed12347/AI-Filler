# Proposal validation

The adapter parses provider JSON and the backend checks the response object's allowed keys, intent, warning and proposal limits, and status. Unknown or duplicate field IDs, invalid types, incompatible intent/proposal combinations and malformed output return a safe 502. For known fields the backend checks eligibility, source membership, value equality, type and option compatibility, and executable patterns. It omits unsafe, unverified and no-op proposals and emits fixed warnings. Generated text comes from a deterministic template using a verified fact. A proposal response with no surviving change becomes INSUFFICIENT_INFORMATION.

The backend builds labels and current values from the validated request. It generates the public answer, reasons and warnings independently. An answer reference must resolve to an eligible fact before the fact can appear in the public response.
