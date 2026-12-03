import { Link } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';

export function FeaturesPage() {
  const modules = [
    {
      num: '01',
      title: 'Resume Extraction & Documented Rubric',
      desc: 'Parses PDF, DOCX, and plain-text resumes in Python to extract contact details, education, technical and soft skills, projects, internships, and certifications. Candidates review and explicitly approve extracted skills before syncing to their profile.',
    },
    {
      num: '02',
      title: 'Configurable Semantic Job Matching',
      desc: 'Computes profile-to-job similarity using a documented 4-part weighted formula: Semantic Similarity (40%), Required Skill Overlap (35%), Experience Compatibility (15%), and Education Compatibility (10%). Displays limitations openly.',
    },
    {
      num: '03',
      title: 'Skill-Gap Reports & Learning Roadmaps',
      desc: 'Compares verified candidate skills against target job requirements to highlight existing, partial, missing required, and missing preferred skills, then generates ordered practice modules with trackable completion percentages.',
    },
    {
      num: '04',
      title: 'Interview Coaching & Rubric Evaluation',
      desc: 'Generates role-specific Technical, HR, and System Design questions. Answers are evaluated across Relevance, Technical Accuracy, Clarity, and Completeness with clear practice-guidance disclaimers.',
    },
    {
      num: '05',
      title: 'AI Career Assistant (Gemini Server Adapter)',
      desc: 'Answers career, resume, and application strategy questions grounded strictly in the candidate’s authorized platform records, with rate limits and graceful fallback when AI keys are unconfigured.',
    },
    {
      num: '06',
      title: 'Recruiter Pipelines & Admin Governance',
      desc: 'Recruiters manage company profiles, job listings, and authorized applicant shortlisting. Administrators oversee user status, job moderation, AI benchmark evaluation, and immutable audit logs.',
    },
  ];

  return (
    <PublicLayout>
      <div className="max-w-5xl mx-auto px-6 py-16">
        <p className="text-xs font-medium text-blue-700 mb-2">Platform Architecture & Capabilities</p>
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
          Built as a complete full-stack engineering system
        </h1>
        <p className="mt-4 text-base text-slate-600 max-w-2xl leading-relaxed">
          CareerPilot AI pairs a React 19 TypeScript workspace with a hardened Express REST API, relational SQL database, and a dedicated Python 3.11 NLP/ML microservice.
        </p>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6">
          {modules.map((m) => (
            <div key={m.num} className="bg-white border border-slate-200 rounded-xl p-6">
              <p className="text-xs font-mono text-blue-700 tabular-nums">{m.num}</p>
              <h2 className="text-lg font-semibold text-slate-900 mt-1">{m.title}</h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">{m.desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-12 bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Ready to test the full workflow?</h3>
            <p className="text-sm text-slate-600 mt-1">Create a Candidate or Recruiter account in seconds.</p>
          </div>
          <Link
            to="/register"
            className="px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap"
          >
            Get Started
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}
