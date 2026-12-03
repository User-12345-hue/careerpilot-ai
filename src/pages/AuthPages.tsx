import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { PublicLayout } from '../layouts/PublicLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../services/apiClient';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  fullName: z.string().min(2, 'Full name is required'),
  email: z.string().email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Minimum 8 characters')
    .regex(/[A-Z]/, 'Include at least 1 uppercase letter')
    .regex(/[0-9]/, 'Include at least 1 number'),
  role: z.enum(['candidate', 'recruiter']),
  companyName: z.string().optional(),
  jobTitle: z.string().optional(),
});

const adminClaimSchema = z.object({
  fullName: z.string().min(2, 'Name is required'),
  email: z.string().email('Valid email required'),
  password: z
    .string()
    .min(10, 'Minimum 10 characters')
    .regex(/[A-Z]/, 'Include an uppercase letter')
    .regex(/[0-9]/, 'Include a number'),
});

export function LoginPage() {
  const { login, bootstrapAdmin } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');
  const [showAdminClaim, setShowAdminClaim] = useState(false);

  const { data: adminStatus } = useQuery({
    queryKey: ['admin-bootstrap-status'],
    queryFn: () => apiFetch<{ adminExists: boolean }>('/auth/admin-bootstrap-status'),
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });

  const adminForm = useForm<z.infer<typeof adminClaimSchema>>({
    resolver: zodResolver(adminClaimSchema),
  });

  const redirectForRole = (role: string) => {
    if (role === 'admin') navigate('/admin/dashboard');
    else if (role === 'recruiter') navigate('/recruiter/dashboard');
    else navigate('/candidate/dashboard');
  };

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    setServerError('');
    try {
      const user = await login(values.email, values.password);
      notify(`Signed in as ${user.fullName}`, 'success');
      redirectForRole(user.role);
    } catch (err: any) {
      setServerError(err.message || 'Sign in failed');
    }
  };

  const onClaimAdmin = async (values: z.infer<typeof adminClaimSchema>) => {
    setServerError('');
    try {
      const user = await bootstrapAdmin(values);
      notify('Administrator account claimed and initialized.', 'success');
      redirectForRole(user.role);
    } catch (err: any) {
      setServerError(err.message || 'Admin bootstrap failed');
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-8">
          <h1 className="text-2xl font-bold text-slate-900">Sign in to CareerPilot AI</h1>
          <p className="text-sm text-slate-600 mt-1">
            Access your candidate, recruiter, or administrator console.
          </p>

          {serverError && (
            <div role="alert" className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {serverError}
            </div>
          )}

          {!showAdminClaim ? (
            <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1">
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  {...register('email')}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
                    Password
                  </label>
                  <Link to="/forgot-password" className="text-xs text-blue-700 hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  {...register('password')}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {errors.password && <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors"
              >
                {isSubmitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={adminForm.handleSubmit(onClaimAdmin)} className="mt-6 space-y-4">
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                First-run setup: claim the platform Administrator account once. This option locks permanently once created.
              </p>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Admin Name</label>
                <input
                  type="text"
                  {...adminForm.register('fullName')}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
                {adminForm.formState.errors.fullName && (
                  <p className="text-xs text-red-600 mt-1">{adminForm.formState.errors.fullName.message}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Admin Email</label>
                <input
                  type="email"
                  {...adminForm.register('email')}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
                {adminForm.formState.errors.email && (
                  <p className="text-xs text-red-600 mt-1">{adminForm.formState.errors.email.message}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Admin Password</label>
                <input
                  type="password"
                  {...adminForm.register('password')}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
                {adminForm.formState.errors.password && (
                  <p className="text-xs text-red-600 mt-1">{adminForm.formState.errors.password.message}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={adminForm.formState.isSubmitting}
                className="w-full py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                {adminForm.formState.isSubmitting ? 'Initializing...' : 'Claim Administrator Account'}
              </button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>
              New here?{' '}
              <Link to="/register" className="text-blue-700 font-medium hover:underline">
                Create account
              </Link>
            </span>
            {adminStatus && !adminStatus.adminExists && (
              <button
                type="button"
                onClick={() => setShowAdminClaim((v) => !v)}
                className="text-slate-700 font-medium hover:underline"
              >
                {showAdminClaim ? 'Back to Sign In' : 'First-run Admin Setup'}
              </button>
            )}
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { role: 'candidate' },
  });

  const selectedRole = watch('role');

  const onSubmit = async (values: z.infer<typeof registerSchema>) => {
    setServerError('');
    try {
      const { user, verificationTokenPreview } = await registerUser(values);
      if (verificationTokenPreview) {
        notify('Account created. You can verify your email anytime in Profile Settings.', 'success');
      } else {
        notify('Account created successfully.', 'success');
      }
      navigate(user.role === 'recruiter' ? '/recruiter/dashboard' : '/candidate/dashboard');
    } catch (err: any) {
      setServerError(err.message || 'Registration failed');
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-lg mx-auto px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-8">
          <h1 className="text-2xl font-bold text-slate-900">Create your CareerPilot AI account</h1>
          <p className="text-sm text-slate-600 mt-1">Select your workspace role to begin.</p>

          <div className="mt-5 grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setValue('role', 'candidate')}
              className={`py-2 text-sm font-medium rounded-md transition-colors ${
                selectedRole === 'candidate'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Candidate
            </button>
            <button
              type="button"
              onClick={() => setValue('role', 'recruiter')}
              className={`py-2 text-sm font-medium rounded-md transition-colors ${
                selectedRole === 'recruiter'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Recruiter
            </button>
          </div>

          {serverError && (
            <div role="alert" className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
            <div>
              <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700 mb-1">
                Full name
              </label>
              <input
                id="reg-name"
                type="text"
                {...register('fullName')}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
              {errors.fullName && <p className="text-xs text-red-600 mt-1">{errors.fullName.message}</p>}
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700 mb-1">
                Email address
              </label>
              <input
                id="reg-email"
                type="email"
                {...register('email')}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
              {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>}
            </div>

            {selectedRole === 'recruiter' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Company name</label>
                  <input
                    type="text"
                    {...register('companyName')}
                    placeholder="Acme Engineering"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Your role / title</label>
                  <input
                    type="text"
                    {...register('jobTitle')}
                    placeholder="Technical Recruiter"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700 mb-1">
                Password
              </label>
              <input
                id="reg-password"
                type="password"
                {...register('password')}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
              />
              <p className="text-xs text-slate-500 mt-1">At least 8 characters, 1 uppercase letter, and 1 number.</p>
              {errors.password && <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors"
            >
              {isSubmitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <p className="mt-5 text-xs text-slate-600 text-center">
            Already registered?{' '}
            <Link to="/login" className="text-blue-700 font-medium hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}

export function ForgotPasswordPage() {
  const { notify } = useToast();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [tokenPreview, setTokenPreview] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [error, setError] = useState('');

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<{ message: string; resetTokenPreview?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      if (res.resetTokenPreview) {
        setTokenPreview(res.resetTokenPreview);
        setToken(res.resetTokenPreview);
      }
      notify(res.message, 'info');
      setStep('reset');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      });
      notify('Password reset complete. Please sign in.', 'success');
      navigate('/login');
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-md mx-auto px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-8">
          <h1 className="text-2xl font-bold text-slate-900">Reset password</h1>
          <p className="text-sm text-slate-600 mt-1">
            {step === 'request'
              ? 'Request a time-limited reset token for your account.'
              : 'Enter your reset token and choose a new password.'}
          </p>

          {error && (
            <div role="alert" className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {error}
            </div>
          )}

          {step === 'request' ? (
            <form onSubmit={handleRequest} className="mt-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Email address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
              >
                Request Reset Token
              </button>
            </form>
          ) : (
            <form onSubmit={handleReset} className="mt-6 space-y-4">
              {tokenPreview && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 break-all">
                  Development preview token: <span className="font-mono">{tokenPreview}</span>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Reset token</label>
                <input
                  type="text"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">New password</label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800"
              >
                Update Password
              </button>
            </form>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
