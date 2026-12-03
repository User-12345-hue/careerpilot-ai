import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { Download } from 'lucide-react';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/UI';
import { apiFetch } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';

const CHART_COLORS = ['#1d4ed8', '#0f766e', '#6d28d9', '#334155', '#d97706', '#dc2626'];

export function CandidateDashboardPage() {
  const { notify } = useToast();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['candidate-dashboard'],
    queryFn: () => apiFetch<any>('/candidates/dashboard'),
  });

  const handleExportCsv = async () => {
    try {
      const csv = await apiFetch<string>('/analytics/export');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'candidate_applications_export.csv';
      a.click();
      URL.revokeObjectURL(url);
      notify('Application analytics CSV downloaded.', 'success');
    } catch (err: any) {
      notify(err.message || 'CSV export failed', 'error');
    }
  };

  return (
    <WorkspaceLayout
      title="Candidate Overview"
      breadcrumb="Candidate / Dashboard"
      action={
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      }
    >
      {isLoading && <LoadingSkeleton rows={5} />}
      {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}

      {data && (
        <div className="space-y-8">
          {/* Welcome & Profile Completion */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Welcome back, {data.welcomeName}</h2>
              <p className="text-sm text-slate-600 mt-1">
                {data.resumeStatus?.uploaded
                  ? `Active resume: ${data.resumeStatus.fileName} (v${data.resumeStatus.version}) · Rubric score ${data.resumeStatus.analysisScore ?? 'Pending'}/100`
                  : 'Upload a PDF or DOCX resume to unlock automated parsing and semantic job matching.'}
              </p>
            </div>
            <div className="w-full md:w-64 shrink-0">
              <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
                <span>Profile Completion</span>
                <span className="font-mono tabular-nums">{data.profileCompletionPercent}%</span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-700 rounded-full transition-all"
                  style={{ width: `${data.profileCompletionPercent}%` }}
                />
              </div>
              {data.profileCompletionPercent < 100 && (
                <Link to="/candidate/profile" className="text-xs text-blue-700 hover:underline mt-1.5 inline-block">
                  Complete profile details
                </Link>
              )}
            </div>
          </div>

          {/* 4-column KPI strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Total Applications</p>
              <p className="text-2xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
                {data.metrics.totalApplications}
              </p>
              <Link to="/candidate/applications" className="text-xs text-blue-700 hover:underline mt-2 inline-block">
                Track pipeline
              </Link>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Interview Sessions</p>
              <p className="text-2xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
                {data.metrics.interviewCount}
              </p>
              <Link to="/candidate/interviews" className="text-xs text-blue-700 hover:underline mt-2 inline-block">
                Practice mock interviews
              </Link>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Saved Jobs</p>
              <p className="text-2xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
                {data.metrics.savedJobs}
              </p>
              <Link to="/candidate/jobs" className="text-xs text-blue-700 hover:underline mt-2 inline-block">
                Discover jobs
              </Link>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Roadmap Progress</p>
              <p className="text-2xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
                {data.metrics.skillProgressPercent}%
              </p>
              <p className="text-xs text-slate-500 mt-2 tabular-nums">
                {data.metrics.roadmapItemsCompleted} of {data.metrics.roadmapItemsTotal} modules done
              </p>
            </div>
          </div>

          {/* Middle Grid: Application Status Chart & Market Insights */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="text-base font-semibold text-slate-900">Applications by Stage</h3>
              <p className="text-xs text-slate-500 mt-0.5">Live counts from your tracked applications</p>
              {data.applicationStatusChart?.length > 0 ? (
                <div className="h-64 mt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.applicationStatusChart}>
                      <XAxis dataKey="status" tick={{ fontSize: 12, fill: '#475569' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                      <Tooltip />
                      <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                        {data.applicationStatusChart.map((_: any, idx: number) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="mt-6 py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
                  No applications logged yet.{' '}
                  <Link to="/candidate/jobs" className="text-blue-700 font-medium hover:underline">
                    Browse open roles
                  </Link>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="text-base font-semibold text-slate-900">Job Market Skill Demand</h3>
              <p className="text-xs text-slate-500 mt-0.5">Most requested skills across published roles</p>
              {data.marketInsights?.length > 0 ? (
                <div className="mt-4 divide-y divide-slate-100">
                  {data.marketInsights.map((item: any) => (
                    <div key={item.skill} className="py-2.5 flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-800">{item.skill}</span>
                      <span className="font-mono text-xs text-slate-600 tabular-nums">
                        {item.demand_count} {item.demand_count === 1 ? 'role' : 'roles'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500 mt-6">No published job market data available yet.</p>
              )}
            </div>
          </div>

          {/* Recommended Jobs & Recent Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Top AI Job Recommendations</h3>
                  <p className="text-xs text-slate-500">Ranked by weighted profile-to-job similarity</p>
                </div>
                <Link to="/candidate/matching" className="text-xs font-medium text-blue-700 hover:underline">
                  Open matching studio
                </Link>
              </div>
              {data.recommendedJobs?.length > 0 ? (
                <div className="divide-y divide-slate-200">
                  {data.recommendedJobs.map((job: any) => (
                    <div key={job.job_id} className="py-3.5 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <Link
                          to={`/candidate/jobs/${job.job_id}`}
                          className="text-sm font-semibold text-slate-900 hover:text-blue-700"
                        >
                          {job.title}
                        </Link>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {job.company_name} · {job.location} · {job.work_mode}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold text-blue-700 tabular-nums shrink-0">
                        {job.match_score}%
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No match scores computed yet"
                  description="Run the Python AI matching engine to rank active jobs against your resume and skills."
                  action={
                    <Link
                      to="/candidate/matching"
                      className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
                    >
                      Run Job Matching
                    </Link>
                  }
                />
              )}
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="text-base font-semibold text-slate-900 mb-4">Recent Activity</h3>
              {data.recentActivities?.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {data.recentActivities.map((act: any, i: number) => (
                    <div key={i} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <span className="font-medium text-slate-800">
                        {act.action.replace(/_/g, ' ').toLowerCase()}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums shrink-0">
                        {act.created_at?.slice(0, 16)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No recent account activity logged.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
