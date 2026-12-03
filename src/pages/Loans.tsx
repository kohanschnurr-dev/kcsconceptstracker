import { useState, useMemo, useCallback } from 'react';
import { Landmark, Plus, GitCompareArrows, FileSpreadsheet } from 'lucide-react';
import { LoanCostsExportDialog } from '@/components/loans/LoanCostsExportDialog';
import { useQuery } from '@tanstack/react-query';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { LoanStatsRow } from '@/components/loans/LoanStatsRow';
import { LoanTable } from '@/components/loans/LoanTable';
import { LoanCharts } from '@/components/loans/LoanCharts';
import { LoanComparePanel } from '@/components/loans/LoanComparePanel';
import { RecentLoanActivity } from '@/components/loans/RecentLoanActivity';

import { AddLoanModal } from '@/components/loans/AddLoanModal';
import { useLoans } from '@/hooks/useLoans';
import type { Loan, LoanDraw, LoanStatus } from '@/types/loans';
import { getLoanPurposeColor } from '@/types/loans';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type ProjectType = 'fix_flip' | 'rental' | 'new_construction';

const PROJECT_TYPE_PILLS: { value: ProjectType | 'all'; label: string }[] = [
  { value: 'all', label: 'All Projects' },
  { value: 'fix_flip', label: 'Fix & Flips' },
  { value: 'rental', label: 'Rentals' },
  { value: 'new_construction', label: 'New Construction' },
];

const STATUS_PILLS: { value: LoanStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All Status' },
  { value: 'active', label: 'Active' },
  { value: 'pending', label: 'Pending' },
  { value: 'paid_off', label: 'Paid Off' },
  { value: 'default', label: 'Default' },
];

