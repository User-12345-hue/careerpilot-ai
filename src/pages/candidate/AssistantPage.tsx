import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { WorkspaceLayout } from '../../layouts/WorkspaceLayout';
import { ErrorBanner, LoadingSkeleton } from '../../components/UI';
import { apiFetch } from '../../services/apiClient';

export function AssistantPage() {
  const qc = useQueryClient();
  const [selectedSessionId, setSelectedSessionId] = useState<string | undefined>(undefined);
  const [input, setInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['assistant-history'],
    queryFn: () => apiFetch<{ sessions: any[] }>('/assistant/history'),
  });

  const sendMutation = useMutation({
    mutationFn: (message: string) =>
      apiFetch<{ sessionId: string; reply: string; provider: string }>('/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({ sessionId: selectedSessionId, message }),
      }),
    onSuccess: (res) => {
      setSelectedSessionId(res.sessionId);
      setInput('');
      setErrorMsg('');
      qc.invalidateQueries({ queryKey: ['assistant-history'] });
    },
    onError: (err: any) => {
      setErrorMsg(err.message || 'Career assistant unavailable');
    },
  });

  const sessions = data?.sessions || [];
  const activeSession = sessions.find((s) => s.id === selectedSessionId) || sessions[0] || null;

  const quickPrompts = [
    'Review my active resume rubric gaps and prioritize top 3 improvements.',
    'Based on my verified skills and top job matches, what project should I build next?',
    'Help me structure a 60-second introduction for a graduate software engineering interview.',
  ];

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || sendMutation.isPending) return;
    sendMutation.mutate(input.trim());
  };

  return (
    <WorkspaceLayout
      title="AI Career Assistant"
      breadcrumb="Candidate / Career Assistant"
      action={
        <button
          type="button"
          onClick={() => setSelectedSessionId(undefined)}
          className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
        >
          New Conversation
        </button>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 self-start">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Chat History</h2>
          {isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : sessions.length === 0 ? (
            <p className="text-xs text-slate-500">No conversations started yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {sessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedSessionId(s.id)}
                  className={`w-full text-left py-2.5 px-2 rounded-lg text-xs ${
                    activeSession?.id === s.id ? 'bg-blue-50 text-blue-900 font-medium' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <p className="truncate">{s.title}</p>
                  <p className="text-slate-400 font-mono mt-0.5">{s.updated_at?.slice(0, 16)}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[520px]">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Context-Grounded Career Coaching</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Grounded in your real profile, resume analysis, job matches, and applications—never fabricates qualifications.
            </p>
          </div>

          <div className="flex-1 p-6 space-y-4 overflow-y-auto">
            {errorMsg && <ErrorBanner message={errorMsg} />}

            {(!activeSession || activeSession.messages?.length === 0) && (
              <div className="space-y-4 py-6">
                <p className="text-sm text-slate-600">
                  Ask about resume refinement, skill-gap strategy, project ideas, or interview preparation:
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {quickPrompts.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => sendMutation.mutate(p)}
                      className="text-left p-3 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:border-blue-400"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeSession?.messages?.map((m: any) => (
              <div
                key={m.id}
                className={`p-4 rounded-xl text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-blue-700 text-white ml-8'
                    : 'bg-slate-50 border border-slate-200 text-slate-800 mr-8'
                }`}
              >
                <p className="text-[11px] opacity-75 mb-1 font-medium">
                  {m.role === 'user' ? 'You' : `CareerPilot Coach (${m.provider || 'Gemini'})`}
                </p>
                {m.content}
              </div>
            ))}

            {sendMutation.isPending && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 mr-8">
                Generating grounded career guidance...
              </div>
            )}
          </div>

          <form onSubmit={handleSend} className="p-4 border-t border-slate-200 flex items-center gap-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your resume, matching jobs, or interview plan..."
              className="flex-1 px-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={sendMutation.isPending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </form>
        </div>
      </div>
    </WorkspaceLayout>
  );
}
