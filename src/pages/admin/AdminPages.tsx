import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Download } from 'lucide-react';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { ErrorBanner, LoadingSkeleton, StatusText } from '../../components/UI';
import { apiFetch } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';

export function AdminDashboardPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => apiFetch<any>('/admin/dashboard'),
  });
  const { data: platformAnalytics } = useQuery({
    queryKey: ['admin-platform-analytics'],
    queryFn: () => apiFetch<any>('/analytics/platform'),
  });
  const { data: evalData } = useQuery({
    queryKey: ['admin-ai-evaluation'],
    queryFn: () => apiFetch<{ report: any }>('/admin/ai-evaluation'),
  });

  const handleExportPowerBI = async () => {
    const csv = await apiFetch<string>('/analytics/export');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'platform_powerbi_aggregated_export.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <WorkspaceLayout
      title="Platform Administration & Analytics"
      breadcrumb="Admin / Overview"
      action={
        <button
          type="button"
          onClick={handleExportPowerBI}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Power BI Dataset (CSV)</span>
        </button>
      }
    >
      {isLoading && <LoadingSkeleton rows={4} />}
      {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}

      {data && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Total Users</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1">{data.metrics.totalUsers}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Active Candidates</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1 text-blue-700">
                {data.metrics.activeCandidates}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Recruiters</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1">{data.metrics.recruiters}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Published Jobs</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1 text-teal-700">
                {data.metrics.publishedJobs}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Applications</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-1">{data.metrics.totalApplications}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="text-base font-semibold text-slate-900">In-Demand Skills Across Platform</h2>
              <div className="h-64 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={platformAnalytics?.inDemandSkills || []}>
                    <XAxis dataKey="skill" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">AI Service & Measured Benchmark</h2>
                <StatusText status={data.aiServiceStatus?.status === 'ok' ? 'active' : 'paused'} />
              </div>
              {evalData?.report ? (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <span className="text-slate-500 block">Resume Field Accuracy</span>
                    <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                      {Math.round(evalData.report.resume_extraction.field_accuracy * 100)}%
                    </span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <span className="text-slate-500 block">Skill Extraction F1</span>
                    <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                      {evalData.report.skill_extraction.f1_score}
                    </span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <span className="text-slate-500 block">Matching NDCG@4</span>
                    <span className="font-mono text-base font-bold text-blue-700 tabular-nums">
                      {evalData.report.job_matching.ndcg_at_4}
                    </span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg">
                    <span className="text-slate-500 block">Precision@2 / Recall@2</span>
                    <span className="font-mono text-base font-bold text-teal-700 tabular-nums">
                      {evalData.report.job_matching.precision_at_2} / {evalData.report.job_matching.recall_at_2}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">AI evaluation metrics unavailable.</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="text-base font-semibold text-slate-900 mb-3">Recent Registrations</h3>
              <div className="divide-y divide-slate-100 text-xs">
                {data.recentRegistrations.map((u: any) => (
                  <div key={u.id} className="py-2.5 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-slate-900">{u.full_name}</p>
                      <p className="text-slate-500">{u.email} · {u.role}</p>
                    </div>
                    <StatusText status={u.status} />
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="text-base font-semibold text-slate-900 mb-3">Recent Platform Activity</h3>
              <div className="divide-y divide-slate-100 text-xs">
                {data.recentActivity.map((act: any) => (
                  <div key={act.id} className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-800 font-medium">
                      {act.action} · {act.actor_email || 'system'}
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums">{act.created_at?.slice(0, 16)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}

export function AdminUsersPage() {
  const { notify } = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-users', q, role],
    queryFn: () =>
      apiFetch<{ users: any[] }>(`/admin/users?q=${encodeURIComponent(q)}&role=${encodeURIComponent(role)}`),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'suspended' }) =>
      apiFetch(`/admin/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      notify('User status updated.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err: any) => notify(err.message || 'Action failed', 'error'),
  });

  return (
    <WorkspaceLayout title="User Account Management" breadcrumb="Admin / Users">
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name or email..."
            className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Roles</option>
            <option value="candidate">Candidates</option>
            <option value="recruiter">Recruiters</option>
            <option value="admin">Admins</option>
          </select>
        </div>

        {isLoading && <LoadingSkeleton rows={4} />}
        {data && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">User</th>
                  <th className="py-3 px-4 font-medium">Role</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Created</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{u.full_name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="py-3 px-4 capitalize text-xs">{u.role}</td>
                    <td className="py-3 px-4">
                      <StatusText status={u.status} />
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                      {u.created_at?.slice(0, 10)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {u.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() =>
                            statusMutation.mutate({
                              id: u.id,
                              status: u.status === 'active' ? 'suspended' : 'active',
                            })
                          }
                          className={`px-3 py-1 text-xs font-medium rounded-md border ${
                            u.status === 'active'
                              ? 'text-red-700 border-red-200 hover:bg-red-50'
                              : 'text-teal-700 border-teal-200 hover:bg-teal-50'
                          }`}
                        >
                          {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </WorkspaceLayout>
  );
}

export function AdminJobsPage() {
  const { notify } = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-jobs'],
    queryFn: () => apiFetch<{ jobs: any[] }>('/admin/jobs'),
  });

  const modMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/admin/jobs/${id}/moderate`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      notify('Job moderation status updated.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-jobs'] });
    },
  });

  return (
    <WorkspaceLayout title="Job Moderation" breadcrumb="Admin / Jobs">
      {isLoading && <LoadingSkeleton rows={4} />}
      {data && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-3 px-4 font-medium">Title & Company</th>
                <th className="py-3 px-4 font-medium">Source</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Moderate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.jobs.map((j) => (
                <tr key={j.id}>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{j.title}</p>
                    <p className="text-xs text-slate-500">{j.company_name} · {j.location}</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">{j.is_demo ? 'Demo Seed' : j.source_name}</td>
                  <td className="py-3 px-4"><StatusText status={j.status} /></td>
                  <td className="py-3 px-4 text-right">
                    <select
                      value={j.status}
                      onChange={(e) => modMutation.mutate({ id: j.id, status: e.target.value })}
                      className="px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      <option value="published">Published</option>
                      <option value="paused">Paused</option>
                      <option value="closed">Closed</option>
                      <option value="flagged">Flagged</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WorkspaceLayout>
  );
}

export function AdminAuditLogsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () => apiFetch<{ logs: any[] }>('/admin/audit-logs?limit=100'),
  });

  return (
    <WorkspaceLayout title="Security & Compliance Audit Logs" breadcrumb="Admin / Audit Logs">
      {isLoading && <LoadingSkeleton rows={5} />}
      {data && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-3 px-4 font-medium">Timestamp</th>
                <th className="py-3 px-4 font-medium">Action</th>
                <th className="py-3 px-4 font-medium">Actor</th>
                <th className="py-3 px-4 font-medium">Entity</th>
                <th className="py-3 px-4 font-medium">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">{l.created_at}</td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{l.action}</td>
                  <td className="py-2.5 px-4 text-slate-700">{l.actor_email || 'system'}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-600">{l.entity_type}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-500">{l.ip_address || '--'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WorkspaceLayout>
  );
}

export function AdminSettingsPage() {
  const { notify } = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => apiFetch<{ settings: any }>('/admin/settings'),
  });

  const [matchingEnabled, setMatchingEnabled] = useState(true);
  const [assistantEnabled, setAssistantEnabled] = useState(true);

  useEffect(() => {
    if (data?.settings) {
      setMatchingEnabled(Boolean(data.settings.ai_matching_enabled));
      setAssistantEnabled(Boolean(data.settings.ai_assistant_enabled));
    }
  }, [data]);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          ai_matching_enabled: matchingEnabled,
          ai_assistant_enabled: assistantEnabled,
        }),
      }),
    onSuccess: () => {
      notify('Platform settings saved.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-settings'] });
    },
  });

  return (
    <WorkspaceLayout title="Platform & AI Service Settings" breadcrumb="Admin / Settings">
      {isLoading && <LoadingSkeleton rows={3} />}
      {data && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-xl space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-900">Python AI Job Matching Engine</p>
              <p className="text-xs text-slate-500">Allow candidates to trigger new job matching runs.</p>
            </div>
            <input
              type="checkbox"
              checked={matchingEnabled}
              onChange={(e) => setMatchingEnabled(e.target.checked)}
              className="w-4 h-4 accent-blue-700"
            />
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-slate-200">
            <div>
              <p className="text-sm font-semibold text-slate-900">Gemini AI Career Assistant</p>
              <p className="text-xs text-slate-500">Enable server-side AI coaching conversations.</p>
            </div>
            <input
              type="checkbox"
              checked={assistantEnabled}
              onChange={(e) => setAssistantEnabled(e.target.checked)}
              className="w-4 h-4 accent-blue-700"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end">
            <button
              type="button"
              onClick={() => mutation.mutate()}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
            >
              Save Configuration
            </button>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
