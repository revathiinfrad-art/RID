/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Building2, LogIn, Mail, Lock, User, ArrowRight, Loader2, Info, Chrome, ShieldCheck } from 'lucide-react';
import { BRAND_NAME } from '../constants';
import { auth, db, googleProvider } from '../lib/firebase';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithPopup, confirmPasswordReset, verifyPasswordResetCode } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { EmployeeRole } from '../types';

import Logo from '../components/Logo';

export default function Login() {
  const [isLogin, setIsLogin] = useState(true);
  const [showForgot, setShowForgot] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<React.ReactNode | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Handle Auth Action Codes (Password Reset)
  const [mode, setMode] = useState<string | null>(null);
  const [oobCode, setOobCode] = useState<string | null>(null);
  const verifyRef = useRef(false);

  // OTP Flow State
  const [otpMode, setOtpMode] = useState(true);
  const [otpStep, setOtpStep] = useState<'email' | 'code' | 'password'>('email');
  const [otpCode, setOtpCode] = useState('');
  const [mockOtp, setMockOtp] = useState<string | null>(null);

  React.useEffect(() => {
    // Check both query params and hash (some clients move params to hash)
    const searchString = window.location.search || (window.location.hash.includes('?') ? window.location.hash.substring(window.location.hash.indexOf('?')) : '');
    const urlParams = new URLSearchParams(searchString);
    const modeParam = urlParams.get('mode');
    const oobCodeParam = urlParams.get('oobCode');

    if (modeParam === 'resetPassword' && oobCodeParam && !verifyRef.current) {
      verifyRef.current = true;
      setMode(modeParam);
      setOobCode(oobCodeParam);
      setShowForgot(true);
      
      // Verify code and get email
      verifyPasswordResetCode(auth, oobCodeParam).then((emailAddr) => {
        setEmail(emailAddr);
        setError(null);
      }).catch((err) => {
        console.error("Link verification failed", err);
        setError('The password reset link is invalid, expired, or has already been used. Please request a new link.');
      });
    }
  }, []);

  const handleGoogleLogin = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      if (user) {
        const empRef = doc(db, 'employees', user.uid);
        const empSnap = await getDoc(empRef);
        if (!empSnap.exists()) {
          const isAdmin = user.email === 'revathiinfrad@gmail.com';
          await setDoc(empRef, {
            employeeId: isAdmin ? 'ADMIN-001' : `EMP-${user.uid.substring(0, 4).toUpperCase()}`,
            username: user.email?.split('@')[0] || 'user',
            name: user.displayName || 'Unnamed User',
            email: user.email,
            role: isAdmin ? EmployeeRole.ADMIN : EmployeeRole.STAFF,
            photoUrl: user.photoURL || null
          });
        }
      }
    } catch (err: any) {
      console.error(err);
      if (err.code === 'auth/operation-not-allowed') {
        const url = `https://console.firebase.google.com/project/${auth.app.options.projectId}/authentication/providers`;
        setError(`GOOGLE AUTH DISABLED: You must enable "Google" in your Firebase Console at: ${url}`);
      } else {
        setError('Google login failed. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      if (showForgot) {
        if (otpMode) {
          if (otpStep === 'email') {
            if (!email) {
              setError('Please enter your email address.');
              setIsLoading(false);
              return;
            }
            const res = await fetch('/api/auth/send-otp', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email })
            });
            
            let data;
            const responseText = await res.text();
            try {
              data = JSON.parse(responseText);
            } catch (jsonErr) {
              console.error('Server returned non-JSON:', responseText);
              throw new Error('Server returned an invalid response. Please check server logs.');
            }

            if (data.success) {
              setOtpStep('code');
              setSuccess(data.message);
              if (data.mockOtp) setMockOtp(data.mockOtp);

              if (data.emailError === 'GMAIL_AUTH_FAILED') {
                setError(
                  <div className="flex flex-col gap-2">
                    <p className="text-amber-700">TIP: Your Gmail rejected our login. You likely need a Google "App Password".</p>
                    <a 
                      href="https://myaccount.google.com/apppasswords" 
                      target="_blank" 
                      rel="noreferrer"
                      className="bg-amber-600 text-white px-3 py-2 rounded-lg text-center text-[9px] font-black uppercase hover:bg-black transition-all shadow-lg"
                    >
                      Setup App Password
                    </a>
                    <p className="text-[9px] opacity-70 italic text-amber-700">We used a simulated code below so you can proceed now.</p>
                  </div>
                );
              }
            } else {
              setError(data.message || data.error || 'Failed to send code.');
            }
          } else if (otpStep === 'code') {
            if (!otpCode) {
              setError('Please enter the 6-digit code.');
              setIsLoading(false);
              return;
            }
            const res = await fetch('/api/auth/verify-otp', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email, otp: otpCode })
            });

            let data;
            const responseText = await res.text();
            try {
              data = JSON.parse(responseText);
            } catch (jsonErr) {
              console.error('Server returned non-JSON:', responseText);
              throw new Error('Server returned an invalid response. Please check server logs.');
            }

            if (data.success) {
              setOtpStep('password');
              setSuccess('Code verified! Now set your new password.');
            } else {
              setError(data.error || 'Invalid code.');
            }
          } else if (otpStep === 'password') {
            if (!password) {
              setError('Please enter a new password.');
              setIsLoading(false);
              return;
            }
            const res = await fetch('/api/auth/reset-password-otp', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email, otp: otpCode, newPassword: password })
            });

            let data;
            const responseText = await res.text();
            try {
              data = JSON.parse(responseText);
            } catch (jsonErr) {
              console.error('Server returned non-JSON:', responseText);
              throw new Error('Server returned an invalid response. Please check server logs.');
            }

            if (data.success) {
              setSuccess('Password updated successfully! You can now sign in.');
              setOtpMode(false);
              setShowForgot(false);
            } else {
              if (data.actionUrl) {
                setError(
                  <div className="flex flex-col gap-2 p-2 bg-rose-50 rounded-xl border border-rose-100">
                    <p className="text-rose-900 font-bold leading-tight text-xs">{data.message || 'Identity Toolkit API needs to be enabled.'}</p>
                    <a 
                      href={data.actionUrl} 
                      target="_blank" 
                      rel="noreferrer"
                      className="bg-rose-600 text-white px-3 py-4 rounded-xl text-center text-[10px] font-black uppercase hover:bg-black transition-all shadow-lg flex items-center justify-center gap-2 active:scale-95"
                    >
                      <ShieldCheck className="w-5 h-5" />
                      Enable Password API
                    </a>
                    <p className="text-[9px] opacity-70 italic text-rose-700 text-center">Note: After enabling, wait 1 minute before retrying.</p>
                  </div>
                );
              } else {
                setError(data.error || 'Failed to reset password.');
              }
            }
          }
          setIsLoading(false);
          return;
        }

        if (mode === 'resetPassword' && oobCode) {
          if (!password) {
            setError('Please enter a new password.');
            setIsLoading(false);
            return;
          }
          await confirmPasswordReset(auth, oobCode, password);
          setSuccess('Password has been reset successfully! You can now sign in with your new password.');
          setMode(null);
          setOobCode(null);
          setShowForgot(false);
          // Clear query params from URL
          window.history.replaceState({}, document.title, window.location.pathname);
          setIsLoading(false);
          return;
        }

        if (!email) {
          setError('Please enter your email address first.');
          setIsLoading(false);
          return;
        }

        // Use ActionCodeSettings to ensure the link returns to this specific app environment
        const actionCodeSettings = {
          url: window.location.origin + '/login',
          handleCodeInApp: true,
        };
        
        await sendPasswordResetEmail(auth, email, actionCodeSettings);
        setSuccess('Reset link sent! Please check your email inbox. If you see an error on the link, try "Sign in with Google" instead.');
        setShowForgot(false);
        setIsLoading(false);
        return;
      }

      if (isLogin) {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const result = await createUserWithEmailAndPassword(auth, email, password);
        const user = result.user;

        // Create employee profile
        const isAdmin = email === 'revathiinfrad@gmail.com';
        await setDoc(doc(db, 'employees', user.uid), {
          employeeId: isAdmin ? 'ADMIN-001' : `EMP-${user.uid.substring(0, 4).toUpperCase()}`,
          username: email.split('@')[0],
          name: name || 'Unnamed User',
          email: email,
          role: isAdmin ? EmployeeRole.ADMIN : EmployeeRole.STAFF,
          photoUrl: null
        });
      }
    } catch (err: any) {
      console.error(err);
      if (err.message?.includes('identitytoolkit.googleapis.com') || err.code === 'permission-denied') {
        const apiLink = `https://console.developers.google.com/apis/api/identitytoolkit.googleapis.com/overview?project=${auth.app.options.projectId}`;
        setError(
          <div className="flex flex-col gap-2">
            <p>CRITICAL: Identity Toolkit API is disabled. You must enable it for authentication to work.</p>
            <a 
              href={apiLink} 
              target="_blank" 
              rel="noreferrer"
              className="bg-blue-600 text-white px-3 py-4 rounded-xl text-center text-[10px] font-black uppercase hover:bg-black transition-all shadow-lg flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              Enable Identity Toolkit API
            </a>
          </div>
        );
        setIsLoading(false);
        return;
      }
      if (err.code === 'auth/wrong-password') {
        setError('Incorrect password. You can reset it by clicking the "Forgot?" link.');
      } else if (err.code === 'auth/user-not-found') {
        setError('No account matches this email. Check your spelling or setup a new account.');
      } else if (err.code === 'auth/invalid-credential') {
        setError('Invalid login details. Try resetting your password if you forgot it.');
      } else if (err.code === 'auth/email-already-in-use') {
        setError('An account with this email already exists. Try signing in instead.');
      } else if (err.code === 'auth/weak-password') {
        setError('Password should be at least 6 characters.');
      } else if (err.code === 'auth/expired-action-code') {
        setError('The password reset link has expired. Please request a new one.');
      } else if (err.code === 'auth/invalid-action-code') {
        setError('The password reset link is invalid or has already been used. TIP: Try signing in with Google for instant access.');
      } else if (err.code === 'auth/operation-not-allowed') {
        const url = `https://console.firebase.google.com/project/${auth.app.options.projectId}/authentication/providers`;
        setError(`AUTHENTICATION DISABLED: You must enable "Email/Password" in your Firebase Console. 
          
          This also fixes "Invalid Page Mode" errors in reset emails.
          1. Go to Authentication > Sign-in method
          2. Enable "Email/Password"
          3. Check "Authorized Domains" includes your firebaseapp.com domain.
          
          Settings: ${url}`);
      } else {
        setError(err.message || 'Authentication failed. Please check your credentials.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6 relative overflow-hidden font-sans">
      {/* Abstract Background Elements */}
      <div className="absolute top-0 left-0 w-full h-full opacity-20 pointer-events-none">
         <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-900 rounded-full blur-[150px]" />
         <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-amber-900/30 rounded-full blur-[150px]" />
         <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg">
           <defs>
             <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
               <path d="M 40 0 L 0 0 0 40" fill="none" stroke="white" strokeWidth="0.2"/>
             </pattern>
           </defs>
           <rect width="100%" height="100%" fill="url(#grid)" />
         </svg>
      </div>

      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md bg-slate-900/80 backdrop-blur-xl rounded-3xl shadow-[0_0_50px_rgba(0,0,0,0.5)] overflow-hidden relative z-10 border border-white/5"
      >
        <div className="p-8 sm:p-12">
          <div className="mb-10 text-center flex flex-col items-center">
            {/* NEW LOGO COMPONENT */}
            <Logo className="h-32 filter drop-shadow-[0_10px_20px_rgba(0,0,0,0.5)]" />
            
            <div className="mt-8 space-y-1">
              <h1 className="text-xs font-black tracking-[0.4em] text-white/40 leading-none uppercase">
                {mode === 'resetPassword' ? 'CREATE NEW PASSWORD' : showForgot ? 'PASSWORD RESET' : 'OFFICIAL ACCESS PORTAL'}
              </h1>
            </div>
          </div>

          <div className="space-y-6">
            {!showForgot && (
              <button
                disabled={isLoading}
                onClick={handleGoogleLogin}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-xl shadow-lg shadow-blue-200 transform active:scale-[0.98] transition-all flex items-center justify-center gap-3 group disabled:opacity-70 text-xs uppercase tracking-[0.2em] mb-4"
              >
                <Chrome className="w-5 h-5 text-white" />
                Sign in with Google
              </button>
            )}

            {!showForgot && (
              <div className="relative flex items-center">
                <div className="flex-grow border-t border-slate-100"></div>
                <span className="flex-shrink mx-4 text-[9px] font-black uppercase text-slate-300 tracking-[0.3em]">Or use Infrastructure ID</span>
                <div className="flex-grow border-t border-slate-100"></div>
              </div>
            )}

            {!showForgot && (
              <div className="flex bg-slate-100 p-1 rounded-xl">
                <button 
                  onClick={() => { setIsLogin(true); setError(null); setShowForgot(false); }}
                  className={`flex-1 py-2 text-[10px] font-black uppercase tracking-widest rounded-lg transition-all ${isLogin ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
                >
                  Sign In
                </button>
                <button 
                  onClick={() => { setIsLogin(false); setError(null); setShowForgot(false); }}
                  className={`flex-1 py-2 text-[10px] font-black uppercase tracking-widest rounded-lg transition-all ${!isLogin ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
                >
                  Setup Account
                </button>
              </div>
            )}

            <form onSubmit={handleAuth} className="space-y-4">
              <AnimatePresence mode="wait">
                {showForgot ? (
                  <motion.div
                    key="forgot-step"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 10 }}
                    className="space-y-4"
                  >
                    <div className="flex bg-slate-800/50 p-1 rounded-xl mb-4 border border-white/5">
                      <button 
                        type="button"
                        onClick={() => { setOtpMode(false); setOtpStep('email'); setError(null); }}
                        className={`flex-1 py-2 text-[9px] font-black uppercase tracking-widest rounded-lg transition-all ${!otpMode ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400'}`}
                      >
                        Email Link
                      </button>
                      <button 
                        type="button"
                        onClick={() => { setOtpMode(true); setOtpStep('email'); setError(null); }}
                        className={`flex-1 py-2 text-[9px] font-black uppercase tracking-widest rounded-lg transition-all ${otpMode ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400'}`}
                      >
                        6-Digit OTP
                      </button>
                    </div>

                    <div className="text-center">
                      <p className="text-slate-500 text-xs leading-relaxed">
                        {otpMode ? (
                          otpStep === 'email' ? "Enter your email and we'll send a 6-digit security code." :
                          otpStep === 'code' ? "Check your email and enter the 6-digit code below." :
                          "Create your new secure password."
                        ) : (
                          mode === 'resetPassword' 
                            ? `Creating new security credentials for ${email}` 
                            : "Enter your email address and we'll send you a link to reset your password. If links aren't working, try signing in with Google."
                        )}
                      </p>
                    </div>

                    {otpMode && otpStep === 'code' && mockOtp && (
                      <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-500 text-[10px] text-center font-bold uppercase tracking-wider">
                        DEMO MODE: Use code <span className="text-lg mx-2 text-white">{mockOtp}</span> (Email sending simulated)
                      </div>
                    )}
                  </motion.div>
                ) : !isLogin && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="space-y-1"
                  >
                    <label className="text-[10px] font-bold text-slate-400 ml-1 uppercase">Full Name</label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input 
                        required
                        type="text" 
                        value={name}
                        onChange={e => setName(e.target.value)}
                        placeholder="John Doe"
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 ml-1 uppercase">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input 
                    required
                    disabled={mode === 'resetPassword' || (otpMode && otpStep !== 'email')}
                    type="email" 
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              {otpMode && otpStep === 'code' && (
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 ml-1 uppercase">6-Digit Code</label>
                  <div className="relative">
                    <ShieldCheck className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input 
                      required
                      type="text" 
                      maxLength={6}
                      value={otpCode}
                      onChange={e => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="000000"
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none text-center text-xl font-black tracking-[1em]"
                    />
                  </div>
                </div>
              )}

              {(mode === 'resetPassword' || (otpMode && otpStep === 'password') || !showForgot) && (
                <div className="space-y-1">
                  <div className="flex justify-between items-center px-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">
                      {mode === 'resetPassword' ? 'New Password' : 'Password'}
                    </label>
                    {isLogin && !mode && (
                      <button 
                        type="button"
                        onClick={() => setShowForgot(true)}
                        className="text-[10px] font-bold text-blue-600 hover:text-blue-700 uppercase"
                      >
                        Forgot?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input 
                      required
                      type="password" 
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                    />
                  </div>
                </div>
              )}

                  {error && (
                    <motion.div 
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="p-3 bg-rose-50 border border-rose-100 rounded-lg text-rose-600 text-[10px] font-black uppercase tracking-wider flex flex-col gap-2"
                    >
                      <div className="flex items-center gap-2">
                        <div className="w-1.5 h-1.5 bg-rose-600 rounded-full" />
                        <span>{error}</span>
                      </div>
                      
                      {(error.includes('expired') || error.includes('invalid') || mode === 'resetPassword') && (
                        <button
                          type="button"
                          onClick={handleGoogleLogin}
                          className="mt-2 bg-blue-600 text-white p-3 rounded-xl flex items-center justify-center gap-2 hover:bg-blue-700 transition-colors shadow-lg shadow-blue-500/20"
                        >
                          <Chrome className="w-3.5 h-3.5" />
                          <span>Instantly Access via Google</span>
                        </button>
                      )}

                      {error.includes('https://console.firebase.google.com') && (
                        <div className="mt-2 space-y-2">
                          <p className="text-rose-500 font-bold leading-tight">
                            Note: Authentication is currently disabled. You must enable "Email/Password" in your dashboard.
                          </p>
                          <a 
                            href={`https://console.firebase.google.com/project/${auth.app.options.projectId}/authentication/providers`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full bg-slate-900 text-white p-3 rounded-xl flex items-center justify-center gap-2 hover:bg-slate-800 transition-all shadow-lg"
                          >
                            <Info className="w-3.5 h-3.5 text-blue-400" />
                            <span>Fix in Firebase Console</span>
                          </a>
                        </div>
                      )}
                </motion.div>
              )}

              {success && (
                <motion.div 
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="p-3 bg-emerald-50 border border-emerald-100 rounded-lg text-emerald-600 text-[10px] font-black uppercase tracking-wider flex items-center gap-2"
                >
                  <div className="w-1.5 h-1.5 bg-emerald-600 rounded-full" />
                  {success}
                </motion.div>
              )}

              <div className="pt-2 space-y-3">
                <button
                  disabled={isLoading}
                  type="submit"
                  className="w-full bg-slate-900 hover:bg-black text-white font-bold py-4 rounded-xl shadow-lg transform active:scale-[0.98] transition-all flex items-center justify-center gap-3 group disabled:opacity-70 text-xs uppercase tracking-widest mt-4"
                >
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      {otpMode ? (
                         otpStep === 'email' ? 'Send OTP Code' :
                         otpStep === 'code' ? 'Verify Code' :
                         'Update Password'
                      ) : (
                        mode === 'resetPassword' ? 'Update Password' : showForgot ? 'Send Reset Link' : isLogin ? 'Sign In' : 'Create Account'
                      )}
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </>
                  )}
                </button>

                {showForgot && (
                  <button
                    type="button"
                    onClick={() => { setShowForgot(false); setError(null); setSuccess(null); }}
                    className="w-full py-2 text-[10px] font-bold text-slate-400 hover:text-slate-600 uppercase tracking-widest transition-colors"
                  >
                    Back to Login
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>

        <div className="bg-slate-50 p-6 flex flex-col items-center gap-2 border-t border-slate-100">
          <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono">
            <Info className="w-3 h-3" />
            <span>SESSION ENCRYPTION ACTIVE</span>
          </div>
          <p className="text-[10px] text-slate-400 font-medium uppercase tracking-tight text-center">
            {showForgot ? "Remember your password? Try signing in." : isLogin ? "Don't have an account? Ask your administrator." : "Already have credentials? Switch to Sign In."}
          </p>
        </div>
      </motion.div>
    </div>
  );
}
