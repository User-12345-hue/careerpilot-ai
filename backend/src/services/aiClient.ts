import { env } from '../config/env.ts';

export class AIServiceUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AIServiceUnavailableError';
  }
}

async function callPythonAI<T>(path: string, method: 'GET' | 'POST', body?: unknown): Promise<T> {
  const url = `${env.AI_SERVICE_URL}${path}`;
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    const text = await res.text();
    let parsed: any = {};
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { error: text };
    }
    if (!res.ok) {
      throw new Error(parsed.error || parsed.detail || `AI service returned status ${res.status}`);
    }
    return parsed as T;
  } catch (err: any) {
    if (err instanceof TypeError || err?.name === 'TimeoutError' || err?.code === 'ECONNREFUSED') {
      throw new AIServiceUnavailableError(
        'Python AI microservice is currently unavailable. Non-AI platform features remain operational.',
      );
    }
    throw err;
  }
}

export const aiClient = {
  health: () => callPythonAI<{ status: string; engine: string; model_version: string }>('/health', 'GET'),
  parseResume: (payload: { raw_text?: string; file_base64?: string; file_type?: string; filename?: string }) =>
    callPythonAI<{ parsed: any; model_version: string }>('/parse-resume', 'POST', payload),
  analyzeResume: (payload: { parsed?: any; raw_text?: string; target_keywords?: string[] }) =>
    callPythonAI<{ analysis: any; parsed: any; model_version: string }>('/analyze-resume', 'POST', payload),
  matchJobs: (payload: { candidate: any; jobs: any[]; weights?: Record<string, number> }) =>
    callPythonAI<{ matches: any[]; model_version: string }>('/match-jobs', 'POST', payload),
  skillGap: (payload: {
    candidate_skills: string[];
    required_skills: string[];
    preferred_skills?: string[];
    target_role: string;
  }) => callPythonAI<any>('/skill-gap', 'POST', payload),
  evaluateInterview: (payload: {
    question_text: string;
    category: string;
    expected_concepts: string[];
    answer_text: string;
  }) => callPythonAI<any>('/evaluate-interview', 'POST', payload),
  evaluateBenchmark: () => callPythonAI<any>('/evaluate-benchmark', 'GET'),
};
