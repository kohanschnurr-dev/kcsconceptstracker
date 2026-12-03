/// <reference types="bun" />
import { describe, it, expect } from 'bun:test';
import { buildLoanCostRows, UNASSIGNED_PROPERTY } from './loanCostsExport';

const loan = (o: any) => ({
  id: 'L1', project_id: 'P1', lender_name: 'Kiavi', nickname: 'Rehab loan', loan_type: 'hard_money',
  original_amount: 100000, origination_fee_points: 2, origination_fee_dollars: null, other_closing_costs: 1500,
  start_date: '2026-02-01', ...o,
}) as any;
const projects = [{ id: 'P1', name: '2102 Columbia Dr', address: '2102 Columbia Dr, Dallas TX' }];
const opts = { from: '2026-01-01', to: '2026-12-31', includePrincipal: false };

describe('loan cost rows', () => {
  it('labels each row with the property and splits interest from principal', () => {
    const rows = buildLoanCostRows([loan({})],
      [{ id: 'x', loan_id: 'L1', payment_date: '2026-03-01', amount: 1200, principal_portion: 200, interest_portion: 1000, late_fee: 0, notes: null, created_at: '' } as any],
      [], [], projects, opts);
    expect(rows.find(r => r.costType === 'Interest')?.amount).toBe(1000);
    expect(rows.some(r => r.costType === 'Principal')).toBe(false);
    expect(rows.find(r => r.costType === 'Origination fee')?.amount).toBe(2000);
    expect(rows.every(r => r.property === '2102 Columbia Dr — 2102 Columbia Dr, Dallas TX')).toBe(true);
  });
  it('excludes costs outside the date range', () => {
    const rows = buildLoanCostRows([loan({ start_date: '2025-06-01' })], [], [], [], projects, opts);
    expect(rows.length).toBe(0);
  });
  it('marks loans without a project as unassigned', () => {
    const rows = buildLoanCostRows([loan({ project_id: null })], [], [], [], projects, opts);
    expect(rows[0].property).toBe(UNASSIGNED_PROPERTY);
  });
});
