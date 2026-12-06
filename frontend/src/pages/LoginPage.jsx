import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import {
  Boxes,
  Mail,
  Lock,
  User,
  ShieldCheck,
  Truck,
  ArrowRight,
  AlertCircle,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, register, loginDemo, loginDemoAdmin, loginWithGoogle } = useAuth();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(null); // 'dispatcher' | 'admin' | null
  const [error, setError] = useState('');

  useEffect(() => {
    const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api';
    fetch(`${baseUrl}/auth/demo`, { method: 'OPTIONS' }).catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login({ email, password });
      } else {
        await register({ name, email, password });
      }
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (roleType = 'dispatcher') => {
    setError('');
    setDemoLoading(roleType);
    try {
      if (roleType === 'admin') {
        await loginDemoAdmin();
      } else {
        await loginDemo();
      }
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Demo sign-in failed. Please try again.');
    } finally {
      setDemoLoading(null);
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    if (!credentialResponse?.credential) {
      setError('Google did not return a valid credential.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await loginWithGoogle(credentialResponse.credential);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-ups-gray-bg flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-5/12 bg-ups-brown text-white p-8 sm:p-12 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-0 opacity-10 pointer-events-none">
          <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-ups-gold blur-3xl" />
          <div className="absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-ups-gold blur-3xl" />
        </div>

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-ups-gold flex items-center justify-center shadow-md">
            <Boxes className="w-6 h-6 text-ups-brown" />
          </div>
          <div>
            <h1 className="font-bold text-lg tracking-wide text-white leading-tight">
              Logistics System
            </h1>
            <p className="text-[11px] text-ups-gold font-semibold uppercase tracking-wider">
              Route & Capacity Hub
            </p>
          </div>
        </div>

        <div className="relative z-10 my-10 lg:my-0 space-y-6">
          <h2 className="text-3xl sm:text-4xl font-extrabold leading-tight text-white">
            Delivery Route & Vehicle Capacity Management Platform
          </h2>
          <p className="text-sm sm:text-base text-gray-300 leading-relaxed max-w-md">
            Optimize multi-stop transit corridors, enforce strict zero-overload vehicle payload safety, and track shipments in real time.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
              <div className="flex items-center gap-2 text-ups-gold text-xs font-semibold mb-1">
                <Truck className="w-4 h-4" />
                Zero Overload Safety
              </div>
              <p className="text-xs text-gray-300">
                Real-time weight validation across all fleet vehicles.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
              <div className="flex items-center gap-2 text-ups-gold text-xs font-semibold mb-1">
                <Sparkles className="w-4 h-4" />
                Dispatch Assistant
              </div>
              <p className="text-xs text-gray-300">
                Instant tracking, route audits, and capacity matching.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10" />
      </div>

      {/* Right Auth Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-lg border border-ups-gray-border p-6 sm:p-8">
          {/* Tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-ups-gray-bg rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 text-sm font-semibold rounded-lg transition-all ${
                mode === 'login'
                  ? 'bg-white text-ups-brown shadow-sm'
                  : 'text-ups-text-muted hover:text-ups-brown'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`py-2 text-sm font-semibold rounded-lg transition-all ${
                mode === 'register'
                  ? 'bg-white text-ups-brown shadow-sm'
                  : 'text-ups-text-muted hover:text-ups-brown'
              }`}
            >
              Create Account
            </button>
          </div>

          <div className="mb-5">
            <h3 className="text-xl font-bold text-ups-brown">
              {mode === 'login' ? 'Welcome back, Dispatcher' : 'Create Dispatcher Account'}
            </h3>
            <p className="text-xs text-ups-text-muted mt-1">
              {mode === 'login'
                ? 'Sign in with your account or Google to access live fleet operations.'
                : 'Register a new account to manage routes, orders, and capacity.'}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-ups-text-dark mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-ups-text-light absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-ups-gray-border rounded-lg focus:outline-none focus:ring-2 focus:ring-ups-gold focus:border-ups-gold"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-ups-text-dark mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-ups-text-light absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="dispatcher@devcore.com"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-ups-gray-border rounded-lg focus:outline-none focus:ring-2 focus:ring-ups-gold focus:border-ups-gold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ups-text-dark mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-ups-text-light absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-ups-gray-border rounded-lg focus:outline-none focus:ring-2 focus:ring-ups-gold focus:border-ups-gold"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || demoLoading}
              className="w-full py-2.5 px-4 rounded-lg bg-ups-brown hover:bg-ups-brown-light text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{mode === 'login' ? 'Signing In...' : 'Creating Account...'}</span>
                </>
              ) : (
                <>
                  <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
                  <ArrowRight className="w-4 h-4 text-ups-gold" />
                </>
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-ups-gray-border" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="px-2.5 bg-white text-ups-text-muted font-medium">
                or continue with
              </span>
            </div>
          </div>

          {/* Google Sign-In */}
          <div className="flex flex-col items-center gap-3">
            {GOOGLE_CLIENT_ID ? (
              <div className="w-full flex justify-center">
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={() => setError('Google Sign-In was cancelled or failed.')}
                  theme="outline"
                  size="large"
                  width="368"
                  text="signin_with"
                  shape="rectangular"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setError(
                    'Google Sign-In requires VITE_GOOGLE_CLIENT_ID in Vercel and GOOGLE_CLIENT_ID in Render. Use Demo Dispatcher or Email sign-in meanwhile.'
                  )
                }
                className="w-full py-2.5 px-4 rounded-lg border border-ups-gray-border bg-white hover:bg-ups-gray-bg text-ups-text-dark font-medium text-sm flex items-center justify-center gap-2.5 transition-colors"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                </svg>
                <span>Sign in with Google</span>
              </button>
            )}

            {/* Demo Role Quick Sign-In Buttons */}
            <div className="w-full grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleDemoLogin('dispatcher')}
                disabled={submitting || Boolean(demoLoading)}
                className="py-2.5 px-3 rounded-lg bg-ups-gold hover:bg-ups-gold-hover text-ups-brown font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-60"
              >
                {demoLoading === 'dispatcher' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <User className="w-4 h-4" />
                    <span>Demo Dispatcher</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleDemoLogin('admin')}
                disabled={submitting || Boolean(demoLoading)}
                className="py-2.5 px-3 rounded-lg border border-ups-brown bg-amber-50/70 hover:bg-amber-100/80 text-ups-brown font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-60"
              >
                {demoLoading === 'admin' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Demo Admin</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