export default function Loans() {
  const { loans, isLoading, createLoan } = useLoans();
  const { toast } = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [projectTypeFilter, setProjectTypeFilter] = useState<ProjectType | 'all'>('all');
  const [purposeFilter, setPurposeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<LoanStatus | 'all'>('active');
  const [includeInterest, setIncludeInterest] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const toggleCompare = useCallback((id: string) => {
    setCompareIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : prev.length < 3 ? [...prev, id] : prev);
  }, []);

  const compareLoans = useMemo(() => compareIds.map(id => loans.find(l => l.id === id)).filter(Boolean) as typeof loans, [compareIds, loans]);

  const projectNames = useMemo(
    () => [...new Set(loans.map(l => l.project_name).filter(Boolean) as string[])].sort(),
    [loans],
  );

  // Look up project_type for each project name referenced by loans, so we can
  // filter the entire page (stats, charts, table) by Fix & Flip / Rental / New Construction.
  const { data: projectTypesRows = [] } = useQuery<{ name: string; project_type: string | null }[]>({
    queryKey: ['project_types_for_loans_page', projectNames],
    enabled: projectNames.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('projects')
        .select('name, project_type')
        .is('deleted_at', null)
        .in('name', projectNames);
      if (error) throw error;
      return (data ?? []) as any;
    },
  });
  const projectTypeByName = useMemo(() => {
    const m = new Map<string, ProjectType>();
    for (const r of projectTypesRows) {
      if (r.name && r.project_type) m.set(r.name, r.project_type as ProjectType);
    }
    return m;
  }, [projectTypesRows]);

  const visibleLoans = useMemo(() => {
    return loans.filter(l => {
      if (projectTypeFilter !== 'all') {
        const pn = l.project_name;
        if (!pn || projectTypeByName.get(pn) !== projectTypeFilter) return false;
      }
      if (purposeFilter !== 'all') {
        if ((l.nickname ?? '') !== purposeFilter) return false;
      }
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      return true;
    });
  }, [loans, projectTypeFilter, purposeFilter, statusFilter, projectTypeByName]);

  // Payment history ignores the status filter so payoffs on closed loans still appear.
  const activityLoans = useMemo(() => {
    return loans.filter(l => {
      if (projectTypeFilter !== 'all') {
        const pn = l.project_name;
        if (!pn || projectTypeByName.get(pn) !== projectTypeFilter) return false;
      }
      if (purposeFilter !== 'all') {
        if ((l.nickname ?? '') !== purposeFilter) return false;
      }
      return true;
    });
  }, [loans, projectTypeFilter, purposeFilter, projectTypeByName]);

  const availablePurposes = useMemo(() => {
    const set = new Set<string>();
    for (const l of loans) {
      if (l.nickname) set.add(l.nickname);
    }
    return [...set].sort();
  }, [loans]);

  const handleAddLoan = async (
    payload: Omit<Loan, 'id' | 'created_at' | 'updated_at' | 'project_name'>,
    draws: Omit<LoanDraw, 'id' | 'created_at' | 'loan_id'>[],
  ) => {
    const loanData = await createLoan.mutateAsync(payload);
    if (draws.length > 0 && loanData?.id) {
      const drawRows = draws.map(d => ({ ...d, loan_id: loanData.id }));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from('loan_draws' as any) as any).insert(drawRows);
      if (error) toast({ title: 'Draws saved with errors', description: error.message, variant: 'destructive' });
    }
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Landmark className="h-6 w-6 text-primary" />
              Loans
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">Track debt across your entire portfolio</p>
          </div>
          <div className="flex items-center gap-2">
            {loans.length >= 2 && (
              <Button
                variant={compareMode ? 'default' : 'outline'}
                onClick={() => { setCompareMode(m => !m); setCompareIds([]); }}
              >
                <GitCompareArrows className="h-4 w-4 mr-1.5" />
                {compareMode ? 'Exit Compare' : 'Compare'}
              </Button>
            )}
            {loans.length > 0 && (
              <Button variant="outline" onClick={() => setExportOpen(true)}>
                <FileSpreadsheet className="h-4 w-4 mr-1.5" /> Export for CPA
              </Button>
            )}
            <Button onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4 mr-1.5" /> Add Loan
            </Button>
          </div>
          <LoanCostsExportDialog
            open={exportOpen}
            onOpenChange={setExportOpen}
            allLoans={loans}
            filteredLoans={visibleLoans}
            filtersActive={projectTypeFilter !== 'all' || purposeFilter !== 'all' || statusFilter !== 'all'}
          />
        </div>

        {/* Page-wide project-type filter — drives stats, table, and charts */}
        {loans.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {PROJECT_TYPE_PILLS.map(pill => {
              const active = projectTypeFilter === pill.value;
              return (
                <button
                  key={pill.value}
                  type="button"
                  onClick={() => setProjectTypeFilter(pill.value)}
                  className={cn(
                    'px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors',
                    active
                      ? 'bg-primary/15 text-primary border-primary/40'
                      : 'bg-card text-muted-foreground border-border hover:text-foreground',
                  )}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Loan-purpose filter — composes with project-type filter */}
        {loans.length > 0 && availablePurposes.length > 0 && (
          <div className="flex flex-wrap gap-1.5 items-center">
            <span className="text-xs text-muted-foreground mr-1">Purpose:</span>
            <button
              type="button"
              onClick={() => setPurposeFilter('all')}
              className={cn(
                'px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors',
                purposeFilter === 'all'
                  ? 'bg-primary/15 text-primary border-primary/40'
                  : 'bg-card text-muted-foreground border-border hover:text-foreground',
              )}
            >
              All Purposes
            </button>
            {availablePurposes.map(purpose => {
              const active = purposeFilter === purpose;
              const color = getLoanPurposeColor(purpose).hsl;
              return (
                <button
                  key={purpose}
                  type="button"
                  onClick={() => setPurposeFilter(purpose)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors',
                    active
                      ? 'bg-primary/15 text-primary border-primary/40'
                      : 'bg-card text-muted-foreground border-border hover:text-foreground',
                  )}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                  {purpose}
                </button>
              );
            })}
          </div>
        )}

        {/* Status filter — drives stats, table totals, and charts */}
        {loans.length > 0 && (
          <div className="flex flex-wrap gap-1.5 items-center">
            <span className="text-xs text-muted-foreground mr-1">Status:</span>
            {STATUS_PILLS.map(pill => {
              const active = statusFilter === pill.value;
              return (
                <button
                  key={pill.value}
                  type="button"
                  onClick={() => setStatusFilter(pill.value)}
                  className={cn(
                    'px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors',
                    active
                      ? 'bg-primary/15 text-primary border-primary/40'
                      : 'bg-card text-muted-foreground border-border hover:text-foreground',
                  )}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Interest toggle — unifies stats, table totals, and charts */}
        {loans.length > 0 && (
          <div className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 w-fit">
            <div className="flex items-center gap-2">
              <Switch
                id="include-interest"
                checked={includeInterest}
                onCheckedChange={setIncludeInterest}
              />
              <label htmlFor="include-interest" className="text-xs font-medium cursor-pointer select-none">
                Include accrued interest
              </label>
            </div>
            <span className="text-[11px] text-muted-foreground">
              {includeInterest ? 'Showing principal + interest' : 'Showing principal only'}
            </span>
          </div>
        )}

        {/* Stats */}
        <LoanStatsRow loans={visibleLoans} includeInterest={includeInterest} />

        {/* Empty state */}
        {!isLoading && loans.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-20 text-center">
            <div className="rounded-full bg-primary/10 p-5 mb-4">
              <Landmark className="h-8 w-8 text-primary" />
            </div>
            <h3 className="text-lg font-semibold">No loans yet</h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-xs">
              Add your first loan to start tracking debt, draw schedules, and amortization across your portfolio.
            </p>
            <Button className="mt-5" onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4 mr-1.5" /> Add Your First Loan
            </Button>
          </div>
        ) : (
          <>
            {/* Compare panel */}
            {compareMode && compareLoans.length >= 2 && (
              <LoanComparePanel
                loans={compareLoans}
                onClose={() => { setCompareMode(false); setCompareIds([]); }}
              />
            )}

            {compareMode && compareLoans.length < 2 && (
              <div className="rounded-lg border border-dashed border-primary/40 bg-primary/5 p-4 text-center text-sm text-muted-foreground">
                Select 2–3 loans from the table below to compare
              </div>
            )}

            {/* Loans table */}
            <LoanTable
              loans={visibleLoans}
              projectNames={projectNames}
              compareMode={compareMode}
              selectedIds={compareIds}
              onToggleSelect={toggleCompare}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              includeInterest={includeInterest}
            />

            {/* Charts */}
            <LoanCharts loans={visibleLoans} includeInterest={includeInterest} />

            {/* Recent payments & payoffs */}
            <RecentLoanActivity loans={activityLoans} />

          </>
        )}
      </div>

      <AddLoanModal
        open={addOpen}
        onOpenChange={setAddOpen}
        onSubmit={handleAddLoan}
      />
    </MainLayout>
  );
}
