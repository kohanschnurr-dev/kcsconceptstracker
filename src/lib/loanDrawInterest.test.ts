/// <reference types="bun" />
import { describe, expect, it } from 'bun:test';
import { buildInterestSchedule } from '../types/loans';

const loan = {
  original_amount: 100000, interest_rate: 12, interest_calc_method: 'actual_360',
  start_date: '2026-09-01', maturity_date: '2027-09-01', has_draws: true,
} as any;
const draw = {
  draw_number: 1, draw_amount: 50000, expected_date: '2026-09-16',
  date_funded: '2026-09-16', status: 'approved',
} as any;
const args = { loan, payments: [], extensions: [], asOf: new Date('2026-10-01T12:00:00') };

describe('draw funding and current loan interest', () => {
  it('does not charge interest on approved draws even with a funded date entered', () => {
    const result = buildInterestSchedule({ ...args, draws: [draw] });
    expect(result.currentUnpaidInterest).toBeCloseTo(1000, 2);
  });
  it('adds interest from the actual funded date once a draw is funded', () => {
    const result = buildInterestSchedule({ ...args, draws: [{ ...draw, status: 'funded' }] });
    expect(result.currentUnpaidInterest).toBeCloseTo(1250, 2);
  });
});