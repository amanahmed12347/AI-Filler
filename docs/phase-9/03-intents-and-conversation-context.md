# Intents and conversation context

| Intent | Result |
| --- | --- |
| PROPOSE_CHANGES | At least one independently validated pending proposal |
| CLARIFY | Asks the user which demo field and change they want |
| ANSWER | Returns a contextual answer using a verified fact when available |
| UNSUPPORTED | Explains the supported demo proposal scope |
| INSUFFICIENT_INFORMATION | Reports that no requested proposal could be verified |

These enum values reconstruct the recovered capabilities. Only the current message can explicitly authorize consideration of overwriting a populated field. History is caller-supplied, bounded, sanitized and passed as structured data. No session, conversation record or cross-request state is stored. Job descriptions supply context without becoming evidence about a person.
