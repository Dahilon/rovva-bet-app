# Product and Engineering Context

Before making material product or backend decisions, read [SPORTSBOOK_SIMULATION_BUILD_ROADMAP.md](SPORTSBOOK_SIMULATION_BUILD_ROADMAP.md). It is the VS Code-friendly source copy. The original [Word document](SPORTSBOOK_SIMULATION_BUILD_ROADMAP.docx) is retained as the formatted reference.

This roadmap is the project reference for the pre-license, fake-money simulator. Its key constraints are:

- Build a fixed-odds football vertical slice before exchange or hybrid modes.
- No real-money deposits, withdrawals, custody, or wagering.
- Treat the ledger, bet receipts, settlement records, and audit events as append-only.
- Use deterministic replay, fixed-point money and odds arithmetic, and idempotent domain operations.
- Buy commodity data where practical; own the control, risk, ledger, audit, and behavioral-data layers.

The current frontend is a prototype only. Do not represent it as a live, licensed betting product.
