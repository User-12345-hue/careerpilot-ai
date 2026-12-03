import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { EmptyState, ErrorBanner, LoadingSkeleton, StatusText } from '../../components/UI';
import { apiFetch } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';
import { JobListing } from '../../types/api';

export function SkillGapPage() {
  const [searchParams] = useSearchParams();
  const { notify } = useToast();
  const qc = useQueryClient();

  const [jobId, setJobId] = useState(searchParams.get('jobId') || '');
  const [customRole, setCustomRole] = useState('');
  const [customSkills, setCustomSkills] = useState('');

  const { data: jobsData } = useQuery({
    queryKey: ['skill-gap-jobs'],
    queryFn: () => apiFetch<{ jobs: JobListing[] }>('/jobs?limit=30'),
  });

  const { data: reportsData, isLoading: reportsLoading } = useQuery({
    queryKey: ['skill-gap-reports'],
    queryFn: () => apiFetch<{ reports: any[] }>('/matching/skill-gap/reports'),
  });

  const { data: roadmapsData, isLoading: roadmapsLoading, error, refetch } = useQuery({
    queryKey: ['learning-roadmaps'],
    queryFn: () => apiFetch<{ roadmaps: any[] }>('/roadmaps'),
  });

  useEffect(() => {
    const paramJob = searchParams.get('jobId');
    if (paramJob) setJobId(paramJob);
  }, [searchParams]);

  const analyzeMutation = useMutation({
    mutationFn: () =>
      apiFetch<any>('/matching/skill-gap', {
        method: 'POST',
        body: JSON.stringify(
          jobId
            ? { jobId, createRoadmap: true }
            : {
                targetRole: customRole || 'Full-Stack Software Engineer',
                requiredSkills: customSkills
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
                createRoadmap: true,
              },
        ),
      }),
    onSuccess: () => {
      notify('Skill-gap report and learning roadmap generated.', 'success');
      qc.invalidateQueries({ queryKey: ['skill-gap-reports'] });
      qc.invalidateQueries({ queryKey: ['learning-roadmaps'] });
      qc.invalidateQueries({ queryKey: ['candidate-dashboard'] });
    },
    onError: (err: any) => notify(err.message || 'Skill-gap analysis failed', 'error'),
  });

  const updateItemMutation = useMutation({
    mutationFn: ({ itemId, status, progressPercent }: { itemId: string; status: string; progressPercent: number }) =>
      apiFetch(`/roadmaps/items/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, progressPercent }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['learning-roadmaps'] });
      qc.invalidateQueries({ queryKey: ['candidate-dashboard'] });
    },
  });

  const deleteRoadmapMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/roadmaps/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['learning-roadmaps'] });
      notify('Learning roadmap removed.', 'info');
    },
  });

  const latestReport = reportsData?.reports?.[0];

  return (
    <WorkspaceLayout title="Skill-Gap Analysis & Roadmaps" breadcrumb="Candidate / Skill Gaps">
      <div className="space-y-8">
        {/* Generator Form */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Compare Skills Against Target Role</h2>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-5">
              <label className="block text-xs font-medium text-slate-700 mb-1">Select a Job Listing</label>
              <select
                value={jobId}
                onChange={(e) => setJobId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">-- Or specify custom target role below --</option>
                {(jobsData?.jobs || []).map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} ({j.company_name})
                  </option>
                ))}
              </select>
            </div>

            {!jobId && (
              <>
                <div className="lg:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Custom Target Role</label>
                  <input
                    type="text"
                    value={customRole}
                    onChange={(e) => setCustomRole(e.target.value)}
                    placeholder="Backend Engineer"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="lg:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Required Skills (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={customSkills}
                    onChange={(e) => setCustomSkills(e.target.value)}
                    placeholder="Python, FastAPI, Docker, Redis"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </>
            )}

            <div className={jobId ? 'lg:col-span-3' : 'lg:col-span-12 flex justify-end'}>
              <button
                type="button"
                disabled={analyzeMutation.isPending || (!jobId && !customSkills.trim())}
                onClick={() => analyzeMutation.mutate()}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50"
              >
                {analyzeMutation.isPending ? 'Analyzing...' : 'Generate Gap Report & Roadmap'}
              </button>
            </div>
          </div>
        </div>

        {/* Latest Skill Gap Report */}
        {reportsLoading && <LoadingSkeleton rows={2} />}
        {latestReport && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Latest Gap Report: {latestReport.targetRole}
                </h3>
                <p className="text-xs text-slate-500">{latestReport.report?.note}</p>
              </div>
              <span className="font-mono text-xl font-bold text-teal-700 tabular-nums">
                {latestReport.readinessPercent}% ready
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div className="p-4 bg-slate-50 rounded-lg">
                <p className="text-xs font-semibold text-teal-800 mb-1">Existing Verified Skills</p>
                <p className="text-slate-700 text-xs leading-relaxed">
                  {latestReport.report?.existing_skills?.join(', ') || 'None matched'}
                </p>
              </div>
              <div className="p-4 bg-slate-50 rounded-lg">
                <p className="text-xs font-semibold text-red-800 mb-1">Missing Required Skills</p>
                <p className="text-slate-700 text-xs leading-relaxed">
                  {latestReport.report?.missing_required_skills?.join(', ') || 'None missing'}
                </p>
              </div>
              <div className="p-4 bg-slate-50 rounded-lg">
                <p className="text-xs font-semibold text-amber-800 mb-1">Missing Preferred / Partial</p>
                <p className="text-slate-700 text-xs leading-relaxed">
                  {[
                    ...(latestReport.report?.partially_matching_skills || []),
                    ...(latestReport.report?.missing_preferred_skills || []),
                  ].join(', ') || 'None'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Personalized Learning Roadmaps */}
        {roadmapsLoading && <LoadingSkeleton rows={3} />}
        {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}

        {roadmapsData && roadmapsData.roadmaps.length === 0 && (
          <EmptyState
            title="No learning roadmaps created yet"
            description="Run a skill-gap comparison above to build an ordered upskilling plan with practice tasks."
          />
        )}

        {roadmapsData?.roadmaps?.map((rm: any) => (
          <div key={rm.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{rm.title}</h3>
                <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                  Overall progress: {rm.overallProgressPercent}%
                </p>
              </div>
              <button
                type="button"
                onClick={() => deleteRoadmapMutation.mutate(rm.id)}
                className="p-2 text-slate-400 hover:text-red-600"
                aria-label="Delete roadmap"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-slate-200">
              {rm.items.map((item: any) => (
                <div key={item.id} className="py-4 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-mono text-slate-500 mr-2">0{item.orderIndex}.</span>
                      <span className="text-sm font-semibold text-slate-900">{item.skillName}</span>
                      <span className="text-xs text-slate-500 ml-2">· {item.priority} priority</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusText status={item.status} />
                      <select
                        value={item.status}
                        aria-label={`Status for ${item.skillName}`}
                        onChange={(e) => {
                          const nextStatus = e.target.value;
                          const nextPct = nextStatus === 'completed' ? 100 : nextStatus === 'in_progress' ? 50 : 0;
                          updateItemMutation.mutate({ itemId: item.id, status: nextStatus, progressPercent: nextPct });
                        }}
                        className="px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white"
                      >
                        <option value="not_started">Not Started</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                      <span className="font-mono text-xs text-slate-700 tabular-nums w-10 text-right">
                        {item.progressPercent}%
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600">{item.learningObjective}</p>
                  <p className="text-xs text-slate-500">
                    Topics: {item.suggestedTopics.join(' · ')}
                  </p>
                  <p className="text-xs text-slate-700">Practice task: {item.practiceTask}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </WorkspaceLayout>
  );
}
