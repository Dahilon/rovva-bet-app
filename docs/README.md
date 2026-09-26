# Product and Engineering Context

For the current product status, completed interface work, missing screens, completion criteria, and recommended next steps, read [ROVVA_PRODUCT_SKELETON_STATUS.md](ROVVA_PRODUCT_SKELETON_STATUS.md). Treat it as the living progress reference and update it after meaningful product milestones.

Before making material product or backend decisions, read [SPORTSBOOK_SIMULATION_BUILD_ROADMAP.md](SPORTSBOOK_SIMULATION_BUILD_ROADMAP.md). It is the VS Code-friendly source copy. The original [Word document](SPORTSBOOK_SIMULATION_BUILD_ROADMAP.docx) is retained as the formatted reference.

Before changing the public web shell, navigation, market shelves, cards, right rail, or footer, read [ROVVA_DESKTOP_APP_SHELL_SPEC.md](ROVVA_DESKTOP_APP_SHELL_SPEC.md). It records the desktop reference inspection, translates the useful interaction patterns into Rovva's sportsbook model, and includes an implementation prompt and acceptance checklist.

This roadmap is the project reference for the pre-license, fake-money simulator. Its key constraints are:

- Build a fixed-odds football vertical slice before exchange or hybrid modes.
- No real-money deposits, withdrawals, custody, or wagering.
- Treat the ledger, bet receipts, settlement records, and audit events as append-only.
- Use deterministic replay, fixed-point money and odds arithmetic, and idempotent domain operations.
- Buy commodity data where practical; own the control, risk, ledger, audit, and behavioral-data layers.

The current frontend is a prototype only. Do not represent it as a live, licensed betting product.
