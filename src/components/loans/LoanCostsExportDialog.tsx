import { useState } from 'react';
import { FileSpreadsheet, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import type { Loan, LoanPayment } from '@/types/loans';
import { buildLoanCostRows, buildLoanCostsWorkbook, downloadBlob } from '@/lib/loanCostsExport';

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  allLoans: Loan[];
  filteredLoans: Loan[];
  filtersActive: boolean;
}

export function LoanCostsExportDialog({ open, onOpenChange, allLoans, filteredLoans, filtersActive }: Props) {
  const { toast } = useToast();
  const year = new Date().getFullYear();
  const [from, setFrom] = useState(`${year}-01-01`);
  const [to, setTo] = useState(`${year}-12-31`);
  const [useFilters, setUseFilters] = useState(true);
  const [includePrincipal, setIncludePrincipal] = useState(false);
  const [busy, setBusy] = useState(false);

  const loans = filtersActive && useFilters ? filteredLoans : allLoans;

  const handleExport = async () => {
    if (!from || !to || from > to) {
      toast({ title: 'Check the dates', description: 'The start date must be on or before the end date.', variant: 'destructive' });
      return;
    }
    setBusy(true);
    try {
      const ids = loans.map(l => l.id);
      const projectIds = [...new Set(loans.map(l => l.project_id).filter(Boolean) as string[])];
      const [pay, ext, drw, proj] = await Promise.all([
        supabase.from('loan_payments').select('*').in('loan_id', ids),
        supabase.from('loan_extensions').select('*').in('loan_id', ids),
        supabase.from('loan_draws').select('*').in('loan_id', ids),
        projectIds.length
          ? supabase.from('projects').select('id, name, address').in('id', projectIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      const err = pay.error || ext.error || drw.error || proj.error;
      if (err) throw err;
      const payments = (pay.data ?? []).map((p: any) => ({ ...p, payment_date: p.date })) as unknown as LoanPayment[];
      const rows = buildLoanCostRows(loans, payments, (ext.data ?? []) as any, (drw.data ?? []) as any, (proj.data ?? []) as any,
        { from, to, includePrincipal });
      if (rows.length === 0) {
        toast({ title: 'Nothing to export', description: 'No loan costs fall in that date range.' });
        return;
      }
      const blob = await buildLoanCostsWorkbook(rows, { from, to, includePrincipal });
      const label = from.slice(0, 4) === to.slice(0, 4) ? from.slice(0, 4) : `${from}_to_${to}`;
      downloadBlob(blob, `Loan-Costs-${label}.xlsx`);
      toast({ title: 'Export ready', description: `${rows.length} loan costs exported.` });
      onOpenChange(false);
    } catch (e: any) {
      toast({ title: 'Export failed', description: e?.message ?? 'Please try again.', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" /> Export loan costs for CPA
          </DialogTitle>
          <DialogDescription>
            Excel file with every interest charge, fee and closing cost, labeled by property, plus a totals-by-property sheet.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="lc-from">From</Label>
              <Input id="lc-from" type="date" value={from} onChange={e => setFrom(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lc-to">To</Label>
              <Input id="lc-to" type="date" value={to} onChange={e => setTo(e.target.value)} />
            </div>
          </div>
          {filtersActive && (
            <div className="flex items-center justify-between gap-3 border border-border rounded-sm p-3">
              <Label htmlFor="lc-filters" className="text-sm">Only loans matching current filters ({filteredLoans.length} of {allLoans.length})</Label>
              <Switch id="lc-filters" checked={useFilters} onCheckedChange={setUseFilters} />
            </div>
          )}
          <div className="flex items-center justify-between gap-3 border border-border rounded-sm p-3">
            <div>
              <Label htmlFor="lc-principal" className="text-sm">Include principal</Label>
              <p className="text-xs text-muted-foreground">Principal pays down the balance and isn't a loan cost.</p>
            </div>
            <Switch id="lc-principal" checked={includePrincipal} onCheckedChange={setIncludePrincipal} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button onClick={handleExport} disabled={busy || loans.length === 0}>
            {busy ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <FileSpreadsheet className="h-4 w-4 mr-1.5" />}
            Download Excel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
