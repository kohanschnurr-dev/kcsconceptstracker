# Remove loan and holding costs from Total Spent

## Scope
Update the project overview shown in your screenshot. Its **Total Spent**, **Remaining**, and **Budget Progress** will exclude expenses classified as **Loan** or **Monthly** (holding costs).

Keep those expenses saved and visible in their existing places. Do not change loan calculators, DSCR calculations, accrued interest, payments, cash flow, or profit calculations.

## Confirmed behavior
The project overview currently totals category spending without excluding loan or monthly costs. The page already reads the cost classifications and separately calculates monthly holding expenses for Financials.

The dedicated Budget page has a separate **Total All-In Costs** summary. Leave that explicitly all-in summary and its Additional Costs cards unchanged in this first change.

## Changes
1. Calculate overview spending from the existing expense sources, excluding only Loan and Monthly classifications. Preserve other classifications and the current treatment of expenses without a cost type.
2. Keep the existing protection against counting a QuickBooks charge again when it is already represented by a project expense.
3. Use that same adjusted amount for Total Spent, Remaining, and Budget Progress so the three agree.
4. Add a short explanation beneath Total Spent: **Excludes loan and monthly holding costs**. Preserve the current layout and styling.

## Technical details
- Change the overview spending calculation in `src/pages/ProjectDetail.tsx`; do not repurpose the construction-only value used by the profit calculator or rewrite category spending used elsewhere.
- Keep the exclusion rule in a small testable calculation following the project's existing conventions.
- No database changes or edits to saved expenses.

## Verification
- Test a mix of construction, loan, monthly, transaction, and unclassified expenses: only loan and monthly amounts are excluded.
- Test an expense represented in both project and QuickBooks sources: count it once.
- Check the updated build entry and exercise the overview in the preview, checking that Remaining equals Budget minus adjusted Spent and that progress uses the adjusted figure.
- Do not claim a new dollar total for Wales Rental until its records or the running page verify it.
