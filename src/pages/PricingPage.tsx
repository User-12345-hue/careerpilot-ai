import { Link } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';

export function PricingPage() {
  const tiers = [
    {
      name: 'For Candidates & Students',
      cadence: 'Free · Open Academic Tier',
      summary: 'Full access to resume parsing, weighted job matching, skill-gap roadmaps, and mock interviews.',
      limits: [
        'Up to 5 MB PDF/DOCX resume uploads with version history',
        'Real-time Python semantic matching & skill-gap analysis',
        'Application pipeline tracker & CSV export',
        'Server-side Gemini career coach (when API key is configured)',
      ],
      ctaLabel: 'Register as Candidate',
      ctaTo: '/register',
    },
    {
      name: 'For Hiring & Placement Teams',
      cadence: 'Self-Hosted · Organization Tier',
      summary: 'Dedicated recruiter console for campus placement cells and engineering hiring teams.',
      limits: [
        'Company profile & unlimited published job listings',
        'Authorized applicant pipeline & shortlisting controls',
        'Candidate skill directory search & funnel analytics',
        'Aggregated CSV exports ready for Power BI reporting',
      ],
      ctaLabel: 'Register as Recruiter',
      ctaTo: '/register',
    },
    {
      name: 'For Enterprise & University Labs',
      cadence: 'Docker Compose · Full Monorepo',
      summary: 'Deploy isolated PostgreSQL, Redis, FastAPI Sentence Transformers, and Node.js services.',
      limits: [
        'PostgreSQL 16 + Prisma migrations + Redis caching',
        'Configurable Sentence Transformers model selection',
        'Role-based admin governance & immutable audit logs',
        'Automated CI/CD with Vitest, Supertest, and Pytest',
      ],
      ctaLabel: 'View Features & Docs',
      ctaTo: '/features',
    },
  ];

  return (
    <PublicLayout>
      <div className="max-w-6xl mx-auto px-6 py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-blue-700 mb-2">Deployment Tiers</p>
          <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
            Ready for academic evaluation and self-hosted production
          </h1>
          <p className="mt-3 text-base text-slate-600 leading-relaxed">
            CareerPilot AI does not charge mock subscriptions. Choose the account role or self-hosted Docker configuration suited to your workflow.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
          {tiers.map((tier) => (
            <div key={tier.name} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
              <p className="text-xs font-medium text-teal-700">{tier.cadence}</p>
              <h2 className="text-lg font-bold text-slate-900 mt-1">{tier.name}</h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">{tier.summary}</p>
              <ul className="mt-5 pt-5 border-t border-slate-200 space-y-2.5 text-sm text-slate-700 flex-1">
                {tier.limits.map((lim) => (
                  <li key={lim} className="flex items-start gap-2">
                    <span className="text-blue-700 font-bold">·</span>
                    <span>{lim}</span>
                  </li>
                ))}
              </ul>
              <Link
                to={tier.ctaTo}
                className="mt-6 block text-center px-4 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors"
              >
                {tier.ctaLabel}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </PublicLayout>
  );
}
