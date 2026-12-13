# Source and confidence validation

Provider references are scoped to the individual field's permitted facts. A high score cannot validate an invented reference or value. Automatic matches require one compatible saved fact. URLs compare exactly. Text uses NFC, case and whitespace comparison, then returns the saved representation. Phone comparison can ignore punctuation only if digits and explicit plus notation agree. Numeric controls require saved numeric values, and year/month/day precision is not inferred.

A historical confidence cutoff was unavailable. The reconstruction uses 0.85 for provider matches and review suggestions. Lower confidence is downgraded and stripped of the proposed value. Confidence 1 for an exact local match is a deterministic marker, not a measured probability. A generated answer always remains review-only. Multiple applicable facts and truncated context do not become automatic matches.
