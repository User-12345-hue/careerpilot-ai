import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, FileUp, Trash2 } from 'lucide-react';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { ConfirmDialog, EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/UI';
import { apiFetch } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';
import { JobListing } from '../../types/api';

export function ResumesPage() {
  const { notify } = useToast();
  const qc = useQueryClient();
  const [selectedResumeId, setSelectedResumeId] = useState<string | null>(null);
  const [rawText, setRawText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetJobId, setTargetJobId] = useState('');
  const [approvedSkills, setApprovedSkills] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const { data: listData, isLoading, error, refetch } = useQuery({
    queryKey: ['resumes-list'],
    queryFn: () => apiFetch<{ resumes: any[] }>('/resumes'),
  });

  const activeId = selectedResumeId || listData?.resumes?.[0]?.id || null;

  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ['resume-detail', activeId],
    queryFn: async () => {
      const res = await apiFetch<any>(`/resumes/${activeId}`);
      const allDetected = [
        ...(res.parsed?.technical_skills || []),
        ...(res.parsed?.soft_skills || []),
      ];
      const alreadyApproved = (res.skills || []).filter((s: any) => s.approved).map((s: any) => s.skill_name);
      setApprovedSkills(alreadyApproved.length > 0 ? alreadyApproved : allDetected);
      return res;
    },
    enabled: Boolean(activeId),
  });

  const { data: jobsData } = useQuery({
    queryKey: ['jobs-for-keyword-check'],
    queryFn: () => apiFetch<{ jobs: JobListing[] }>('/jobs?limit=25'),
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (selectedFile) {
        const fd = new FormData();
        fd.append('file', selectedFile);
        return apiFetch<any>('/resumes', { method: 'POST', body: fd });
      }
      return apiFetch<any>('/resumes', {
        method: 'POST',
        body: JSON.stringify({ rawText }),
      });
    },
    onSuccess: (res) => {
      notify(`Resume v${res.version} parsed and analyzed.`, 'success');
      setSelectedFile(null);
      setRawText('');
      setSelectedResumeId(res.id);
      qc.invalidateQueries({ queryKey: ['resumes-list'] });
      qc.invalidateQueries({ queryKey: ['candidate-dashboard'] });
    },
    onError: (err: any) => notify(err.message || 'Upload failed', 'error'),
  });

  const analyzeMutation = useMutation({
    mutationFn: () =>
      apiFetch<any>(`/resumes/${activeId}/analyze`, {
        method: 'POST',
        body: JSON.stringify({ jobId: targetJobId || undefined }),
      }),
    onSuccess: () => {
      notify('Resume analysis updated with job keyword coverage.', 'success');
      qc.invalidateQueries({ queryKey: ['resume-detail', activeId] });
      qc.invalidateQueries({ queryKey: ['resumes-list'] });
    },
    onError: (err: any) => notify(err.message || 'Analysis failed', 'error'),
  });

  const approveSkillsMutation = useMutation({
    mutationFn: () =>
      apiFetch<any>(`/resumes/${activeId}/approve-skills`, {
        method: 'POST',
        body: JSON.stringify({ skills: approvedSkills }),
      }),
    onSuccess: (res) => {
      notify(`Approved ${res.approvedCount} skills onto your candidate profile.`, 'success');
      qc.invalidateQueries({ queryKey: ['resume-detail', activeId] });
      qc.invalidateQueries({ queryKey: ['candidate-profile'] });
    },
    onError: (err: any) => notify(err.message || 'Skill approval failed', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/resumes/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      notify('Resume deleted.', 'info');
      setSelectedResumeId(null);
      setDeleteTarget(null);
      qc.invalidateQueries({ queryKey: ['resumes-list'] });
      qc.invalidateQueries({ queryKey: ['candidate-dashboard'] });
    },
    onError: (err: any) => notify(err.message || 'Delete failed', 'error'),
  });

  const toggleSkill = (sk: string) => {
    setApprovedSkills((prev) => (prev.includes(sk) ? prev.filter((s) => s !== sk) : [...prev, sk]));
  };

  return (
    <WorkspaceLayout title="Resumes & Analysis" breadcrumb="Candidate / Resumes">
      <div className="space-y-8">
        {/* Upload & Text Submission Panel */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900">Upload New Resume Version</h2>
          <p className="text-xs text-slate-500 mt-1">
            Supports PDF, DOCX, or TXT files up to 5 MB, or paste resume text directly for structured extraction.
          </p>

          <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5">
              <label className="block border border-dashed border-slate-300 rounded-lg p-6 text-center cursor-pointer hover:border-blue-500 transition-colors">
                <FileUp className="w-6 h-6 text-blue-700 mx-auto mb-2" />
                <span className="text-sm font-medium text-slate-800 block">
                  {selectedFile ? selectedFile.name : 'Choose PDF, DOCX, or TXT file'}
                </span>
                <span className="text-xs text-slate-500 block mt-1">Max 5 MB · Magic-byte validated</span>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt"
                  className="hidden"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <div className="lg:col-span-7 space-y-3">
              <textarea
                rows={4}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Or paste resume text here (Name, Contact, Education, Skills, Projects, Experience)..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={uploadMutation.isPending || (!selectedFile && rawText.trim().length < 30)}
                  onClick={() => uploadMutation.mutate()}
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50"
                >
                  {uploadMutation.isPending ? 'Parsing & Analyzing...' : 'Upload & Analyze Resume'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {isLoading && <LoadingSkeleton rows={3} />}
        {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}

        {listData && listData.resumes.length === 0 && (
          <EmptyState
            title="No resumes uploaded yet"
            description="Upload your PDF or DOCX resume above to extract structured sections and run rubric quality analysis."
          />
        )}

        {listData && listData.resumes.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Version History Rail */}
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 self-start">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Version History</h3>
              <div className="divide-y divide-slate-100">
                {listData.resumes.map((r: any) => (
                  <div
                    key={r.id}
                    className={`py-3 flex items-center justify-between gap-2 ${
                      r.id === activeId ? 'bg-blue-50/60 -mx-2 px-2 rounded-lg' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedResumeId(r.id)}
                      className="text-left min-w-0 flex-1"
                    >
                      <p className="text-sm font-medium text-slate-900 truncate">
                        v{r.version} · {r.original_name}
                      </p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        Score: {r.overall_score ?? '--'}/100 · {r.created_at?.slice(0, 10)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(r.id)}
                      aria-label={`Delete resume version ${r.version}`}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Detail & Analysis Panel */}
            <div className="lg:col-span-8 space-y-6">
              {detailLoading && <LoadingSkeleton rows={4} />}

              {detailData && (
                <>
                  {/* Rubric Score Card */}
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                      <div>
                        <h3 className="text-lg font-bold text-slate-900">
                          Resume Quality Analysis ({detailData.originalName})
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {detailData.analysis?.methodology_note}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-3xl font-bold text-blue-700 font-mono tabular-nums">
                          {detailData.analysis?.overall_score ?? 0}
                        </span>
                        <span className="text-sm text-slate-500 font-mono">/100</span>
                      </div>
                    </div>

                    {detailData.analysis?.breakdown && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                        {Object.entries(detailData.analysis.breakdown).map(([k, v]: [string, any]) => (
                          <div key={k} className="p-3 bg-slate-50 rounded-lg border border-slate-200/70">
                            <p className="text-xs text-slate-600 capitalize">{k.replace(/_/g, ' ')}</p>
                            <p className="text-base font-bold text-slate-900 font-mono tabular-nums mt-1">
                              {v.score}/{v.max}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Job-specific keyword coverage */}
                    <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <select
                        value={targetJobId}
                        onChange={(e) => setTargetJobId(e.target.value)}
                        aria-label="Select job for keyword coverage check"
                        className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Select a job to evaluate keyword coverage...</option>
                        {(jobsData?.jobs || []).map((j) => (
                          <option key={j.id} value={j.id}>
                            {j.title} ({j.company_name})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => analyzeMutation.mutate()}
                        disabled={analyzeMutation.isPending}
                        className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                      >
                        {analyzeMutation.isPending ? 'Evaluating...' : 'Check Keyword Coverage'}
                      </button>
                    </div>

                    {detailData.analysis?.keyword_coverage && (
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-sm space-y-1.5">
                        <p className="font-semibold text-slate-900">
                          Job Keyword Coverage:{' '}
                          <span className="font-mono text-blue-700">
                            {detailData.analysis.keyword_coverage.coverage_percent}%
                          </span>
                        </p>
                        <p className="text-xs text-teal-800">
                          Matched: {detailData.analysis.keyword_coverage.matched_keywords.join(', ') || 'None'}
                        </p>
                        <p className="text-xs text-amber-800">
                          Missing: {detailData.analysis.keyword_coverage.missing_keywords.join(', ') || 'None'}
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                      <div>
                        <h4 className="font-semibold text-slate-900 mb-2">Missing Sections</h4>
                        {detailData.analysis?.missing_sections?.length ? (
                          <ul className="list-disc list-inside text-slate-600 space-y-1 text-xs">
                            {detailData.analysis.missing_sections.map((m: string) => (
                              <li key={m}>{m}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-teal-700">All core resume sections detected.</p>
                        )}
                      </div>
                      <div>
                        <h4 className="font-semibold text-slate-900 mb-2">Suggested Improvements</h4>
                        <ul className="list-disc list-inside text-slate-600 space-y-1 text-xs">
                          {(detailData.analysis?.suggested_improvements || []).map((s: string, i: number) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Extracted Fields & Candidate Approval */}
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-semibold text-slate-900">
                          Review & Approve Extracted Skills
                        </h3>
                        <p className="text-xs text-slate-500">
                          Select only the skills you genuinely hold before syncing them to your profile.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => approveSkillsMutation.mutate()}
                        disabled={approveSkillsMutation.isPending}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve Selected Skills ({approvedSkills.length})</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {[
                        ...(detailData.parsed?.technical_skills || []),
                        ...(detailData.parsed?.soft_skills || []),
                      ].map((sk: string) => {
                        const active = approvedSkills.includes(sk);
                        return (
                          <button
                            key={sk}
                            type="button"
                            onClick={() => toggleSkill(sk)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                              active
                                ? 'bg-blue-700 text-white border-blue-700'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {sk}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200 text-xs text-slate-700">
                      <div>
                        <p className="font-semibold text-slate-900 mb-1">Parsed Contact & Education</p>
                        <p>Name: {detailData.parsed?.name || 'Not detected'}</p>
                        <p>Email: {detailData.parsed?.contact?.email || 'Not detected'}</p>
                        <p className="mt-1">
                          Education: {(detailData.parsed?.education || []).join(' · ') || 'Not detected'}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900 mb-1">Projects & Experience</p>
                        <p>Projects detected: {detailData.parsed?.projects?.length || 0}</p>
                        <p>Work experience entries: {detailData.parsed?.work_experience?.length || 0}</p>
                        <p>Internships detected: {detailData.parsed?.internships?.length || 0}</p>
                        <p>Certifications: {detailData.parsed?.certifications?.length || 0}</p>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete resume version?"
        message="This removes the stored file and parsed metadata from your account permanently."
        confirmLabel="Delete Resume"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
      />
    </WorkspaceLayout>
  );
}
