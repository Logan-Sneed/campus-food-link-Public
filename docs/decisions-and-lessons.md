# Decisions, acceptance, and lessons

The accepted original is R4.1-FINAL-HANDOFF rev 2, package manifest SHA-256 `1b65ae29f9e0e61f6394a3674ed8f2c8bfb8789290081b83f229ae4f96744307`. Repository acceptance identity and decision DEC-20261028-U9-ACCEPT-034 record owner acceptance on October 28 with documented limitations. The frozen package README’s earlier “not accepted” wording is historical; the later closeout record governs acceptance.

DEC-20261028-U9-TEST-035 adopted TC-012-S1 v1.0 and AT-X1-S1 v1.0 prospectively. This candidate executes them under their own identifiers. Original TC-012 and AT-X1 deviations remain unchanged, and the historical result stays 59 executed / 57 unconditional passes / 2 deviations.

The original architecture deliberately favored a deterministic browser prototype over a backend, SQL service, real authentication, or payments. The portfolio preserves that choice. Bounded portfolio changes address hover contrast, keyboard focus, and storage failures. The final release also corrects focus after clearing an order and loading/canceling demonstration data. Single-tab use remains a documented operating constraint rather than a new concurrency system.

Lessons retained from report section 11: requirements and acceptance criteria should precede implementation; displayed values must be compared with saved records; initial passing tests can miss later integration defects; AI handoffs need precise permitted scope and evidence; and closeout needs accurate identity, usable guides, and honest limitations. The source does not establish measured improvements in campus operations.

Future backend work, production security, management features, recovery services, real-device studies, and concurrency are historical future directions. None was commissioned or implemented for this portfolio task.
