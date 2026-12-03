import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Bookmark, ExternalLink } from 'lucide-react';
import { PublicLayout } from '../layouts/PublicLayout';
import { WorkspaceLayout } from '../layouts/WorkspaceLayout';
import { ErrorBanner, LoadingSkeleton } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../services/apiClient';

export function JobDetailPage({ inWorkspace = false }: { inWorkspace?: boolean }) {
  const { id } = useParams();
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [notes, setNotes] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['job-detail', id],
    queryFn: () => apiFetch<{ job: any }>(`/jobs/${id}`),
    enabled: Boolean(id),
  });

  const applyMutation = useMutation({
    mutationFn: () =>
      apiFetch('/applications', {
        method: 'POST',
        body: JSON.stringify({ jobId: id, notes, status: 'applied' }),
      }),
    onSuccess: () => {
      notify('Application submitted and logged in your tracker.', 'success');
      qc.invalidateQueries({ queryKey: ['job-detail', id] });
      qc.invalidateQueries({ queryKey: ['candidate-dashboard'] });
    },
    onError: (err: any) => notify(err.message || 'Could not apply', 'error'),
  });

  const saveMutation = useMutation({
    mutationFn: (isSaved: boolean) => apiFetch(`/jobs/${id}/save`, { method: isSaved ? 'DELETE' : 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['job-detail', id] });
      notify('Bookmark updated.', 'info');
    },
  });

  const matchOneMutation = useMutation({
    mutationFn: () =>
      apiFetch('/matching/analyze', {
        method: 'POST',
        body: JSON.stringify({ jobId: id }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['job-detail', id] });
      notify('Match score computed for this role.', 'success');
    },
    onError: (err: any) => notify(err.message || 'Matching error', 'error'),
  });

  const job = data?.job;
  const backUrl = inWorkspace ? '/candidate/jobs' : '/jobs';

  const content = (
    <div className="space-y-6 max-w-5xl">
      <Link to={backUrl} className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900">
        <ArrowLeft className="w-4 h-4" />
        <span>Back to job listings</span>
      </Link>

      {isLoading && <LoadingSkeleton rows={4} />}
      {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}

      {job && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="border-b border-slate-200 pb-5">
              <p className="text-xs text-slate-500">
                {job.company_name} · {job.isDemo ? 'Demo Listing' : 'Verified Employer Posting'} · {job.source_name}
              </p>
              <h1 className="text-2xl font-bold text-slate-900 mt-2">{job.title}</h1>
              <p className="text-sm text-slate-600 mt-1.5 capitalize">
                {job.location} · {job.work_mode} · {job.employment_type.replace('_', ' ')} · Min {job.experience_min_years} yrs exp
              </p>
              {job.salary_min && job.salary_max && (
                <p className="text-sm font-mono font-semibold text-slate-900 mt-2 tabular-nums">
                  ${job.salary_min.toLocaleString()} – ${job.salary_max.toLocaleString()} {job.currency}
                </p>
              )}
            </div>

            <div>
              <h2 className="text-base font-semibold text-slate-900 mb-2">Role Overview</h2>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{job.description}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-slate-200 text-sm">
              <div>
                <h3 className="font-semibold text-slate-900 mb-2">Required Skills</h3>
                <p className="text-slate-700 leading-relaxed">{job.requiredSkills.join(' · ') || 'None specified'}</p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 mb-2">Preferred Skills</h3>
                <p className="text-slate-600 leading-relaxed">{job.preferredSkills.join(' · ') || 'None specified'}</p>
              </div>
            </div>

            {job.education_requirement && (
              <div className="pt-4 border-t border-slate-200 text-sm">
                <h3 className="font-semibold text-slate-900 mb-1">Education & Deadline</h3>
                <p className="text-slate-600">
                  {job.education_requirement}
                  {job.deadline ? ` · Apply by ${job.deadline}` : ''}
                </p>
              </div>
            )}

            {job.source_url && (
              <div className="pt-4 border-t border-slate-200 text-xs text-slate-500 flex items-center gap-1.5">
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Source reference: {job.source_url}</span>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 space-y-5">
            {/* Apply / Save Panel */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Application Action</h2>
              {!user ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600">
                    Sign in as a Candidate to apply, bookmark this role, or compute your AI match score.
                  </p>
                  <Link
                    to="/login"
                    className="block text-center w-full py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
                  >
                    Sign In to Apply
                  </Link>
                </div>
              ) : user.role !== 'candidate' ? (
                <p className="text-xs text-slate-600">
                  Signed in as {user.role}. Switch to a candidate account to submit applications.
                </p>
              ) : job.application && job.application.status !== 'saved' ? (
                <div className="p-3 bg-teal-50 border border-teal-200 rounded-lg text-sm text-teal-900">
                  <p className="font-semibold capitalize">Status: {job.application.status}</p>
                  <p className="text-xs mt-1">Applied on {job.application.applied_at?.slice(0, 10)}</p>
                  <Link to="/candidate/applications" className="text-xs font-medium underline mt-2 inline-block">
                    Manage in Application Tracker
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional cover note or application reference..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => applyMutation.mutate()}
                    disabled={applyMutation.isPending}
                    className="w-full py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
                  >
                    {applyMutation.isPending ? 'Submitting...' : 'Submit Application'}
                  </button>
                  <button
                    type="button"
                    onClick={() => saveMutation.mutate(Boolean(job.isSaved))}
                    className="w-full py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 inline-flex items-center justify-center gap-1.5"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>{job.isSaved ? 'Saved' : 'Save for Later'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* AI Match Explanation Card */}
            {user?.role === 'candidate' && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">AI Match Analysis</h2>
                  {job.match && (
                    <span className="font-mono text-lg font-bold text-blue-700 tabular-nums">
                      {job.match.matchScore}%
                    </span>
                  )}
                </div>

                {job.match ? (
                  <div className="space-y-2.5 text-xs text-slate-600">
                    <p className="text-slate-700 leading-relaxed">{job.match.explanation}</p>
                    <p>
                      <strong className="text-slate-900">Matching skills:</strong>{' '}
                      {job.match.matchingSkills.join(', ') || 'None'}
                    </p>
                    <p>
                      <strong className="text-slate-900">Missing required:</strong>{' '}
                      {job.match.missingSkills.join(', ') || 'None'}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate(`/candidate/skill-gap?jobId=${job.id}`)}
                      className="w-full mt-2 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100"
                    >
                      Generate Skill-Gap Roadmap
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600">
                      Run the Python AI engine to evaluate how well your profile fits this role.
                    </p>
                    <button
                      type="button"
                      onClick={() => matchOneMutation.mutate()}
                      disabled={matchOneMutation.isPending}
                      className="w-full py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                    >
                      {matchOneMutation.isPending ? 'Computing...' : 'Compute Match Score'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (inWorkspace) {
    return (
      <WorkspaceLayout title={job?.title || 'Job Details'} breadcrumb="Candidate / Jobs / Detail">
        {content}
      </WorkspaceLayout>
    );
  }

  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-6 py-12">{content}</div>
    </PublicLayout>
  );
}
