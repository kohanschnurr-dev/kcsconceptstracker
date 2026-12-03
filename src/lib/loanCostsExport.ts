import ExcelJS from 'exceljs';
import type { Loan, LoanPayment } from '@/types/loans';
import { getEffectivePayments } from '@/lib/loanPayments';

export type LoanCostType =
  | 'Interest'
  | 'Late fee'
  | 'Origination fee'
  | 'Closing costs'
  | 'Extension fee'
  | 'Draw fee';

export const COST_TYPE_ORDER: LoanCostType[] = [
  'Interest', 'Late fee', 'Origination fee', 'Closing costs', 'Extension fee', 'Draw fee',
];

export interface PaymentRow {
  date: string;
  property: string;
  lender: string;
  loan: string;
  total: number;
  interest: number | null;
  principal: number | null;
  lateFee: number;
  notes: string;
}

export interface LoanCostRow {
  date: string;
  property: string;
  lender: string;
  loan: string;
  costType: LoanCostType;
  amount: number;
  notes: string;
}

export interface ExportExtension { loan_id: string; extended_from: string; extension_fee: number | null; fee_percentage: number | null; notes: string | null }
export interface ExportDraw { loan_id: string; draw_amount: number; status: string; date_funded: string | null; expected_date: string | null; fee_amount: number | null; fee_percentage: number | null; milestone_name: string | null }
export interface ExportProject { id: string; name: string; address: string | null }

export interface BuildOptions {
  from: string; // YYYY-MM-DD inclusive
  to: string;
}

export const UNASSIGNED_PROPERTY = 'Unassigned / Business';

