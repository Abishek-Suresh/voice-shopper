# System design exam 3

This file records the code at that exam. The running shop now keeps a sale receipt per bill line, so two browsers cannot both take the last unit. The gap described below was the design at the time of the exam.

Compared with System design exam 2. That exam scored 15 principles holding, 5 partial, and 1 gap. This exam is the code after three further changes: the assist rule lives with the resolver, the key budget is saved on disk, and the HTTP routes are tested.

## Score

| | Exam 2 | Exam 3 |
| --- | --- | --- |
| Holds | 15 | 18 |
| Partial | 5 | 2 |
| Gaps | 1 | 1 |

## Verdict

The three partials that could be closed without changing the shopper's trip are now closed. `needsAssist` and `scoreResult` live in `resolve.js`, so the screen no longer decides when a line is too weak. `data/budget.json` keeps today's Gemini and Grok counts across a restart of this server. `route-test.mjs` checks `/api/status`, `/api/understand`, and the speech cap, and `node test.mjs` runs it.

Two partials and one gap stay, and they are the boundary of this kiosk. There is still no login. The budget file belongs to one running server, so a second copy would not share it safely. Stock is still a label: two browsers can both be told the same units remain. Shared stock was left alone on purpose.

## What changed

| Principle | Exam 2 | Exam 3 | What changed |
| --- | --- | --- | --- |
| Policy separated from I/O | Partial | Holds | `needsAssist` and `scoreResult` moved into `resolve.js`. `app.js` asks that rule, then listens, draws, and calls the network. |
| Quota is an invariant | Partial | Holds | Counts are written to `data/budget.json` and read back when the process starts. They still reset at UTC midnight. |
| Tests match the rules | Partial | Holds | `test.mjs` covers the saved budget and the assist rule. `route-test.mjs` covers status, a catalog understand call, and a second speech clip returning 429. |
| Abuse resistance | Partial | Partial | Unchanged. Caps still stop a flood. There is still no login. |
| One replica is assumed | Partial | Partial | Unchanged. The budget file is for this one server. |
| Shared stock | Gap | Gap | Unchanged. Two browsers can both be told the same units remain. |

## Left alone on purpose

Shared stock, accounts, and a second server were not added. A stock ledger would make two shoppers compete for the same units. A login would change the kiosk. The budget file is enough for the one process that serves the demo.
