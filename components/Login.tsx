
import React, { useState } from 'react';
import { motion } from 'motion/react';
import { X, Mail, Lock, Eye, EyeOff, AlertCircle, ArrowRight } from 'lucide-react';
import Logo from './Logo';
import { auth, googleProvider, microsoftProvider, appleProvider } from '../lib/firebase';
import { signInWithPopup, signInWithEmailAndPassword } from 'firebase/auth';

interface LoginProps {
  onClose: () => void;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  onOpenPolicies?: (section: 'terms' | 'privacy') => void;
}

const LoginPage: React.FC<LoginProps> = ({ onClose, theme, uiStyle = 'glass', onOpenPolicies }) => {
  const isGlass = uiStyle === 'glass';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const isGoogleEmail = (email: string) => {
    return /^[a-zA-Z0-9._%+-]+@gmail\.com$/.test(email);
  };

  const handleSocialLogin = async (provider: any) => {
    setError(null);
    setIsLoading(true);
    try {
      await signInWithPopup(auth, provider);
      onClose();
    } catch (err: any) {
      setError(err.message || "Login failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isGoogleEmail(email)) {
      setError("Invalid or non-existing email. Please use a valid Google account (@gmail.com).");
      return;
    }

    if (!password) {
      setError("Password is required.");
      return;
    }

    setIsLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      onClose();
    } catch (err: any) {
      if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
        setError("Invalid credentials. Please check your email and password.");
      } else {
        setError(err.message || "An error occurred during login.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={`fixed inset-0 z-[150] flex items-center justify-center p-4 backdrop-blur-lg animate-in fade-in duration-200 ${theme === 'dark' ? 'bg-black/75' : 'bg-slate-900/20'}`}>
      <motion.div 
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className={`w-full max-w-[440px] rounded-[36px] p-8 md:p-10 relative overflow-hidden transition-colors duration-200 ${
          isGlass
            ? 'glass-panel-elevated'
            : theme === 'dark'
              ? 'bg-[#080a0f] border border-white/10 shadow-[0_32px_80px_rgba(0,0,0,0.75)]'
              : 'bg-white border border-slate-200 shadow-[0_32px_80px_rgba(0,0,0,0.18)]'
        }`}
      >
        {/* Close Button */}
        <button 
          onClick={onClose}
          className={`absolute top-6 right-6 p-2 rounded-xl transition-all active:scale-90 cursor-pointer ${
            isGlass
              ? 'glass-btn-grey'
              : theme === 'dark' ? 'text-slate-500 hover:text-white hover:bg-[#141821]' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100'
          }`}
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="text-center mb-10">
          <div className="mb-6 h-16 flex items-center justify-center">
            <Logo className="text-4xl" />
          </div>
          <h2 className={`text-3xl font-medium tracking-tight mb-2 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
            Sign in to B BOX
          </h2>
          <p className={`text-sm font-medium ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
            Access your personalized smart assistant
          </p>
        </div>

        {/* Social Logins */}
        <div className="space-y-3 mb-8">
          <button 
            onClick={() => handleSocialLogin(googleProvider)}
            className={`w-full flex items-center justify-center gap-3 py-3.5 px-4 rounded-2xl border font-bold text-sm transition-all active:scale-98 cursor-pointer ${
              isGlass
                ? 'glass-btn-grey'
                : theme === 'dark' ? 'bg-white text-black border-white hover:bg-slate-100' : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <img src="https://www.svgrepo.com/show/475656/google-color.svg" className="w-5 h-5" alt="Google" />
            Continue with Google
          </button>

          <button 
            onClick={() => handleSocialLogin(microsoftProvider)}
            className={`w-full flex items-center justify-center gap-3 py-3.5 px-4 rounded-2xl border font-bold text-sm transition-all active:scale-98 cursor-pointer ${
              isGlass
                ? 'glass-btn-grey'
                : theme === 'dark' ? 'bg-[#141821] text-white border-white/10 hover:bg-[#1b202b]' : 'bg-[#f3f3f3] text-[#5e5e5e] border-transparent hover:bg-[#e8e8e8]'
            }`}
          >
            <img src="https://www.svgrepo.com/show/448239/microsoft.svg" className="w-5 h-5" alt="Microsoft" />
            Continue with Microsoft
          </button>

          <button 
            onClick={() => handleSocialLogin(appleProvider)}
            className={`w-full flex items-center justify-center gap-3 py-3.5 px-4 rounded-2xl border font-bold text-sm transition-all active:scale-98 cursor-pointer ${
              isGlass
                ? 'glass-btn-grey'
                : theme === 'dark' ? 'bg-black text-white border-white/10 hover:bg-[#11141c]' : 'bg-black text-white border-black hover:bg-slate-900'
            }`}
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-.96-.45-1.96-.48-2.9 0-1.07.52-2.15.53-3.08-.41C4.43 16.73 3.4 11.4 7.28 9.5c1.78-.88 3.22-.32 4.09.05.7.3 1.5.3 2.22-.03 1.05-.48 2.87-1.16 4.67.55-2.04 1.25-1.7 4.19.16 5.39-.37 1.63-1.02 3.24-1.37 4.82zM12.03 7.25c-.14-2.22 1.69-4.14 3.83-4.25.26 2.45-2.25 4.54-3.83 4.25z" /></svg>
            Continue with Apple
          </button>
        </div>

        {/* Separator */}
        <div className="relative mb-8 flex items-center justify-center">
          <div className={`w-full h-px ${theme === 'dark' ? 'bg-white/10' : 'bg-slate-200/80'}`} />
          <span className={`absolute px-3.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-[0.25em] ${
            isGlass
              ? 'glass-surface text-slate-500 dark:text-slate-400'
              : theme === 'dark' ? 'bg-[#080a0f] text-slate-500' : 'bg-white text-slate-400'
          }`}>
            OR
          </span>
        </div>

        {/* Email Form */}
        <form onSubmit={handleEmailLogin} className="space-y-4 mb-2">
          <div className="space-y-1.5">
            <div className="relative group">
              <Mail className={`absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 z-10 transition-colors ${theme === 'dark' ? 'text-slate-500 group-focus-within:text-blue-400' : 'text-slate-400 group-focus-within:text-blue-600'}`} />
              <input 
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Google Email (@gmail.com)"
                className={`w-full pl-11 pr-4 py-3 rounded-2xl border text-sm font-medium outline-none transition-all ${
                  isGlass
                    ? 'glass-input'
                    : theme === 'dark' ? 'bg-[#0d0f15] border-white/10 text-white focus:border-blue-500/50' : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-blue-500/30 focus:bg-white'
                }`}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="relative group">
              <Lock className={`absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 z-10 transition-colors ${theme === 'dark' ? 'text-slate-500 group-focus-within:text-blue-400' : 'text-slate-400 group-focus-within:text-blue-600'}`} />
              <input 
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className={`w-full pl-11 pr-12 py-3 rounded-2xl border text-sm font-medium outline-none transition-all ${
                  isGlass
                    ? 'glass-input'
                    : theme === 'dark' ? 'bg-[#0d0f15] border-white/10 text-white focus:border-blue-500/50' : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-blue-500/30 focus:bg-white'
                }`}
              />
              <button 
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className={`absolute right-4 top-1/2 -translate-y-1/2 p-1 transition-colors ${theme === 'dark' ? 'text-slate-500 hover:text-white' : 'text-slate-400 hover:text-slate-700'}`}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className={`flex items-start gap-2 p-3.5 rounded-xl border animate-in slide-in-from-top-2 duration-300 ${
              theme === 'dark' ? 'bg-red-500/15 border-red-500/25 text-red-400' : 'bg-red-50/90 border-red-200 text-red-600'
            }`}>
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="text-[12px] font-medium leading-tight">{error}</span>
            </div>
          )}

          <button 
            type="submit"
            disabled={isLoading}
            className={`w-full py-4 px-6 rounded-2xl font-semibold uppercase tracking-[0.2em] text-sm transition-all active:scale-95 flex items-center justify-center gap-2 group ${
              isLoading
                ? 'bg-slate-400 cursor-not-allowed text-white'
                : isGlass
                  ? 'glass-btn-primary'
                  : 'bg-blue-600 hover:bg-blue-700 text-white shadow-xl shadow-blue-500/20'
            }`}
          >
            {isLoading ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                Login
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </>
            )}
          </button>
        </form>

        <div className="text-center mt-6">
           <p className={`text-[11px] font-medium leading-relaxed ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
             By signing in or using B BOX AI, you acknowledge that you have read and agree to our{' '}
             <button
               type="button"
               onClick={() => onOpenPolicies?.('terms')}
               className="text-blue-500 hover:text-blue-600 hover:underline font-semibold cursor-pointer transition-colors"
             >
               Terms of Service
             </button>{' '}
             and{' '}
             <button
               type="button"
               onClick={() => onOpenPolicies?.('privacy')}
               className="text-blue-500 hover:text-blue-600 hover:underline font-semibold cursor-pointer transition-colors"
             >
               Privacy Policy
             </button>.
           </p>
        </div>
      </motion.div>
    </div>
  );
};

export default LoginPage;
