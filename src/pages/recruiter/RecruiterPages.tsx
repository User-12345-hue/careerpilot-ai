import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Download, Plus, Trash2 } from 'lucide-react';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { ConfirmDialog, EmptyState, ErrorBanner, LoadingSkeleton, StatusText } from '../../components/UI';
import { apiFetch } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';

export function RecruiterDashboardPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['recruiter-dashboard'],
    queryFn: () => apiFetch<any>('/recruiter/dashboard'),
  });
  const { data: analytics } = useQuery({
    queryKey: ['recruiter-analytics'],
    queryFn: () => apiFetch<any>('/analytics/recruiter'),
  });

  const handleExport = async () => {
    const csv = await apiFetch<string>('/analytics/export');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'recruiter_pipeline_export.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <WorkspaceLayout
      title="Recruiter Dashboard"
      breadcrumb="Recruiter / Overview"
      action={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <Link
            to="/recruiter/jobs"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Post Job</span>
          </Link>
        </div>
      }
    >
      {isLoading && <LoadingSkeleton rows={4} />}
      {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}

      {data && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Total Job Postings</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-2">{data.metrics.totalJobs}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Active Published Roles</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-2 text-teal-700">{data.metrics.activeJobs}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Total Applicants</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-2">{data.metrics.totalApplicants}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Shortlisted / Offered</p>
              <p className="text-2xl font-bold font-mono tabular-nums mt-2 text-blue-700">{data.metrics.shortlisted}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="text-base font-semibold text-slate-900">Applicants per Job</h2>
              {analytics?.applicantsPerJob?.length > 0 ? (
                <div className="h-64 mt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.applicantsPerJob}>
                      <XAxis dataKey="jobTitle" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="applicants" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="shortlisted" fill="#0f766e" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm text-slate-500 mt-6">Publish jobs to see applicant volume charts.</p>
              )}
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="text-base font-semibold text-slate-900 mb-3">Active Hiring Pipelines</h2>
              {data.jobs.length === 0 ? (
                <EmptyState
                  title="No jobs posted yet"
                  description="Create your first verified employer listing to start receiving matched applications."
                  action={
                    <Link
                      to="/recruiter/jobs"
                      className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg"
                    >
                      Create Job Listing
                    </Link>
                  }
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.jobs.map((j: any) => (
                    <div key={j.id} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{j.title}</p>
                        <p className="text-xs text-slate-500">
                          {j.location} · <StatusText status={j.status} />
                        </p>
                      </div>
                      <Link
                        to={`/recruiter/jobs/${j.id}/applicants`}
                        className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap font-mono tabular-nums"
                      >
                        {j.applicant_count} applicants
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}

export function RecruiterJobsPage() {
  const { notify } = useToast();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    location: 'Remote',
    workMode: 'remote',
    employmentType: 'full_time',
    category: 'Software Engineering',
    experienceMinYears: 0,
    educationRequirement: "Bachelor's in Computer Science",
    salaryMin: 70000,
    salaryMax: 100000,
    requiredSkills: 'TypeScript, React, Node.js, PostgreSQL',
    preferredSkills: 'Docker, CI/CD',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['recruiter-dashboard'],
    queryFn: () => apiFetch<any>('/recruiter/dashboard'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/jobs', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          experienceMinYears: Number(form.experienceMinYears),
          salaryMin: Number(form.salaryMin),
          salaryMax: Number(form.salaryMax),
          requiredSkills: form.requiredSkills.split(',').map((s) => s.trim()).filter(Boolean),
          preferredSkills: form.preferredSkills.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      }),
    onSuccess: () => {
      notify('Job listing published.', 'success');
      setShowForm(false);
      qc.invalidateQueries({ queryKey: ['recruiter-dashboard'] });
    },
    onError: (err: any) => notify(err.message || 'Could not create job', 'error'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/jobs/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      notify('Job status updated.', 'info');
      qc.invalidateQueries({ queryKey: ['recruiter-dashboard'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/jobs/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setDeleteId(null);
      notify('Job listing deleted.', 'info');
      qc.invalidateQueries({ queryKey: ['recruiter-dashboard'] });
    },
  });

  return (
    <WorkspaceLayout
      title="Job Listings Management"
      breadcrumb="Recruiter / Jobs"
      action={
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showForm ? 'Close Form' : 'New Job Listing'}</span>
        </button>
      }
    >
      <div className="space-y-6">
        {showForm && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Publish New Job Vacancy</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Job Title</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Backend Software Engineer"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Location</label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Work Mode</label>
                <select
                  value={form.workMode}
                  onChange={(e) => setForm({ ...form, workMode: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="onsite">Onsite</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Employment Type</label>
                <select
                  value={form.employmentType}
                  onChange={(e) => setForm({ ...form, employmentType: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="full_time">Full Time</option>
                  <option value="internship">Internship</option>
                  <option value="part_time">Part Time</option>
                  <option value="contract">Contract</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Min Experience (years)</label>
                <input
                  type="number"
                  min="0"
                  value={form.experienceMinYears}
                  onChange={(e) => setForm({ ...form, experienceMinYears: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Salary Range (USD)</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={form.salaryMin}
                    onChange={(e) => setForm({ ...form, salaryMin: Number(e.target.value) })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                  <input
                    type="number"
                    value={form.salaryMax}
                    onChange={(e) => setForm({ ...form, salaryMax: Number(e.target.value) })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Required Skills (comma-separated)</label>
              <input
                type="text"
                value={form.requiredSkills}
                onChange={(e) => setForm({ ...form, requiredSkills: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Job Description (min 30 chars)</label>
              <textarea
                rows={4}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => createMutation.mutate()}
                disabled={createMutation.isPending}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
              >
                {createMutation.isPending ? 'Publishing...' : 'Publish Job'}
              </button>
            </div>
          </div>
        )}

        {isLoading && <LoadingSkeleton rows={3} />}
        {data && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 font-medium">Job Title</th>
                  <th className="py-3 px-4 font-medium">Location & Mode</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Applicants</th>
                  <th className="py-3 px-4 font-medium text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.jobs.map((j: any) => (
                  <tr key={j.id}>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">{j.title}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 capitalize">
                      {j.location} · {j.work_mode}
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        value={j.status}
                        aria-label={`Status for ${j.title}`}
                        onChange={(e) => statusMutation.mutate({ id: j.id, status: e.target.value })}
                        className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
                      >
                        <option value="published">Published</option>
                        <option value="paused">Paused</option>
                        <option value="closed">Closed</option>
                        <option value="draft">Draft</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                      <Link to={`/recruiter/jobs/${j.id}/applicants`} className="text-blue-700 hover:underline">
                        {j.applicant_count}
                      </Link>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteId(j.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                        aria-label={`Delete ${j.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete job listing?"
        message="Deleting this role removes all associated applicant records permanently."
        confirmLabel="Delete Job"
        destructive
        onCancel={() => setDeleteId(null)}
        onConfirm={() => deleteId && deleteMutation.mutate(deleteId)}
      />
    </WorkspaceLayout>
  );
}

export function RecruiterApplicantsPage() {
  const { id } = useParams();
  const { notify } = useToast();
  const qc = useQueryClient();
  const [previewResumeId, setPreviewResumeId] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['recruiter-applicants', id],
    queryFn: () => apiFetch<{ jobTitle: string; applicants: any[] }>(`/recruiter/jobs/${id}/applicants`),
    enabled: Boolean(id),
  });

  const { data: resumePreview } = useQuery({
    queryKey: ['recruiter-resume-preview', previewResumeId],
    queryFn: () => apiFetch<any>(`/resumes/${previewResumeId}`),
    enabled: Boolean(previewResumeId),
  });

  const statusMutation = useMutation({
    mutationFn: ({ appId, status }: { appId: string; status: string }) =>
      apiFetch(`/applications/${appId}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      notify('Applicant stage updated.', 'success');
      qc.invalidateQueries({ queryKey: ['recruiter-applicants', id] });
      qc.invalidateQueries({ queryKey: ['recruiter-dashboard'] });
    },
    onError: (err: any) => notify(err.message || 'Update failed', 'error'),
  });

  return (
    <WorkspaceLayout title={data?.jobTitle || 'Job Applicants'} breadcrumb="Recruiter / Applicants">
      {isLoading && <LoadingSkeleton rows={3} />}
      {error && <ErrorBanner message={(error as Error).message} />}

      {data && data.applicants.length === 0 && (
        <EmptyState
          title="No applications received yet"
          description="Applicants who apply to this role will appear here with match scores and resume previews."
        />
      )}

      {data && data.applicants.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`${previewResumeId ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-4`}>
            {data.applicants.map((app) => (
              <div key={app.application_id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{app.full_name}</h3>
                    <p className="text-xs text-slate-500">
                      {app.email} · {app.location || 'Location unspecified'} · {app.experience_years ?? 0} yrs exp
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {app.match_score !== null && (
                      <span className="font-mono text-sm font-bold text-blue-700 tabular-nums">
                        {app.match_score}% match
                      </span>
                    )}
                    <select
                      value={app.status}
                      aria-label={`Application status for ${app.full_name}`}
                      onChange={(e) => statusMutation.mutate({ appId: app.application_id, status: e.target.value })}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      <option value="applied">Applied</option>
                      <option value="assessment">Assessment</option>
                      <option value="interview">Shortlist (Interview)</option>
                      <option value="offered">Offered</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>
                <p className="text-xs text-slate-600">
                  Skills: {app.skills.join(' · ') || 'None listed'}
                </p>
                {app.resume_id && (
                  <button
                    type="button"
                    onClick={() => setPreviewResumeId(app.resume_id)}
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    Inspect Authorized Resume
                  </button>
                )}
              </div>
            ))}
          </div>

          {previewResumeId && resumePreview && (
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 self-start space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Resume v{resumePreview.version} · {resumePreview.originalName}
                </h3>
                <button
                  type="button"
                  onClick={() => setPreviewResumeId(null)}
                  className="text-xs text-slate-500 hover:text-slate-900"
                >
                  Close
                </button>
              </div>
              <p className="text-xs font-mono text-blue-700">
                Rubric Score: {resumePreview.overallScore}/100
              </p>
              <div className="text-xs text-slate-700 space-y-2 max-h-96 overflow-y-auto whitespace-pre-wrap">
                {resumePreview.parsed?.raw_text}
              </div>
            </div>
          )}
        </div>
      )}
    </WorkspaceLayout>
  );
}

export function RecruiterCandidatesPage() {
  const [q, setQ] = useState('');
  const [skill, setSkill] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['recruiter-candidates', q, skill],
    queryFn: () =>
      apiFetch<{ candidates: any[] }>(
        `/recruiter/candidates/search?q=${encodeURIComponent(q)}&skill=${encodeURIComponent(skill)}`,
      ),
  });

  return (
    <WorkspaceLayout title="Candidate Talent Directory" breadcrumb="Recruiter / Candidates">
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by candidate name, headline, or location..."
            className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <input
            type="text"
            value={skill}
            onChange={(e) => setSkill(e.target.value)}
            placeholder="Filter by verified skill (e.g. Python, Docker)..."
            className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        {isLoading && <LoadingSkeleton rows={3} />}
        {data && data.candidates.length === 0 ? (
          <EmptyState
            title="No matching candidate profiles"
            description="Adjust your keyword or skill filter to browse registered candidates."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(data?.candidates || []).map((c) => (
              <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-900">{c.fullName}</h3>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">{c.experienceYears} yrs exp</span>
                </div>
                <p className="text-xs text-slate-600">{c.headline || 'Candidate Profile'}</p>
                <p className="text-xs text-slate-500">
                  {c.location || 'Location unspecified'} · {c.education || 'Education unspecified'}
                </p>
                <p className="text-xs text-slate-700 pt-2 border-t border-slate-100">
                  {c.skills.join(' · ') || 'No skills listed yet'}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </WorkspaceLayout>
  );
}

export function RecruiterCompanyPage() {
  const { notify } = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['recruiter-company'],
    queryFn: () => apiFetch<{ profile: any }>('/recruiter/company'),
  });

  const [form, setForm] = useState({
    companyName: '',
    industry: '',
    location: '',
    website: '',
    size: '',
    description: '',
    jobTitle: '',
  });

  useEffect(() => {
    if (data?.profile) {
      setForm({
        companyName: data.profile.name || '',
        industry: data.profile.industry || '',
        location: data.profile.location || '',
        website: data.profile.website || '',
        size: data.profile.size || '',
        description: data.profile.description || '',
        jobTitle: data.profile.job_title || '',
      });
    }
  }, [data]);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch('/recruiter/company', {
        method: 'PATCH',
        body: JSON.stringify(form),
      }),
    onSuccess: () => {
      notify('Company profile updated.', 'success');
      qc.invalidateQueries({ queryKey: ['recruiter-company'] });
    },
    onError: (err: any) => notify(err.message || 'Update failed', 'error'),
  });

  return (
    <WorkspaceLayout title="Company Profile" breadcrumb="Recruiter / Company">
      {isLoading && <LoadingSkeleton rows={4} />}
      {data && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Company Name</label>
              <input
                type="text"
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Your Title</label>
              <input
                type="text"
                value={form.jobTitle}
                onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Industry</label>
              <input
                type="text"
                value={form.industry}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Headquarters</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Company Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => mutation.mutate()}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
            >
              Save Company Details
            </button>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
