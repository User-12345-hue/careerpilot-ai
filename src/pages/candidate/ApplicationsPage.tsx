import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, History } from 'lucide-react';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { EmptyState, ErrorBanner, LoadingSkeleton, StatusText } from '../../components/UI';
import { apiFetch } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';

const STAGES = ['all', 'saved', 'applied', 'assessment', 'interview', 'offered', 'rejected', 'withdrawn'];

export function ApplicationsPage() {
  const { notify } = useToast();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('all');
  const [q, setQ] = useState('');
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null);

  const params = new URLSearchParams();
  if (statusFilter !== 'all') params.set('status', statusFilter);
  if (q) params.set('q', q);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['candidate-applications', params.toString()],
    queryFn: () => apiFetch<{ applications: any[] }>(`/applications?${params.toString()}`),
  });

  const { data: historyData } = useQuery({
    queryKey: ['application-history', selectedHistoryId],
    queryFn: () => apiFetch<{ history: any[] }>(`/applications/${selectedHistoryId}/history`),
    enabled: Boolean(selectedHistoryId),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, status, notes }: { id: string; status?: string; notes?: string }) =>
      apiFetch(`/applications/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, notes }),
      }),
    onSuccess: () => {
      notify('Application updated.', 'success');
      qc.invalidateQueries({ queryKey: ['candidate-applications'] });
      qc.invalidateQueries({ queryKey: ['application-history'] });
      qc.invalidateQueries({ queryKey: ['candidate-dashboard'] });
    },
    onError: (err: any) => notify(err.message || 'Update failed', 'error'),
  });

  const handleExport = async () => {
    const csv = await apiFetch<string>('/analytics/export');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'candidate_applications_export.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <WorkspaceLayout
      title="Application Tracker"
      breadcrumb="Candidate / Applications"
      action={
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg">
            {STAGES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize ${
                  statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter by role or company..."
            className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white w-full md:w-64"
          />
        </div>

        {isLoading && <LoadingSkeleton rows={4} />}
        {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}

        {data && data.applications.length === 0 && (
          <EmptyState
            title="No applications in this view"
            description="Discover jobs and submit applications to track progress, interview stages, and status timelines."
            action={
              <Link
                to="/candidate/jobs"
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg"
              >
                Discover Jobs
              </Link>
            }
          />
        )}

        {data && data.applications.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className={`${selectedHistoryId ? 'lg:col-span-8' : 'lg:col-span-12'} bg-white border border-slate-200 rounded-xl overflow-x-auto`}>
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-3 px-4 font-medium">Role & Company</th>
                    <th className="py-3 px-4 font-medium">Applied</th>
                    <th className="py-3 px-4 font-medium text-right">Match</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.applications.map((app) => (
                    <tr key={app.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <Link
                          to={`/candidate/jobs/${app.job_id}`}
                          className="font-semibold text-slate-900 hover:text-blue-700"
                        >
                          {app.job_title}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {app.company_name} · {app.work_mode}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 tabular-nums">
                        {app.applied_at?.slice(0, 10)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums text-blue-700">
                        {app.match_score !== null && app.match_score !== undefined ? `${app.match_score}%` : '--'}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusText status={app.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedHistoryId(app.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 rounded-md hover:bg-slate-100"
                        >
                          <History className="w-3 h-3" />
                          <span>History</span>
                        </button>
                        {app.status !== 'withdrawn' && (
                          <button
                            type="button"
                            onClick={() => updateMutation.mutate({ id: app.id, status: 'withdrawn' })}
                            className="px-2.5 py-1 text-xs text-red-700 border border-red-200 rounded-md hover:bg-red-50"
                          >
                            Withdraw
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedHistoryId && (
              <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 self-start">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900">Status History</h3>
                  <button
                    type="button"
                    onClick={() => setSelectedHistoryId(null)}
                    className="text-xs text-slate-500 hover:text-slate-900"
                  >
                    Close
                  </button>
                </div>
                <div className="space-y-3">
                  {(historyData?.history || []).map((h) => (
                    <div key={h.id} className="pb-3 border-b border-slate-100 last:border-0 text-xs">
                      <p className="font-semibold text-slate-900 capitalize">
                        {h.from_status ? `${h.from_status} -> ${h.to_status}` : h.to_status}
                      </p>
                      <p className="text-slate-600 mt-0.5">{h.note}</p>
                      <p className="text-slate-400 font-mono mt-1 tabular-nums">
                        {h.changed_by} · {h.created_at?.slice(0, 16)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </WorkspaceLayout>
  );
}
