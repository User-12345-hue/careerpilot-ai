import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Briefcase,
  Compass,
  FileText,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  Settings,
  ShieldCheck,
  Target,
  UserCheck,
  Users,
  X,
  Building2,
  ClipboardList,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CANDIDATE_NAV: NavItem[] = [
  { to: '/candidate/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/candidate/resumes', label: 'Resumes & Analysis', icon: FileText },
  { to: '/candidate/jobs', label: 'Discover Jobs', icon: Briefcase },
  { to: '/candidate/matching', label: 'AI Job Matches', icon: Target },
  { to: '/candidate/skill-gap', label: 'Skill Gaps & Roadmaps', icon: GitBranch },
  { to: '/candidate/applications', label: 'Applications', icon: ClipboardList },
  { to: '/candidate/interviews', label: 'Interview Prep', icon: Mic },
  { to: '/candidate/assistant', label: 'AI Career Coach', icon: MessageSquare },
  { to: '/candidate/profile', label: 'Candidate Profile', icon: UserCheck },
];

const RECRUITER_NAV: NavItem[] = [
  { to: '/recruiter/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/recruiter/jobs', label: 'Job Listings', icon: Briefcase },
  { to: '/recruiter/candidates', label: 'Search Candidates', icon: Users },
  { to: '/recruiter/company', label: 'Company Profile', icon: Building2 },
];

const ADMIN_NAV: NavItem[] = [
  { to: '/admin/dashboard', label: 'Platform Overview', icon: BarChart3 },
  { to: '/admin/users', label: 'User Accounts', icon: Users },
  { to: '/admin/jobs', label: 'Job Moderation', icon: Briefcase },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ShieldCheck },
  { to: '/admin/settings', label: 'Platform Settings', icon: Settings },
];

export function WorkspaceLayout({
  title,
  breadcrumb,
  action,
  children,
}: {
  title: string;
  breadcrumb: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems =
    user?.role === 'admin'
      ? ADMIN_NAV
      : user?.role === 'recruiter'
        ? RECRUITER_NAV
        : CANDIDATE_NAV;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-slate-200 flex items-center justify-between">
        <Link to="/" className="text-base font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <Compass className="w-5 h-5 text-blue-700" />
          <span>CareerPilot AI</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-slate-500 hover:text-slate-900"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Workspace navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-2">
        <div className="px-2 py-1">
          <p className="text-sm font-medium text-slate-900 truncate">{user?.fullName}</p>
          <p className="text-xs text-slate-500 truncate capitalize">{user?.role} account</p>
        </div>
        <Link
          to="/settings"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        >
          <Settings className="w-4 h-4" />
          <span>Settings</span>
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-red-700 hover:bg-red-50 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Clean crisp white workspace sidebar (desktop) */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over navigation */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-68 max-w-full bg-white h-full border-r border-slate-200 z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 truncate">{breadcrumb}</p>
              <h1 className="text-lg font-semibold text-slate-900 truncate">{title}</h1>
            </div>
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
