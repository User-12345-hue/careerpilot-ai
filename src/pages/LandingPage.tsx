import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Briefcase, CheckCircle2, FileText, GitBranch, ShieldCheck } from 'lucide-react';
import { PublicLayout } from '../layouts/PublicLayout';
import { apiFetch } from '../services/apiClient';
import { JobListing } from '../types/api';

export function LandingPage() {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [matchImgFailed, setMatchImgFailed] = useState(false);

  const { data } = useQuery({
    queryKey: ['public-featured-jobs'],
    queryFn: () => apiFetch<{ jobs: JobListing[] }>('/jobs?limit=3'),
  });

  const featuredJobs = data?.jobs || [];

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-blue-700 tracking-wide mb-3">
              Full-Stack Career Intelligence Platform
            </p>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] max-w-2xl">
              Match skills to real roles with transparent AI scoring
            </h1>
            <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-xl">
              Upload your PDF or DOCX resume, inspect rule-based quality feedback, compute weighted semantic job matches in Python, close skill gaps with structured roadmaps, and track every application in one workspace.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
              >
                <span>Create Free Account</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/jobs"
                className="inline-flex items-center px-5 py-3 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Browse Job Listings
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[320px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_careerpilot_workspace_1796286744639.jpg"
                  alt="Software engineer reviewing technical career plan at bright modern studio desk"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-100 to-blue-50">
                  <Briefcase className="w-10 h-10 text-blue-700 mb-3" />
                  <p className="font-semibold text-slate-900">CareerPilot AI Engineering Workspace</p>
                  <p className="text-sm text-slate-600 mt-1">Resume parsing, semantic matching, and hiring pipelines</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Mechanism-to-Outcome Architecture Strip */}
      <section className="max-w-7xl mx-auto px-6 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
              {!matchImgFailed ? (
                <img
                  src="/src/assets/images/feature_ai_matching_1796286744510.jpg"
                  alt="Semantic skill graph and weighted matching pathways"
                  referrerPolicy="no-referrer"
                  onError={() => setMatchImgFailed(true)}
                  className="w-full h-auto object-cover"
                />
              ) : (
                <div className="p-10 text-center bg-slate-50">
                  <GitBranch className="w-8 h-8 text-teal-700 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-800">Weighted Semantic Matching Pipeline</p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Transparent pipelines built for measurable career decisions
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every recommendation shows its exact components and limitations—never black-box guesses or fabricated scores.
            </p>
            <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
              <div className="py-4 flex items-start gap-4">
                <FileText className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">01. Structured Resume Extraction & Rubric</h3>
                  <p className="text-sm text-slate-600 mt-1">
                    Extracts contact info, education, skills, projects, and experience from PDF/DOCX uploads and scores completeness on a documented 100-point rubric.
                  </p>
                </div>
              </div>
              <div className="py-4 flex items-start gap-4">
                <GitBranch className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">02. Configurable Python Job Matching (40 / 35 / 15 / 10)</h3>
                  <p className="text-sm text-slate-600 mt-1">
                    Combines semantic text similarity, required skill overlap, experience fit, and qualification compatibility with clear matched and missing skills.
                  </p>
                </div>
              </div>
              <div className="py-4 flex items-start gap-4">
                <ShieldCheck className="w-5 h-5 text-slate-800 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">03. Role-Isolated Candidate, Recruiter & Admin Consoles</h3>
                  <p className="text-sm text-slate-600 mt-1">
                    Argon2id password hashing, rotating refresh tokens, server-enforced ownership checks, and full audit logging across all three roles.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Database Jobs Preview */}
      <section className="bg-white border-t border-slate-200 py-16 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">Open Roles in the Portal</h2>
              <p className="text-sm text-slate-600 mt-1">
                Seeded demo vacancies and verified employer listings stored directly in the platform database.
              </p>
            </div>
            <Link
              to="/jobs"
              className="text-sm font-medium text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>View all listings</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {featuredJobs.map((job) => (
              <Link
                key={job.id}
                to={`/jobs/${job.id}`}
                className="block bg-white border border-slate-200 rounded-xl p-6 hover:border-blue-400 transition-colors"
              >
                <p className="text-xs text-slate-500">
                  {job.company_name} · {job.isDemo ? 'Demo Listing' : 'Verified Employer'}
                </p>
                <h3 className="text-base font-semibold text-slate-900 mt-2">{job.title}</h3>
                <p className="text-xs text-slate-600 mt-1 capitalize">
                  {job.location} · {job.work_mode} · {job.employment_type.replace('_', ' ')}
                </p>
                <p className="text-sm text-slate-600 mt-3 line-clamp-2">{job.description}</p>
                <p className="text-xs text-slate-500 mt-4 truncate">
                  Required: {job.requiredSkills.slice(0, 4).join(' · ')}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Final Conversion */}
      <section className="max-w-7xl mx-auto px-6 py-16">
        <div className="bg-slate-900 text-white rounded-xl p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="max-w-xl">
            <h2 className="text-2xl font-bold">Start evaluating your career readiness</h2>
            <p className="text-sm text-slate-300 mt-2 leading-relaxed">
              Register as a Candidate to analyze resumes and match jobs, or sign up as a Recruiter to publish roles and review applicants.
            </p>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-teal-400" /> Argon2id Auth</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-teal-400" /> Python NLP Pipeline</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-teal-400" /> Power BI CSV Exports</span>
            </div>
          </div>
          <Link
            to="/register"
            className="px-5 py-3 text-sm font-semibold bg-white text-slate-900 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Create Account
          </Link>
        </div>
      </section>
    </PublicLayout>
  );
}
