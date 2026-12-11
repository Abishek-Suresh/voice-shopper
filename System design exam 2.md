# System design exam 2

This file records the code at that exam. The running shop now subtracts stock on a confirmed line and restores it only when that line is removed or the bill is cleared before payment.

Compared with [System design exam](file:///Users/laptop/.cursor/projects/Users-laptop-Cursor-projects-Voice-Shopper/canvases/system-design-exam.canvas.tsx), which reviewed `main` at `bfad42c` before the redesign. This exam is the code after that work: `budget.js`, the visible daily cap, the speech cap, tab persistence, and the removal of Turnstile.

## Score

| | Exam 1 | Exam 2 |
| --- | --- | --- |
| Holds | 12 | 15 |
| Partial | 6 | 5 |
| Gaps | 3 | 1 |

## Verdict

The kiosk now matches the principles that were unfinished for one shopper. The bill survives a refresh in the same tab. The Gemini and Grok budget is visible on `/api/status`, logged when it is hit, and covered by tests. A speech flood falls back to the browser voice. A second yes does not add the same line again. Turnstile is gone, because it never rejected a request and the budget is the control that actually protects the keys.

What remains is the boundary of this product. Stock is still a label, not a reservation. The budget still lives in one process and resets when that process restarts. `app.js` still owns both the screen and the decision to call assist. Those are not broken shopping behavior. They are the difference between this kiosk and a shared store.

## What changed

| Principle | Exam 1 | Exam 2 | What changed |
| --- | --- | --- | --- |
| Single source of truth | Holds | Holds | Unchanged. Aisle, price, and stock still come only from the catalog. |
| Deterministic core | Holds | Holds | Unchanged. The model is still only a rewrite on a weak local hear. |
| Confirm before mutation | Holds | Holds | Unchanged. A bill line still needs an explicit yes. |
| Degrade instead of fail | Holds | Holds | Unchanged, and now also true for a spent speech budget. |
| Secrets stay on the server | Holds | Holds | Unchanged. Status reports budget counts, not keys. |
| Conversation is a state machine | Holds | Holds | Unchanged. |
| Voice latency | Holds | Holds | Unchanged. The common path still does not wait on a model. |
| Do not trust the model | Holds | Holds | Unchanged. A worse rewrite is still discarded. |
| Server does not own the trip | Holds | Holds | Stronger. The server still stores no bill, and the browser now keeps the trip itself. |
| A new product is data | Holds | Holds | Unchanged. |
| Deploy split | Holds | Holds | Unchanged. |
| Honest empty stock | Holds | Holds | Unchanged. |
| A trip survives reload | Gap | Holds | Language, the open question, the queue, and the bill are saved in `sessionStorage` for this tab. Closing the tab still starts over. |
| Operators can see the cap | Gap | Holds | `/api/status` returns Gemini and Grok used/cap for the UTC day. The server logs when a cap stops a call. |
| A repeated yes is safe | Partial | Holds | After a line is added, the confirm is cleared. A second yes does not add it again. Covered in `test.mjs`. |
| Policy separated from I/O | Partial | Partial | `budget.js` is now separate. `app.js` still mixes the microphone, the screen, and the assist decision. |
| Quota is an invariant | Partial | Partial | The rules are real, tested, and visible. They still reset on process restart and are not shared across instances. |
| Abuse resistance | Partial | Partial | Speech is capped at 40 clips per address each 10 minutes. Turnstile was removed because it did not block anyone. There is still no login. |
| One replica is assumed | Partial | Partial | Unchanged. Railway is still one process. |
| Tests match the rules | Partial | Partial | `test.mjs` now covers the budget and the repeated yes. The HTTP routes themselves are still not in that file. |
| Shared stock | Gap | Gap | Unchanged. Two browsers can both be told the same units remain. |

## Left alone on purpose

A database, accounts, and a shared inventory ledger were not added. Exam 1 said those solve the shared-stock gap and also throw away the property that makes the demo reliable: the shopping trip does not depend on a server session. That judgment still stands.
