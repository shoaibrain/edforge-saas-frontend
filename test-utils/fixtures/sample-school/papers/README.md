# The sample school's invoice and receipt files

The captures answer the two PDF addresses with these, so a page that shows page 1 of the real file has one to show. They are test data for the invented sample school, and the square code in each holds a made-up address that opens nothing.

- Made on 2 January 2027 with the server's own PDF code from `shoaibrain/edforge` main at `1d75115b`: `@aibrains/pdf-renderer` 0.15.0 built from `packages/pdf-renderer` (the npm release of that number is older), and finance's `invoice-pdf.renderer.ts` and `receipt-pdf.renderer.ts`, with the default paper settings (`GENERIC`, `en-US`).
- Records: `INV-2026-0412` (`DRAWN_INVOICE`, `paidInvoice()`, `voidedInvoice()` in `../money.ts`) and receipts `R-1131` and `R-1180` (`../receipts.ts`; R-1131 also as `refundedPayment()` and `voidedPayment()`).
- Student numbers are passed without the `ID ` the records hold in front: the paper writes "Student ID" itself.
- Letterhead: Alder Ridge School, 240 Linden Street, Ridgeton, (970) 555-0145.

To make them again after the records or the app's papers change: in a scratch folder outside this repository, check out those backend sources, install `@react-pdf/renderer` 3.4.5 and React 18, and call `renderInvoiceToPdfBuffer` and `renderReceiptToPdfBuffer` with the records above. Do not add the renderer to this repository.
