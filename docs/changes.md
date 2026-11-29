# Portfolio corrections and adaptation

The original academic archive and the private 79-file candidate are preserved. This release contains focused changes in a separate edition.

| Area | Change and purpose |
|---|---|
| Keyboard focus | Clear Order moves focus to the visible review heading; demo load/cancel return focus to their visible trigger. Existing Vendor lifecycle focus behavior remains. |
| Tests | Report datasets are counted once, the unconditional pass entry is removed, and browser tests assert exact filtered report values and three focus outcomes. Generated screenshots go to ignored test output. |
| Documents | Corrected the architecture narrative and guide references, linked extracted charter references, qualified the historical WBS color legend and fixed narrow-screen wrapping. |
| Report and presentation | Retained substantial Unit 9 narrative/tables and ten adapted Unit 10 slides; added checked PDF viewing editions. The final slide's preparation status is synchronized with the release. |
| Public organization | Retained meaningful source, tests, fixtures, planning/design assets, guides and screenshots. Replaced internal raw logs/QA handoffs/scorecards with concise release results. Rebuilt inventory and SHA-256 manifest for this edition. |
| Git checkout integrity | Added .gitattributes to preserve exact release bytes across Windows and other checkouts, including mixed original line endings covered by the SHA-256 manifest. |

Earlier candidate fixes to active-hover contrast, Vendor lifecycle focus and blocking storage failures remain. The Node static server and both server checkers are unchanged from the accepted academic baseline. No production backend, authentication, database, real payments, new product feature or public hosting was introduced. See [verification](testing.md), [provenance](../source-provenance.json) and [limitations](security-and-limitations.md).
