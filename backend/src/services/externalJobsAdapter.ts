import { env } from '../config/env.ts';

export interface ExternalJobResult {
  externalId: string;
  title: string;
  companyName: string;
  location: string;
  workMode: 'remote' | 'hybrid' | 'onsite';
  description: string;
  sourceName: string;
  sourceUrl: string;
  isDemo: boolean;
}

/**
 * Authorized External Job API Adapter.
 * Uses configured external job API key if present; otherwise reports unconfigured
 * status honestly without scraping third-party sites or fabricating live listings.
 */
export async function fetchAuthorizedExternalJobs(query: string): Promise<{
  configured: boolean;
  provider: string;
  listings: ExternalJobResult[];
  notice: string;
}> {
  if (!env.EXTERNAL_JOBS_API_KEY || !env.EXTERNAL_JOBS_API_URL) {
    return {
      configured: false,
      provider: 'none',
      listings: [],
      notice:
        'External job feed API key is not configured. Showing verified recruiter listings and clearly labelled demo listings.',
    };
  }

  try {
    const targetUrl = new URL(env.EXTERNAL_JOBS_API_URL);
    targetUrl.searchParams.set('q', query);
    const res = await fetch(targetUrl.toString(), {
      headers: {
        Authorization: `Bearer ${env.EXTERNAL_JOBS_API_KEY}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      throw new Error(`External jobs API responded with ${res.status}`);
    }
    const data = (await res.json()) as any;
    const rawItems: any[] = Array.isArray(data?.results) ? data.results : [];
    const listings: ExternalJobResult[] = rawItems.slice(0, 10).map((item, idx) => ({
      externalId: String(item.id || idx),
      title: String(item.title || 'Untitled Position'),
      companyName: String(item.company || 'External Employer'),
      location: String(item.location || 'Remote'),
      workMode: item.remote ? 'remote' : 'hybrid',
      description: String(item.description || ''),
      sourceName: String(item.source || 'Authorized External API'),
      sourceUrl: String(item.url || ''),
      isDemo: false,
    }));

    return {
      configured: true,
      provider: targetUrl.hostname,
      listings,
      notice: `Loaded ${listings.length} live external listings from ${targetUrl.hostname}.`,
    };
  } catch (err: any) {
    return {
      configured: true,
      provider: 'external',
      listings: [],
      notice: `External jobs API temporarily unreachable: ${err?.message || 'network error'}`,
    };
  }
}