export function propertyLabel(loan: Pick<Loan, 'project_id'>, projects: Map<string, ExportProject>): string {
  const p = loan.project_id ? projects.get(loan.project_id) : undefined;
  if (!p) return UNASSIGNED_PROPERTY;
  const addr = (p.address ?? '').trim();
  return addr && addr !== p.name ? `${p.name} — ${addr}` : p.name;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function buildLoanCostRows(
  loans: Loan[],
  payments: LoanPayment[],
  extensions: ExportExtension[],
  draws: ExportDraw[],
  projects: ExportProject[],
  opts: BuildOptions,
): LoanCostRow[] {
  const projMap = new Map(projects.map(p => [p.id, p]));
  const inRange = (d: string | null | undefined) => !!d && d >= opts.from && d <= opts.to;
  const rows: LoanCostRow[] = [];

  for (const loan of loans) {
    const base = {
      property: propertyLabel(loan, projMap),
      lender: loan.lender_name ?? '',
      loan: loan.nickname || loan.loan_type || '',
    };
    const push = (date: string, costType: LoanCostType, amount: number, notes = '') => {
      const a = r2(Number(amount) || 0);
      if (a <= 0 || !inRange(date)) return;
      rows.push({ ...base, date, costType, amount: a, notes });
    };

    // One-time costs at origination
    const orig = loan.origination_fee_dollars != null && Number(loan.origination_fee_dollars) > 0
      ? Number(loan.origination_fee_dollars)
      : (Number(loan.origination_fee_points) || 0) * (Number(loan.original_amount) || 0) / 100;
    push(loan.start_date, 'Origination fee', orig,
      loan.origination_fee_points ? `${loan.origination_fee_points} pts` : '');
    push(loan.start_date, 'Closing costs', Number(loan.other_closing_costs) || 0);

    // Payments (auto-scheduled months included for amortizing loans)
    const mine = payments.filter(p => p.loan_id === loan.id);
    for (const p of getEffectivePayments(loan, mine)) {
      const note = [p.notes, (p as { is_virtual?: boolean }).is_virtual ? 'Scheduled payment' : '']
        .filter(Boolean).join(' · ');
      const principal = Number(p.principal_portion) || 0;
      const interest = Number(p.interest_portion) || 0;
      const late = Number(p.late_fee) || 0;
      if (principal || interest) push(p.payment_date, 'Interest', interest, note);
      push(p.payment_date, 'Late fee', late, note);
    }

    for (const e of extensions.filter(x => x.loan_id === loan.id)) {
      const fee = e.extension_fee != null && Number(e.extension_fee) > 0
        ? Number(e.extension_fee)
        : (Number(e.fee_percentage) || 0) * (Number(loan.original_amount) || 0) / 100;
      push(e.extended_from, 'Extension fee', fee, e.notes ?? '');
    }

    for (const d of draws.filter(x => x.loan_id === loan.id && x.status === 'funded')) {
      const fee = d.fee_amount != null && Number(d.fee_amount) > 0
        ? Number(d.fee_amount)
        : (Number(d.fee_percentage) || 0) * (Number(d.draw_amount) || 0) / 100;
      push(d.date_funded || d.expected_date || '', 'Draw fee', fee, d.milestone_name ?? '');
    }
  }

  rows.sort((a, b) => a.property.localeCompare(b.property) || a.date.localeCompare(b.date));
  return rows;
}

export function buildPaymentRows(
  loans: Loan[],
  payments: LoanPayment[],
  projects: ExportProject[],
  opts: BuildOptions,
): PaymentRow[] {
  const projMap = new Map(projects.map(p => [p.id, p]));
  const rows: PaymentRow[] = [];
  for (const loan of loans) {
    const mine = payments.filter(p => p.loan_id === loan.id);
    for (const p of getEffectivePayments(loan, mine)) {
      const d = p.payment_date;
      if (!d || d < opts.from || d > opts.to) continue;
      const total = r2(Number(p.amount) || 0);
      if (total <= 0) continue;
      const principal = Number(p.principal_portion) || 0;
      const interest = Number(p.interest_portion) || 0;
      const split = !!(principal || interest);
      const notes = [
        p.notes,
        (p as { is_virtual?: boolean }).is_virtual ? 'Scheduled payment' : '',
        split ? '' : 'Not split',
      ].filter(Boolean).join(' · ');
      rows.push({
        date: d,
        property: propertyLabel(loan, projMap),
        lender: loan.lender_name ?? '',
        loan: loan.nickname || loan.loan_type || '',
        total,
        interest: split ? r2(interest) : null,
        principal: split ? r2(principal) : null,
        lateFee: r2(Number(p.late_fee) || 0),
        notes,
      });
    }
  }
  rows.sort((a, b) => a.property.localeCompare(b.property) || a.date.localeCompare(b.date));
  return rows;
}

const CURRENCY = '$#,##0.00;($#,##0.00);"-"';
const FONT = { name: 'Arial', size: 10 };

const toDate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const colL = (i: number) => String.fromCharCode(65 + i);
const fontAll = (ws: ExcelJS.Worksheet) => ws.eachRow(row => row.eachCell(c => { c.font = { ...FONT, bold: !!c.font?.bold, italic: !!c.font?.italic }; }));

export async function buildLoanCostsWorkbook(payRows: PaymentRow[], rows: LoanCostRow[], opts: BuildOptions): Promise<Blob> {
  const wb = new ExcelJS.Workbook();

  // Payments
  const pw = wb.addWorksheet('Payments', { views: [{ state: 'frozen', ySplit: 1 }] });
  pw.columns = [
    { header: 'Date', key: 'date', width: 12 },
    { header: 'Property', key: 'property', width: 44 },
    { header: 'Lender', key: 'lender', width: 24 },
    { header: 'Loan', key: 'loan', width: 24 },
    { header: 'Total Paid', key: 'total', width: 14 },
    { header: 'Interest', key: 'interest', width: 14 },
    { header: 'Principal', key: 'principal', width: 14 },
    { header: 'Late Fee', key: 'lateFee', width: 12 },
    { header: 'Notes', key: 'notes', width: 36 },
  ];
  for (const r of payRows) pw.addRow({ ...r, date: toDate(r.date) });
  const pLast = Math.max(payRows.length + 1, 2);
  pw.getColumn('date').numFmt = 'mm/dd/yyyy';
  ['total', 'interest', 'principal', 'lateFee'].forEach(k => { pw.getColumn(k).numFmt = CURRENCY; });
  pw.getRow(1).font = { bold: true };
  pw.autoFilter = { from: 'A1', to: `I${pLast}` };
  const ptr = pw.addRow({ loan: 'Total', ...Object.fromEntries(['E', 'F', 'G', 'H'].map((c, i) =>
    [['total', 'interest', 'principal', 'lateFee'][i], { formula: `SUBTOTAL(9,${c}2:${c}${pLast})` }])) });
  ptr.font = { bold: true };
  fontAll(pw);

  // Loan costs (interest + fees)
  const ws = wb.addWorksheet('Loan Costs', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [
    { header: 'Date', key: 'date', width: 12 },
    { header: 'Property', key: 'property', width: 44 },
    { header: 'Lender', key: 'lender', width: 24 },
    { header: 'Loan', key: 'loan', width: 24 },
    { header: 'Cost Type', key: 'costType', width: 20 },
    { header: 'Amount', key: 'amount', width: 14 },
    { header: 'Notes', key: 'notes', width: 40 },
  ];
  for (const r of rows) ws.addRow({ ...r, date: toDate(r.date) });
  const last = Math.max(rows.length + 1, 2);
  ws.getColumn('date').numFmt = 'mm/dd/yyyy';
  ws.getColumn('amount').numFmt = CURRENCY;
  ws.getRow(1).font = { bold: true };
  ws.autoFilter = { from: 'A1', to: `G${last}` };
  ws.addRow({ costType: 'Total', amount: { formula: `SUBTOTAL(9,F2:F${last})` } }).font = { bold: true };
  fontAll(ws);

  // By Property
  const sum = wb.addWorksheet('By Property', { views: [{ state: 'frozen', ySplit: 2 }] });
  const types = COST_TYPE_ORDER.filter(t => rows.some(r => r.costType === t));
  const props = [...new Set([...payRows.map(r => r.property), ...rows.map(r => r.property)])].sort();
  sum.getCell('A1').value = `Loan payments & costs ${opts.from} to ${opts.to}`;
  const headers = ['Property', 'Total Paid', 'Interest Paid', 'Principal Paid', ...types, 'Total Loan Costs'];
  sum.getRow(2).values = headers;
  const P = (col: string, r: number) => `SUMIFS(Payments!$${col}$2:$${col}$${pLast},Payments!$B$2:$B$${pLast},$A${r})`;
  props.forEach((p, pi) => {
    const r = pi + 3;
    sum.getCell(`A${r}`).value = p;
    sum.getCell(`B${r}`).value = { formula: P('E', r) };
    sum.getCell(`C${r}`).value = { formula: P('F', r) };
    sum.getCell(`D${r}`).value = { formula: P('G', r) };
    types.forEach((_, ti) => {
      const c = colL(ti + 4);
      sum.getCell(`${c}${r}`).value = {
        formula: `SUMIFS('Loan Costs'!$F$2:$F$${last},'Loan Costs'!$B$2:$B$${last},$A${r},'Loan Costs'!$E$2:$E$${last},${c}$2)`,
      };
    });
    const tc = colL(types.length + 4);
    sum.getCell(`${tc}${r}`).value = types.length ? { formula: `SUM(E${r}:${colL(types.length + 3)}${r})` } : 0;
  });
  const tr = props.length + 3;
  sum.getCell(`A${tr}`).value = 'Grand Total';
  for (let i = 1; i < headers.length; i++) {
    const c = colL(i);
    sum.getCell(`${c}${tr}`).value = { formula: `SUM(${c}3:${c}${Math.max(tr - 1, 3)})` };
  }
  sum.getColumn(1).width = 44;
  for (let i = 2; i <= headers.length; i++) { sum.getColumn(i).width = 16; sum.getColumn(i).numFmt = CURRENCY; }
  sum.getCell(`A${tr + 2}`).value = 'Total Loan Costs = interest + fees. Principal repays the balance and is not a cost. "Not split" payments on the Payments sheet have no interest breakdown recorded.';
  sum.getCell(`A${tr + 2}`).font = { italic: true };
  sum.getRow(2).font = { bold: true };
  sum.getRow(tr).font = { bold: true };
  sum.getCell('A1').font = { bold: true };
  fontAll(sum);
  sum.getCell('A1').font = { ...FONT, bold: true, size: 12 };

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
