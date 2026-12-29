interface SpendingExpense {
  amount: number | string;
  cost_type?: string | null;
  qb_expense_id?: string | null;
}

interface SpendingQuickBooksExpense extends SpendingExpense {
  id: string;
  category_id?: string | null;
}

/** Overview budget spending excludes financing and monthly carrying costs. */
export function projectOverviewSpending(
  expenses: SpendingExpense[],
  quickBooksExpenses: SpendingQuickBooksExpense[],
): number {
  const importedIds = new Set(expenses.map(e => e.qb_expense_id).filter(Boolean));
  const included = (e: SpendingExpense) => e.cost_type !== 'loan' && e.cost_type !== 'monthly';
  return expenses.filter(included).reduce((sum, e) => sum + Number(e.amount), 0)
    + quickBooksExpenses
      .filter(e => e.category_id && !importedIds.has(e.id) && included(e))
      .reduce((sum, e) => sum + Number(e.amount), 0);
}