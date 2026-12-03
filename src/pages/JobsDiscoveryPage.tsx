import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Search } from 'lucide-react';
import { PublicLayout } from '../layouts/PublicLayout';
import { WorkspaceLayout } from '../layouts/WorkspaceLayout';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../services/apiClient';
import { JobListing } from '../types/api';

export function JobsDiscoveryPage({ inWorkspace = false }: { inWorkspace?: boolean }) {
  const { user } = useAuth();
  const { notify } = useToast();
  const qc = useQueryClient();

  const [q, setQ] = useState('');
  const [skill, setSkill] = useState('');
  const [location, setLocation] = useState('');
  const [workMode, setWorkMode] = useState('');
  const [minSalary, setMinSalary] = useState('');
  const [maxExp, setMaxExp] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  const queryParams = new URLSearchParams();
  if (q) queryParams.set('q', q);
  if (skill) queryParams.set('skill', skill);
  if (location) queryParams.set('location', location);
  if (workMode) queryParams.set('workMode', workMode);
  if (minSalary) queryParams.set('minSalary', minSalary);
  if (maxExp) queryParams.set('maxExperience', maxExp);
  queryParams.set('sort', sort);
  queryParams.set('page', String(page));
  queryParams.set('limit', '9');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['jobs-search', queryParams.toString()],
    queryFn: () => apiFetch<{ jobs: JobListing[]; pagination: any }>(`/jobs?${queryParams.toString()}`),
  });

  const { data: externalFeed } = useQuery({
    queryKey: ['external-jobs-feed', q],
    queryFn: () => apiFetch<{ configured: boolean; notice: string }>(`/jobs/external/feed?q=${encodeURIComponent(q)}`),
  });

  const toggleSaveMutation = useMutation({
    mutationFn: ({ id, saved }: { id: string; saved?: boolean }) =>
      apiFetch(`/jobs/${id}/save`, { method: saved ? 'DELETE' : 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['jobs-search'] });
      qc.invalidateQueries({ queryKey: ['candidate-dashboard'] });
      notify('Saved jobs updated.', 'success');
    },
    onError: (err: any) => notify(err.message || 'Sign in as a candidate to save jobs.', 'error'),
  });

  const detailPrefix = inWorkspace ? '/candidate/jobs' : '/jobs';

  const body = (
    <div className="space-y-6">
      {externalFeed && !externalFeed.configured && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 text-xs text-slate-600">
          {externalFeed.notice}
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search job title, company, or keywords..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <input
            type="text"
            value={skill}
            onChange={(e) => {
              setSkill(e.target.value);
              setPage(1);
            }}
            placeholder="Skill (e.g. Python, React)"
            className="md:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <input
            type="text"
            value={location}
            onChange={(e) => {
              setLocation(e.target.value);
              setPage(1);
            }}
            placeholder="Location"
            className="md:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <input
            type="number"
            min="0"
            value={minSalary}
            onChange={(e) => {
              setMinSalary(e.target.value);
              setPage(1);
            }}
            placeholder="Min salary (USD)"
            className="md:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
          />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort jobs"
            className="md:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="newest">Newest</option>
            <option value="salary_desc">Highest Salary</option>
            <option value="experience_asc">Lowest Experience</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {[
              { val: '', label: 'All Modes' },
              { val: 'remote', label: 'Remote' },
              { val: 'hybrid', label: 'Hybrid' },
              { val: 'onsite', label: 'Onsite' },
            ].map((tab) => (
              <button
                key={tab.val}
                type="button"
                onClick={() => {
                  setWorkMode(tab.val);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  workMode === tab.val ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <label htmlFor="max-exp-select">Max required exp (yrs):</label>
            <select
              id="max-exp-select"
              value={maxExp}
              onChange={(e) => {
                setMaxExp(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
            >
              <option value="">Any</option>
              <option value="0">0 (Fresher / Intern)</option>
              <option value="1">Up to 1 yr</option>
              <option value="3">Up to 3 yrs</option>
            </select>
          </div>
        </div>
      </div>

      {isLoading && <LoadingSkeleton rows={4} />}
      {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}

      {data && data.jobs.length === 0 && (
        <EmptyState
          title="No matching job listings found"
          description="Adjust your keyword, skill, salary, or work-mode filters to view available roles."
          action={
            <button
              type="button"
              onClick={() => {
                setQ('');
                setSkill('');
                setLocation('');
                setWorkMode('');
                setMinSalary('');
                setMaxExp('');
              }}
              className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg"
            >
              Clear Filters
            </button>
          }
        />
      )}

      {data && data.jobs.length > 0 && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {data.jobs.map((job) => (
              <div key={job.id} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs text-slate-500">
                      {job.company_name} · {job.isDemo ? 'Demo Listing' : 'Verified'}
                    </p>
                    {user?.role === 'candidate' && (
                      <button
                        type="button"
                        onClick={() => toggleSaveMutation.mutate({ id: job.id, saved: job.isSaved })}
                        aria-label={job.isSaved ? 'Unsave job' : 'Save job'}
                        className={`p-1 rounded-md ${
                          job.isSaved ? 'text-blue-700 bg-blue-50' : 'text-slate-400 hover:text-slate-700'
                        }`}
                      >
                        <Bookmark className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <Link
                    to={`${detailPrefix}/${job.id}`}
                    className="block text-base font-semibold text-slate-900 hover:text-blue-700 mt-1.5"
                  >
                    {job.title}
                  </Link>
                  <p className="text-xs text-slate-600 mt-1 capitalize">
                    {job.location} · {job.work_mode} · {job.employment_type.replace('_', ' ')}
                  </p>
                  {job.salary_min && job.salary_max && (
                    <p className="text-xs font-mono text-slate-700 mt-1 tabular-nums">
                      ${job.salary_min.toLocaleString()} – ${job.salary_max.toLocaleString()} / yr
                    </p>
                  )}
                  <p className="text-sm text-slate-600 mt-3 line-clamp-2">{job.description}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-500 truncate">
                    {job.requiredSkills.slice(0, 3).join(' · ')}
                  </span>
                  <Link
                    to={`${detailPrefix}/${job.id}`}
                    className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
                  >
                    {job.hasApplied ? 'Applied · View' : 'View Role'}
                  </Link>
                </div>
              </div>
            ))}
          </div>

          {data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-4">
              <p className="text-xs text-slate-500 tabular-nums">
                Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.total} roles)
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= data.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );

  if (inWorkspace) {
    return (
      <WorkspaceLayout title="Discover Jobs" breadcrumb="Candidate / Jobs">
        {body}
      </WorkspaceLayout>
    );
  }

  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-6 py-12">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900">Job Discovery Portal</h1>
          <p className="text-sm text-slate-600 mt-1">
            Search verified recruiter vacancies and clearly labelled demo opportunities.
          </p>
        </div>
        {body}
      </div>
    </PublicLayout>
  );
}
