/// <reference types="bun" />
import { describe, expect, it } from 'bun:test';
import { projectOverviewSpending } from './projectOverviewSpending';

describe('project overview spending', () => {
  it('excludes loan and monthly holding costs, preserving other cost types', () => {
    const costs = [
      { amount: 100, cost_type: 'construction' },
      { amount: 200, cost_type: 'loan' },
      { amount: 300, cost_type: 'monthly' },
      { amount: 40, cost_type: 'transaction' },
      { amount: 10, cost_type: null },
      { amount: 5 },
    ];
    expect(projectOverviewSpending(costs, [])).toBe(155);
    expect(projectOverviewSpending([], costs.map((e, i) => ({ ...e, id: String(i), category_id: 'cat' })))).toBe(155);
  });

  it('counts a charge represented by a project expense only once', () => {
    expect(projectOverviewSpending(
      [{ amount: 82.18, qb_expense_id: 'qb1' }],
      [{ amount: 82.18, id: 'qb1', category_id: 'cat' }, { amount: 20, id: 'qb2', category_id: 'cat' }],
    )).toBeCloseTo(102.18, 2);
  });

  it('preserves the existing omission of uncategorized QuickBooks rows', () => {
    expect(projectOverviewSpending([{ amount: 10 }], [{ amount: 100, id: 'qb1', category_id: null }])).toBe(10);
  });
});