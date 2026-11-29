# Delivered versus planned requirements

Original requirements and design/test associations are retained in final report sections 4.3, 4.4, 4.9, and 6.9. This matrix records actual delivery without changing historical scope.

| ID | Planned capability | Candidate delivery | New verification |
|---|---|---|---|
| FR01 | Menu browsing and ordering | Implemented; single-vendor cart | Browser ordering, availability, cart and balance checks; logic suite |
| FR02 | Simulated balance display/deductions | Implemented, including eligible refunds | Reference $12.25 order; deduction/refund assertions; logic financial groups |
| FR03 | Vendor menu management | Not implemented | Source/UI inspection; no fabricated test pass |
| FR04 | Order processing and status visibility | Implemented through terminal states | TC-012-S1, refund guard, browser reload; logic lifecycle/ownership groups |
| FR05 | Administrator account and balance control | Not implemented | Source/UI inspection; no fabricated test pass |
| FR06 | Three operational reports | Implemented with filters | Seven independently computed expected cases; three browser report views |
| FR07 | Role access control | Partial, browser simulation | Role UI and logic guards; no trusted identity boundary |
| FR08 | Audit logging | Partial, supported order/balance events | Logic status/transaction checks; no protected audit service or report access log |
| NFR01 | Mobile ordering usability | Emulated responsive evidence | 375/768/1280 widths; no physical-device or human usability claim |
| NFR02 | Keyboard-accessible interface | Targeted remediation and checks | Vendor keyboard progression, focus, visible headings and navigation; broader assistive-tech audit pending |
| NFR03 | Security | Partial client checks + hardened local delivery | Server security 43/43 ×3; no production security claim |
| NFR04 | Data integrity and reliability | Supported scenarios; single-tab restriction | Logic 80 checks, reload persistence, corrupted/unavailable/write-failure storage tests; stale-tab loss reproduced |
| NFR05 | Extendible data model | Four-vendor demonstration | 4 vendors / 10 accounts / 29 orders; no load or concurrency qualification |

SC01–SC03 were accepted as met within the academic prototype scope on October 28, 2026 (DEC-20261028-U9-ACCEPT-034). That acceptance belongs to the frozen original. The portfolio derivative has its own release verification; academic acceptance is not a production certification. No production or business-impact metric is claimed.
