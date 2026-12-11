import React, { useEffect, useState } from 'react';
import { Loader2, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ArtisanalImage } from '../components/common/ArtisanalImage';
import { IMAGES } from '../constants/images';
import { signInWithGoogle } from '../lib/firebase';
import { useAppDispatch, useAppSelector } from '../store';
import { setAccessDeniedError } from '../store/slices/authSlice';
import { toggleTheme } from '../store/slices/themeSlice';

export const LoginPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const themeMode = useAppSelector((s) => s.theme.mode);
  const { isAuthenticated, authReady, accessDeniedError } = useAppSelector(
    (s) => s.auth
  );

  const [signingIn, setSigningIn] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (authReady && isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [authReady, isAuthenticated, navigate]);

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    dispatch(setAccessDeniedError(null));
    setSigningIn(true);
    try {
      await signInWithGoogle();
      navigate('/dashboard');
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setErrorMessage('Sign-in was cancelled before completing.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMessage(
          'Your browser blocked the Google sign-in popup. Please allow popups and try again.'
        );
      } else {
        setErrorMessage('Unable to sign in with Google. Please try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4 md:p-8 liquid-canvas-bg text-[#1a241d] dark:text-[#f4f3ec] overflow-hidden">
      {/* Ambient Liquid Glass Orbs */}
      <div className="fixed inset-0 pointer-events-none" aria-hidden="true">
        <div className="absolute top-[8%] left-[6%] w-72 h-72 bg-emerald-300/40 dark:bg-emerald-700/28 rounded-full blur-3xl" />
        <div className="absolute bottom-[12%] right-[8%] w-80 h-80 bg-amber-200/50 dark:bg-amber-700/22 rounded-full blur-3xl" />
      </div>

      {/* Theme Switch */}
      <button
        type="button"
        onClick={() => dispatch(toggleTheme())}
        aria-label="Toggle color theme"
        className="fixed top-4 right-4 z-20 liquid-glass min-h-[44px] min-w-[44px] rounded-2xl flex items-center justify-center text-[#4a584d] dark:text-[#f4f3ec] hover:scale-105 transition-transform"
      >
        {themeMode === 'dark' ? (
          <Sun className="w-5 h-5 text-amber-300" />
        ) : (
          <Moon className="w-5 h-5" />
        )}
      </button>

      <main className="relative z-10 w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-3xl liquid-glass">
        {/* Left Visual Hero */}
        <section className="relative lg:col-span-7 min-h-[260px] lg:min-h-[640px] overflow-hidden bg-[#16362a]">
          <ArtisanalImage
            src={IMAGES.loginHeroCake}
            alt="Minimalist tiered wedding cake with artisanal botanical detailing"
            className="absolute inset-0 w-full h-full object-cover opacity-85 scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d1f17]/88 via-[#164232]/52 to-[#1e654c]/30 backdrop-blur-[2px]" />

          <div className="relative z-10 h-full p-8 sm:p-12 lg:p-16 flex flex-col justify-between text-white">
            <div>
              <span className="text-xs tracking-[0.2em] uppercase text-amber-200 font-semibold block mb-3">
                Est. 2024
              </span>
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl leading-[1.08] tracking-tight text-balance">
                The Artisanal <br />
                <span className="italic font-light">Layer</span>
              </h1>
            </div>

            <div className="space-y-4 mt-8">
              <p className="text-white/90 text-base sm:text-lg max-w-sm leading-relaxed">
                Curating sweetness through intentional design and the finest ingredients.
              </p>
              <div className="flex items-center gap-4">
                <div className="h-px w-12 bg-white/40" />
                <span className="text-[11px] uppercase tracking-[0.18em] text-white/75">
                  Bakery Management Suite
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Right Sign-In Canvas */}
        <section className="lg:col-span-5 p-8 sm:p-12 lg:p-14 flex flex-col justify-center bg-white/35 dark:bg-[#0d1912]/45 backdrop-blur-2xl">
          <div className="mb-8">
            <div className="w-12 h-12 rounded-2xl bg-emerald-200/70 dark:bg-emerald-500/20 flex items-center justify-center text-[#1e654c] dark:text-[#6ee7b7] mb-5">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h2 className="font-serif text-3xl text-[#1a241d] dark:text-[#f4f3ec] mb-2">
              Welcome Back
            </h2>
            <p className="text-sm text-[#4a584d] dark:text-[#b7c4ba] leading-relaxed">
              Sign in with your Google account to open The Artisanal Layer gallery admin portal.
            </p>
          </div>

          {(errorMessage || accessDeniedError) && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-2xl bg-amber-100/85 dark:bg-amber-900/35 border border-amber-500/35 text-xs font-medium text-amber-900 dark:text-amber-200 leading-relaxed"
            >
              {errorMessage || accessDeniedError}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={handleGoogleSignIn}
            className="w-full py-3.5 px-6 liquid-glass-accent text-white rounded-xl font-semibold text-sm hover:brightness-110 active:scale-[0.98] transition-all min-h-[50px] flex items-center justify-center gap-3 disabled:opacity-60"
          >
            {signingIn ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Connecting to Google...</span>
              </>
            ) : (
              <>
                <svg
                  className="w-4 h-4 shrink-0"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </>
            )}
          </button>

          <div className="mt-10 pt-6 border-t border-[#1e654c]/10 dark:border-white/10">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#4a584d] dark:text-[#b7c4ba]">
              Restricted Administrator Access
            </p>
            <p className="text-xs text-[#4a584d]/80 dark:text-[#b7c4ba]/75 mt-1.5 leading-relaxed">
              Protected session access reserved exclusively for the authorized Sonali Cakes bakery administrator.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};
