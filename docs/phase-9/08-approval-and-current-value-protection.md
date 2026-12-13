# Approval and current-value protection

A populated value is eligible only if the current instruction contains a recognized correction verb and targets the field ID or label. A single-field request can also target “this field”, “the selected field” or “the current field”. Earlier history never establishes overwrite intent. Restricted, invalid and disabled fields remain excluded. A returned proposal always has PENDING_APPROVAL status. Every change still requires explicit user review.

The frontend must preserve the original snapshot, render old/new values and offer review choices. Compare the live form value with the snapshot again before an approved local change. A stale value requires a refresh and new review. Dismissal, failure and cancellation leave the form untouched.
