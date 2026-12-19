import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { buildInterestSchedule, interestAccruedToDate, type Loan, type LoanDraw, type LoanPayment } from '@/types/loans';

/**
 * Total interest accrued to date (paid + unpaid) across every loan linked to a
 * project, using the same ledger as the loan Interest Schedule.
 */
export function useProjectLoanInterest(projectId: string) {
  return useQuery({
    queryKey: ['project-loan-interest', projectId],
    enabled: !!projectId,
    queryFn: async () => {
      const { data: loans, error } = await supabase.from('loans').select('*').eq('project_id', projectId);
      if (error) throw error;
      if (!loans?.length) return { total: 0, loanCount: 0 };
      const ids = loans.map(l => l.id);
      const [payRes, drawRes, extRes] = await Promise.all([
        supabase.from('loan_payments').select('*').in('loan_id', ids),
        supabase.from('loan_draws').select('*').in('loan_id', ids),
        supabase.from('loan_extensions').select('*').in('loan_id', ids),
      ]);
      let total = 0;
      for (const loan of loans as any[]) {
        if (!loan.start_date) continue;
        const payments = ((payRes.data || []) as any[])
          .filter(p => p.loan_id === loan.id)
          .map(p => ({ ...p, payment_date: p.payment_date ?? p.date })) as LoanPayment[];
        const draws = ((drawRes.data || []) as any[]).filter(d => d.loan_id === loan.id) as LoanDraw[];
        const exts = ((extRes.data || []) as any[]).filter(e => e.loan_id === loan.id);
        total += interestAccruedToDate(buildInterestSchedule({ loan: loan as Loan, payments, draws, extensions: exts }));
      }
      return { total, loanCount: loans.length };
    },
  });
}
