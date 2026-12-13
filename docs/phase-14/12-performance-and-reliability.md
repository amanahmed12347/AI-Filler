# Performance and reliability

Browser measurements use monotonic elapsed time on the local Windows test host. Popup intervals include browser waiting and UI rendering. AI timings use deterministic mocks and must not be treated as live latency.

| Measurement | Observed elapsed time |
| --- | ---: |
| Readiness via Vite | 45 ms |
| Upload phase14.pdf | 179 ms |
| Local preview phase14.pdf | 3510 ms |
| Upload phase14.docx | 196 ms |
| Local preview phase14.docx | 1946 ms |
| Mocked résumé extraction | 168 ms |
| Profile retrieval via Vite | 15 ms |
| Popup refresh to profile status | 89 ms |
| Detection and local matching to review | 2837 ms |
| Approved native fill to result | 351 ms |
| Approved advanced choice to result | 1550 ms |
| Mocked AI mapping to review | 2296 ms |

The full scenario took 66.54 seconds. Detection and direct matching were measured together through the first visible review state. PDF and DOCX preview include extraction and UI wait. Single-run observations give no percentile or live-provider estimate.
