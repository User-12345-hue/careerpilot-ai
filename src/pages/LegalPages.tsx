import { Link } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';

export function PrivacyPage() {
  return (
    <PublicLayout>
      <div className="max-w-3xl mx-auto px-6 py-16 space-y-6">
        <h1 className="text-3xl font-bold text-slate-900">Privacy Policy</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          CareerPilot AI stores candidate profiles, uploaded resumes, application histories, and interview practice records solely to power authorized platform workflows.
        </p>
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-sm text-slate-700 leading-relaxed">
          <h2 className="text-base font-semibold text-slate-900">Data Isolation & Access Control</h2>
          <p>
            Resumes are stored in confined server directories and are accessible only to the owning candidate, recruiters for jobs to which the candidate explicitly applied, and platform administrators during moderation.
          </p>
          <h2 className="text-base font-semibold text-slate-900">Aggregated Analytics</h2>
          <p>
            Platform-wide CSV exports exclude personal candidate identifiers, emails, phone numbers, and raw resume files.
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}

export function TermsPage() {
  return (
    <PublicLayout>
      <div className="max-w-3xl mx-auto px-6 py-16 space-y-6">
        <h1 className="text-3xl font-bold text-slate-900">Terms & Conditions</h1>
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-sm text-slate-700 leading-relaxed">
          <h2 className="text-base font-semibold text-slate-900">AI Guidance Disclaimer</h2>
          <p>
            Resume quality scores, semantic job match percentages, skill-gap roadmaps, and mock interview evaluations are informational engineering tools. They do not guarantee hiring outcomes or represent an official employer assessment.
          </p>
          <h2 className="text-base font-semibold text-slate-900">Demo vs Verified Listings</h2>
          <p>
            Seeded demonstration vacancies are explicitly marked as Demo Listings and exist solely for evaluating matching algorithms when external job feeds are not connected.
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}

export function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="max-w-xl mx-auto px-6 py-24 text-center">
        <p className="text-sm font-mono text-blue-700">404</p>
        <h1 className="text-3xl font-bold text-slate-900 mt-2">Page not found</h1>
        <p className="text-sm text-slate-600 mt-2">
          The requested CareerPilot AI route does not exist or has moved.
        </p>
        <Link
          to="/"
          className="inline-block mt-6 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
        >
          Return Home
        </Link>
      </div>
    </PublicLayout>
  );
}
