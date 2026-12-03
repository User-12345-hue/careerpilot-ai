import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SlidersHorizontal } from 'lucide-react';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/UI';
import { apiFetch } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';
import { MatchRecommendation } from '../../types/api';

export function MatchingPage() {
  const { notify } = useToast();
  const qc = useQueryClient();

  const [weights, setWeights] = useState({
    semantic_similarity: 0.4,
    required_skill_overlap: 0.35,
    experience_compatibility: 0.15,
    education_compatibility: 0.1,
  });
  const [minScore, setMinScore] = useState(0);
  const [workMode, setWorkMode] = useState('');
  const [page, setPage] = useState(1);

  const queryParams = new URLSearchParams({
    page: String(page),
    limit: '8',
    minScore: String(minScore),
  });
  if (workMode) queryParams.set('workMode', workMode);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['matching-recommendations', queryParams.toString()],
    queryFn: () =>
      apiFetch<{ recommendations: MatchRecommendation[]; pagination: any }>(
        `/matching/recommendations?${queryParams.toString()}`,
      ),
  });

  const runMatchMutation = useMutation({
    mutationFn: () =>
      apiFetch<any>('/matching/analyze', {
        method: 'POST',
        body: JSON.stringify({ weights }),
      }),
    onSuccess: (res) => {
      notify(`Computed AI similarity scores for ${res.matches?.length || 0} jobs (${res.modelVersion}).`, 'success');
      qc.invalidateQueries({ queryKey: ['matching-recommendations'] });
      qc.invalidateQueries({ queryKey: ['candidate-dashboard'] });
    },
    onError: (err: any) => notify(err.message || 'Matching engine error', 'error'),
  });

  const weightSum = Math.round(
    (weights.semantic_similarity +
      weights.required_skill_overlap +
      weights.experience_compatibility +
      weights.education_compatibility) *
      100,
  );

  return (
    <WorkspaceLayout
      title="AI Job Matching Studio"
      breadcrumb="Candidate / AI Job Matching"
      action={
        <button
          type="button"
          onClick={() => runMatchMutation.mutate()}
          disabled={runMatchMutation.isPending}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          {runMatchMutation.isPending ? 'Computing Matches...' : 'Run AI Matching'}
        </button>
      }
    >
      <div className="space-y-6">
        {/* Configurable Scoring Weights */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-blue-700" />
              <h2 className="text-sm font-semibold text-slate-900">Configurable Scoring Formula</h2>
            </div>
            <span className="text-xs font-mono text-slate-600 tabular-nums">
              Total weight: {weightSum}% (normalized automatically)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { key: 'semantic_similarity', label: 'Semantic Similarity' },
              { key: 'required_skill_overlap', label: 'Required Skill Overlap' },
              { key: 'experience_compatibility', label: 'Experience Fit' },
              { key: 'education_compatibility', label: 'Qualification Fit' },
            ].map((item) => {
              const val = weights[item.key as keyof typeof weights];
              return (
                <div key={item.key} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-700">{item.label}</span>
                    <span className="font-mono font-semibold tabular-nums">{Math.round(val * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={val}
                    onChange={(e) =>
                      setWeights((prev) => ({ ...prev, [item.key]: Number(e.target.value) }))
                    }
                    className="w-full accent-blue-700"
                  />
                </div>
              );
            })}
          </div>

          <p className="text-xs text-slate-500">
            Note: Match score measures textual profile-to-job similarity and explicit skill overlap—not a hiring probability.
          </p>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {[
              { val: '', label: 'All Work Modes' },
              { val: 'remote', label: 'Remote' },
              { val: 'hybrid', label: 'Hybrid' },
              { val: 'onsite', label: 'Onsite' },
            ].map((t) => (
              <button
                key={t.val}
                type="button"
                onClick={() => {
                  setWorkMode(t.val);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                  workMode === t.val ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-700">
            <label htmlFor="min-match-score">Minimum match score:</label>
            <select
              id="min-match-score"
              value={minScore}
              onChange={(e) => {
                setMinScore(Number(e.target.value));
                setPage(1);
              }}
              className="px-2.5 py-1.5 border border-slate-300 rounded-md bg-white font-mono"
            >
              <option value={0}>0%+</option>
              <option value={40}>40%+</option>
              <option value={60}>60%+</option>
              <option value={75}>75%+</option>
            </select>
          </div>
        </div>

        {isLoading && <LoadingSkeleton rows={4} />}
        {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}

        {data && data.recommendations.length === 0 && (
          <EmptyState
            title="No job recommendations generated yet"
            description="Upload a resume or add skills to your profile, then click 'Run AI Matching' to rank published roles."
            action={
              <button
                type="button"
                onClick={() => runMatchMutation.mutate()}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg"
              >
                Run AI Matching Now
              </button>
            }
          />
        )}

        {data && data.recommendations.length > 0 && (
          <div className="space-y-4">
            {data.recommendations.map((rec) => (
              <div key={rec.jobId} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500">
                      {rec.companyName} · {rec.location} · {rec.workMode} ·{' '}
                      {rec.isDemo ? 'Demo Listing' : 'Verified'}
                    </p>
                    <Link
                      to={`/candidate/jobs/${rec.jobId}`}
                      className="text-lg font-bold text-slate-900 hover:text-blue-700 mt-1 block"
                    >
                      {rec.title}
                    </Link>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <span className="text-2xl font-bold text-blue-700 font-mono tabular-nums">
                      {rec.matchScore}%
                    </span>
                    <p className="text-xs text-slate-500 font-mono">{rec.modelVersion}</p>
                  </div>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed">{rec.explanation}</p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  <div className="p-2.5 bg-slate-50 rounded-lg text-xs">
                    <span className="text-slate-500 block">Semantic</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {rec.components.semantic_similarity}%
                    </span>
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded-lg text-xs">
                    <span className="text-slate-500 block">Skill Overlap</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {rec.components.required_skill_overlap}%
                    </span>
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded-lg text-xs">
                    <span className="text-slate-500 block">Experience</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {rec.components.experience_compatibility}%
                    </span>
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded-lg text-xs">
                    <span className="text-slate-500 block">Education</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {rec.components.education_compatibility}%
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
                  <p className="text-teal-800">
                    <strong>Matching skills:</strong> {rec.matchingSkills.join(', ') || 'None detected'}
                  </p>
                  <p className="text-amber-800">
                    <strong>Missing required:</strong> {rec.missingRequiredSkills.join(', ') || 'None'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </WorkspaceLayout>
  );
}
