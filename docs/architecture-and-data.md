# Architecture and implemented data model

![Actual architecture](assets/architecture.svg)

The Node.js server listens on loopback and serves exactly the three application files. It checks request paths and Host, rejects traversal and other routes, sets a content security policy, and delivers asset bodies with back-pressure handling. It does not process orders, authenticate users, or store records.

The browser loads one HTML document with mutually exclusive role screens. JavaScript maintains session/cart state in memory and saves one JSON object under `campusFoodLinkDB`. Reload signs the user out and discards the unsent cart while keeping saved records. All role, ownership, balance, and transition checks are client-side simulation.

![Logical data references](assets/data-model.svg)

| Collection | Identity and references | Implemented use |
|---|---|---|
| accounts | account_id; role; balance | Fictional identity and Student balance |
| vendors | vendor_id; account_id | Vendor account ownership |
| menuItems | menu_item_id; vendor_id | Price and active availability flag |
| orders | order_id; account_id; vendor_id | Stored total, timestamp, current status |
| orderItems | order_id + menu_item_id | Quantity and historical price_at_order |
| orderStatusHistory | history_id; order_id; changed_by | Supported status transitions |
| transactionLog | transaction_id; account_id; order_id | Signed Order Deduction and Order Refund |

These references represent the conceptual seven-entity model. localStorage enforces no SQL keys, foreign keys, CHECK constraints, relational transactions, or append-only audit protection. `Admin Adjustment` appeared in the original conceptual schema but has no implemented workflow. `Order Refund` is the implemented extension and belongs in the portfolio model.

Student submission validates role, positive integer quantities, active menu items, one vendor, and sufficient balance. Successful creation appends an order, its items, first status record, and negative deduction. An owning Vendor may advance Order Placed → Preparing → Ready for Pickup → Completed, or reject only at Order Placed. Rejection restores the original deduction once and appends a positive refund. Completed and Rejected are terminal.

Administrator reports read persisted orders, transaction and status records. Dates are UTC and inclusive. Rejected orders count toward order volume and demand, but not net value or items sold. The 92-day limit affects the day-by-day Peak Demand series, not all reports. Follow-up decisions are displayed but not saved. No real usage/session telemetry exists.

Storage failures block the UI and preserve the last stored bytes. A write may have changed the in-memory object before failing; the session is blocked and must be closed. Record-level corruption beyond the required collection shape is not fully validated. Stale tabs remain unsupported.
