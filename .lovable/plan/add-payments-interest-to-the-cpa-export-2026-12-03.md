# Add Payments & Interest to the CPA Export

Interest from split payments is already in the file, but only as separate "Interest" rows mixed with fees, and principal is hidden by default. Make payments and interest the centerpiece.

## Changes to the Excel file
1. New first sheet "Payments" — one row per payment made:
   Date, Property, Lender, Loan, Total Paid, Interest, Principal, Late Fee, Notes, plus a totals row.
   Includes scheduled monthly payments on DSCR/conventional loans (marked "Scheduled payment").
   Payments with no split show the full amount under Total Paid with Interest/Principal blank and a "Not split" note.
2. "By Property" sheet gets leading columns: Total Paid, Interest Paid, Principal Paid — then the fee columns (origination, closing, extension, draw, late) and "Total Loan Costs" (interest + fees). Formulas reference the Payments and Loan Costs sheets.
3. "Loan Costs" sheet stays as the itemized fee/interest list.

## Dialog
- Remove the "Include principal" switch (principal now always shown on the Payments sheet, kept out of cost totals).
- Description updated to mention payments and interest.

## Technical details
- `src/lib/loanCostsExport.ts`: add `buildPaymentRows()` (pure, same date-range/property logic) and the Payments sheet; summary formulas use SUMIFS on both sheets.
- Extend `loanCostsExport.test.ts`: payment row carries total/interest/principal; unsplit payment flagged.
