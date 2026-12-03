import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();

  const workspacePath =
    user?.role === 'admin'
      ? '/admin/dashboard'
      : user?.role === 'recruiter'
        ? '/recruiter/dashboard'
        : '/candidate/dashboard';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            CareerPilot AI
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <Link to="/features" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Features
            </Link>
            <Link to="/jobs" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Job Portal
            </Link>
            <Link to="/pricing" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Deployment Plans
            </Link>
            {!user && (
              <Link to="/login" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
                Sign In
              </Link>
            )}
          </nav>

          <div className="shrink-0">
            {user ? (
              <Link
                to={workspacePath}
                className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                Open Workspace
              </Link>
            ) : (
              <Link
                to="/register"
                className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                Get Started
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-white border-t border-slate-200 py-10 px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-sm text-slate-600">
          <div>
            <p className="font-semibold text-slate-900">CareerPilot AI</p>
            <p className="text-xs text-slate-500 mt-1">
              Intelligent Career Development and Job Recommendation Platform
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs">
            <Link to="/features" className="hover:text-slate-900">Features</Link>
            <Link to="/jobs" className="hover:text-slate-900">Jobs</Link>
            <Link to="/pricing" className="hover:text-slate-900">Plans</Link>
            <Link to="/privacy" className="hover:text-slate-900">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-slate-900">Terms of Use</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
