# Loan Costs Excel Export for CPA

Add an "Export for CPA" button on the Loans page that downloads an Excel workbook of loan costs, with every row labeled by property.

## What the file contains
Sheet 1 "Loan Costs" — one row per cost:
- Date, Property (project name + address, or "Unassigned / Business"), Lender, Loan nickname, Cost type (Interest, Principal, Late fee, Origination points, Origination fee, Closing costs, Extension fee, Draw fee), Amount, Notes.
- Sources: recorded loan payments (split into principal / interest / late fee when known), plus one-time costs from each loan (points, fees, closing costs), extension fees and draw fees.

Sheet 2 "By Property" — totals per property per cost type, built with SUM formulas so the CPA can audit them, plus a grand total. Interest is shown separately from principal, since principal is not a deductible cost.

## Controls
A small dialog before download:
- Date range (defaults to the current tax year, Jan 1 – Dec 31).
- Respects the page's current filters (project type, loan purpose, status) with a checkbox to ignore them.
- Option to include or exclude principal.

File name: `Loan-Costs-2026.xlsx`.

## Technical details
- New `src/lib/loanCostsExport.ts` using the already-installed ExcelJS; built in the browser and downloaded as a blob.
- Reads loans, loan_payments, loan_extensions, loan_draws and projects (for property name/address) with existing RLS.
- Currency format, frozen header row, autofilter, Arial font.
- Small test for row-building logic (cost types, property labeling, date range).
