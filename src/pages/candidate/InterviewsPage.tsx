import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/UI';
import { apiFetch } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';

export function InterviewsPage() {
  const { notify } = useToast();
  const qc = useQueryClient();

  const [roleTitle, setRoleTitle] = useState('Full-Stack Software Engineer');
  const [experienceLevel, setExperienceLevel] = useState<'Entry-Level / Graduate' | 'Mid-Level (2-4 yrs)' | 'Senior (5+ yrs)'>('Entry-Level / Graduate');
  const [category, setCategory] = useState<'Mixed' | 'Technical' | 'HR & Behavioral' | 'System Design'>('Mixed');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [answersDraft, setAnswersDraft] = useState<Record<string, string>>({});

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['interview-history'],
    queryFn: () => apiFetch<{ history: any[] }>('/interviews/history'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<any>('/interviews', {
        method: 'POST',
        body: JSON.stringify({ roleTitle, experienceLevel, category, questionCount: 4 }),
      }),
    onSuccess: (res) => {
      notify('Mock interview session generated.', 'success');
      setActiveSessionId(res.session.id);
      qc.invalidateQueries({ queryKey: ['interview-history'] });
    },
    onError: (err: any) => notify(err.message || 'Could not start session', 'error'),
  });

  const submitAnswerMutation = useMutation({
    mutationFn: ({ sessionId, questionId, answerText }: { sessionId: string; questionId: string; answerText: string }) =>
      apiFetch<any>(`/interviews/${sessionId}/answers`, {
        method: 'POST',
        body: JSON.stringify({ questionId, answerText }),
      }),
    onSuccess: () => {
      notify('Answer evaluated on rubric.', 'success');
      qc.invalidateQueries({ queryKey: ['interview-history'] });
      qc.invalidateQueries({ queryKey: ['candidate-dashboard'] });
    },
    onError: (err: any) => notify(err.message || 'Evaluation failed', 'error'),
  });

  const sessions = data?.history || [];
  const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[0] || null;

  return (
    <WorkspaceLayout title="Interview Preparation" breadcrumb="Candidate / Interviews">
      <div className="space-y-8">
        {/* Session Builder */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Start Mock Interview Session</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Practice role-specific questions. Evaluations provide structured practice guidance only—not an official employer decision.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target Role</label>
              <input
                type="text"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Experience Level</label>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as any)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Entry-Level / Graduate">Entry-Level / Graduate</option>
                <option value="Mid-Level (2-4 yrs)">Mid-Level (2-4 yrs)</option>
                <option value="Senior (5+ yrs)">Senior (5+ yrs)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Question Focus</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Mixed">Mixed (Tech + HR + Design)</option>
                <option value="Technical">Technical</option>
                <option value="HR & Behavioral">HR & Behavioral</option>
                <option value="System Design">System Design</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => createMutation.mutate()}
              disabled={createMutation.isPending || roleTitle.trim().length < 2}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50"
            >
              {createMutation.isPending ? 'Generating...' : 'Start New Session'}
            </button>
          </div>
        </div>

        {isLoading && <LoadingSkeleton rows={4} />}
        {error && <ErrorBanner message={(error as Error).message} onRetry={() => refetch()} />}

        {!isLoading && sessions.length === 0 && (
          <EmptyState
            title="No mock interview sessions yet"
            description="Generate a targeted practice session above to receive rubric feedback on Relevance, Technical Accuracy, Clarity, and Completeness."
          />
        )}

        {activeSession && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* History List */}
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 self-start">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Interview History</h3>
              <div className="divide-y divide-slate-100">
                {sessions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveSessionId(s.id)}
                    className={`w-full text-left py-3 px-2 rounded-lg transition-colors ${
                      s.id === activeSession.id ? 'bg-blue-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-sm font-medium text-slate-900 truncate">{s.roleTitle}</p>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                      {s.category} · Avg: {s.overallScore !== null ? `${s.overallScore}/100` : 'In progress'}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Active Session Questions */}
            <div className="lg:col-span-8 space-y-5">
              {activeSession.questions.map((q: any) => {
                const existingAnswer = activeSession.answers.find((a: any) => a.questionId === q.id);
                const draft = answersDraft[q.id] ?? '';

                return (
                  <div key={q.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div>
                      <p className="text-xs font-medium text-blue-700">
                        Question {q.orderIndex} · {q.category} · {q.difficulty}
                      </p>
                      <h4 className="text-base font-semibold text-slate-900 mt-1">{q.questionText}</h4>
                      <p className="text-xs text-slate-500 mt-2">
                        Answer guidance: {q.sampleGuidance}
                      </p>
                    </div>

                    {existingAnswer ? (
                      <div className="space-y-3 pt-3 border-t border-slate-200">
                        <div className="p-3 bg-slate-50 rounded-lg text-sm text-slate-800">
                          <p className="text-xs font-semibold text-slate-500 mb-1">Your Submitted Response</p>
                          <p>{existingAnswer.answerText}</p>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                          <div className="p-2.5 bg-blue-50 rounded-lg">
                            <span className="text-slate-600 block">Overall</span>
                            <span className="font-mono font-bold text-blue-800 tabular-nums">
                              {existingAnswer.evaluation.overall_score}%
                            </span>
                          </div>
                          <div className="p-2.5 bg-slate-50 rounded-lg">
                            <span className="text-slate-600 block">Relevance</span>
                            <span className="font-mono font-semibold tabular-nums">
                              {existingAnswer.evaluation.relevance_score}%
                            </span>
                          </div>
                          <div className="p-2.5 bg-slate-50 rounded-lg">
                            <span className="text-slate-600 block">Accuracy</span>
                            <span className="font-mono font-semibold tabular-nums">
                              {existingAnswer.evaluation.technical_accuracy_score}%
                            </span>
                          </div>
                          <div className="p-2.5 bg-slate-50 rounded-lg">
                            <span className="text-slate-600 block">Clarity</span>
                            <span className="font-mono font-semibold tabular-nums">
                              {existingAnswer.evaluation.clarity_score}%
                            </span>
                          </div>
                          <div className="p-2.5 bg-slate-50 rounded-lg">
                            <span className="text-slate-600 block">Completeness</span>
                            <span className="font-mono font-semibold tabular-nums">
                              {existingAnswer.evaluation.completeness_score}%
                            </span>
                          </div>
                        </div>

                        <div className="text-xs text-slate-700 space-y-1">
                          <p className="font-semibold text-slate-900">Improvement Suggestions</p>
                          <ul className="list-disc list-inside space-y-0.5">
                            {existingAnswer.evaluation.suggestions.map((sug: string, i: number) => (
                              <li key={i}>{sug}</li>
                            ))}
                          </ul>
                          <p className="text-slate-400 pt-1">{existingAnswer.evaluation.disclaimer}</p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3 pt-2">
                        <textarea
                          rows={4}
                          value={draft}
                          onChange={(e) => setAnswersDraft((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          placeholder="Write your structured answer here (aim for 60-180 words with concrete examples)..."
                          className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={submitAnswerMutation.isPending || draft.trim().length < 5}
                            onClick={() =>
                              submitAnswerMutation.mutate({
                                sessionId: activeSession.id,
                                questionId: q.id,
                                answerText: draft,
                              })
                            }
                            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
                          >
                            {submitAnswerMutation.isPending ? 'Evaluating...' : 'Submit for Rubric Feedback'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </WorkspaceLayout>
  );
}
