# TallyPrime comparison

Comparison uses the TallyPrime 7.2.1 comparison company and an isolated ERP navigation fixture. The fixture uses synthetic data and never posts vouchers. It does not establish production accounting parity.

| Order | Area | Observed and implemented | Still to verify |
| --- | --- | --- | --- |
| 1 | Day Book | Voucher type selection, keyboard navigation, voucher drill and return. Simple supported vouchers open the existing correction workflow. | Inventory-linked voucher alteration and all voucher type variants. Posted corrections use reversal and replacement. |
| 2 | Group Summary | Group selection, closing debit/credit, hierarchy drill, optional opening balances. | Monthly and ledger-wise totals against identical posted datasets. |
| 3 | Profit & Loss | Opening/closing stock drill, stock group quantities, rates and values, monthly stock view and selected-month drill. | Reconcile complete trading and operating statements against identical Tally data. Inventory is perpetual in the ERP. |
| 4 | Stock item vouchers | Existing inwards, outwards and closing balance drill. | Compare valuation methods, godowns, returns and all shortcut options. |
| 5 | Group and ledger creation | Compared the live ERP and TallyPrime forms. Added keyboard selection and nested group creation, a ledger opening-balance summary, conditional bill-by-bill fields, country-specific registration labels, and Accept/Quit prompts. Tested group creation and a zero-opening-balance customer ledger in a disposable local database. | State and country selectors, advanced statutory and banking fields, and every configuration-dependent field still need comparison. Tally and ERP data sets differ. |
| 6 | Voucher entry | Existing ERP screens remain in place. | Compare each voucher field, Enter/Esc movement, optional settings, validation and tax handling. |
| 7 | Other reports and company settings | Not fully compared in this pass. | Review each report, statutory configuration, banking, inventory and advanced options individually. |

Run the frontend type check and production build, and the backend stock summary tests with `--settings=navapackbackend.test_settings`. Test with an isolated company before any live posting. Compare matching dates, currency, opening balances, voucher lines and tax settings before judging totals.
