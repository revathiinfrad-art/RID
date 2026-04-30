/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  User, 
  Mail, 
  Lock, 
  Shield, 
  ArrowRight, 
  Loader2, 
  CheckCircle,
  AlertCircle,
  KeyRound,
  ShieldCheck
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { updatePassword, updateProfile, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { useFirebase } from '../lib/FirebaseProvider';

export default function Profile() {
  const { employee, user } = useFirebase();
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState<React.ReactNode | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Profile Update State
  const [displayName, setDisplayName] = useState(employee?.name || '');

  // Password Update State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isPasswordUpdating, setIsPasswordUpdating] = useState(false);

  // OTP Fallback State
  const [otpMode, setOtpMode] = useState(false);
  const [otpStep, setOtpStep] = useState<'send' | 'verify' | 'reset'>('send');
  const [otpCode, setOtpCode] = useState('');
  const [mockOtp, setMockOtp] = useState<string | null>(null);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    setIsUpdating(true);
    setError(null);
    setSuccess(null);

    try {
      await updateProfile(auth.currentUser, { displayName });
      setSuccess('Profile updated successfully!');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSendOTP = async () => {
    if (!user?.email) return;
    setIsPasswordUpdating(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email })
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
        setOtpStep('verify');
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
        setError(data.message || data.error || 'Failed to send verification code.');
      }
    } catch (err: any) {
      setError('Connection error. Could not send code.');
    } finally {
      setIsPasswordUpdating(false);
    }
  };

  const handleVerifyOTP = async () => {
    if (!user?.email || !otpCode) return;
    setIsPasswordUpdating(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, otp: otpCode })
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
        setOtpStep('reset');
        setSuccess('Identity verified! Now create your new password.');
      } else {
        setError(data.error || 'The code you entered is invalid or expired.');
      }
    } catch (err: any) {
      setError('Verification failed. Try again.');
    } finally {
      setIsPasswordUpdating(false);
    }
  };

  const handleResetWithOTP = async () => {
    if (!user?.email || !otpCode || !newPassword) return;
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsPasswordUpdating(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/reset-password-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          email: user.email, 
          otp: otpCode, 
          newPassword: newPassword 
        })
      });
      
      let data;
      const responseText = await res.text();
      try {
        data = JSON.parse(responseText);
      } catch (jsonErr) {
        console.error('Server returned non-JSON:', responseText);
        throw new Error('Server returned an invalid response. Please check the browser console for details.');
      }

      if (data.success) {
        setSuccess('Password updated successfully via security code!');
        setOtpMode(false);
        setOtpStep('send');
        setOtpCode('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        if (data.actionUrl) {
          setError(
            <div className="flex flex-col gap-2 p-2 bg-rose-50 rounded-xl border border-rose-100">
              <p className="text-rose-900 font-bold leading-tight text-xs">{data.message || 'Identity Toolkit API needs to be enabled.'}</p>
              <a 
                href={data.actionUrl} 
                target="_blank" 
                rel="noreferrer"
                className="bg-rose-600 text-white px-4 py-3 rounded-xl text-center text-[10px] font-black uppercase hover:bg-black transition-all shadow-lg flex items-center justify-center gap-2 active:scale-95"
              >
                <ShieldCheck className="w-5 h-5" />
                Enable Password API Now
              </a>
              <p className="text-[9px] opacity-70 italic text-rose-700">Note: After enabling, wait 1 minute for it to activate.</p>
            </div>
          );
        } else {
          setError(data.message || data.error || 'Failed to reset password.');
        }
      }
    } catch (err: any) {
      console.error('handleResetWithOTP error:', err);
      setError(err.message || 'Failed to update password. Try again.');
    } finally {
      setIsPasswordUpdating(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;

    if (otpMode) {
      if (otpStep === 'send') await handleSendOTP();
      else if (otpStep === 'verify') await handleVerifyOTP();
      else if (otpStep === 'reset') await handleResetWithOTP();
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsPasswordUpdating(true);
    setError(null);
    setSuccess(null);

    try {
      // Re-authenticate user first (required for security-sensitive operations)
      const credential = EmailAuthProvider.credential(auth.currentUser.email!, currentPassword);
      await reauthenticateWithCredential(auth.currentUser, credential);
      
      await updatePassword(auth.currentUser, newPassword);
      setSuccess('Password updated successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      if (err.code === 'auth/wrong-password') {
        setError('The current password you entered is incorrect.');
      } else {
        setError(err.message);
      }
    } finally {
      setIsPasswordUpdating(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="bg-slate-900 p-8 rounded-3xl border border-white/5 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-600/10 rounded-full -mr-32 -mt-32 blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row items-center gap-8">
          <div className="w-24 h-24 rounded-full bg-blue-600 flex items-center justify-center text-3xl font-black text-white shadow-xl shadow-blue-500/20 border-4 border-white/10 shrink-0">
            {employee?.name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || '?'}
          </div>
          <div>
            <h2 className="text-3xl font-black tracking-tighter text-white mr-2 uppercase">Account <span className="text-blue-500 italic">Security</span></h2>
            <p className="text-slate-500 text-[10px] font-black uppercase tracking-[0.4em] mt-2">Manage your credentials and access</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Profile Information */}
        <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center text-slate-500">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-widest">Public Profile</h3>
              <p className="text-[10px] text-slate-400 font-medium tracking-wide">Update your display preferences</p>
            </div>
          </div>

          <form onSubmit={handleUpdateProfile} className="space-y-6">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Display Name</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input 
                  type="text" 
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                  placeholder="Enter your name"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Official Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input 
                  disabled
                  type="email" 
                  value={user?.email || ''}
                  className="w-full pl-10 pr-4 py-3 bg-slate-100 border border-slate-200 rounded-xl text-sm text-slate-500 outline-none cursor-not-allowed"
                />
              </div>
            </div>

            <button 
              disabled={isUpdating}
              type="submit"
              className="w-full bg-slate-900 text-white font-black text-[10px] uppercase tracking-[0.2em] py-4 rounded-xl flex items-center justify-center gap-2 hover:bg-slate-800 transition-all disabled:opacity-50"
            >
              {isUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              Save Changes
            </button>
          </form>
        </div>

        {/* Password Security */}
        <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center text-amber-600">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-widest">Update Password</h3>
              <p className="text-[10px] text-amber-600 font-medium tracking-wide">Lasting security starts here</p>
            </div>
          </div>

          <form onSubmit={handleUpdatePassword} className="space-y-5">
            {otpMode ? (
              <>
                <div className="flex bg-slate-50 p-1 rounded-xl mb-4 border border-slate-200">
                  <button 
                    type="button"
                    onClick={() => { setOtpMode(false); setOtpStep('send'); setError(null); }}
                    className="flex-1 py-2 text-[9px] font-black uppercase tracking-widest rounded-lg transition-all text-slate-400"
                  >
                    Use Password
                  </button>
                  <button 
                    type="button"
                    className="flex-1 py-2 text-[9px] font-black uppercase tracking-widest rounded-lg transition-all bg-amber-600 text-white shadow-lg shadow-amber-200"
                  >
                    Security Code
                  </button>
                </div>

                <div className="text-center pb-2">
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-tight">
                    {otpStep === 'send' ? "We'll send a 6-digit code to verify your identity." :
                     otpStep === 'verify' ? "Enter the 6-digit code sent to your email." :
                     "Set your new secure password."}
                  </p>
                </div>

                {otpStep === 'send' && (
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Recipient Identity</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input 
                        disabled
                        type="email" 
                        value={user?.email || ''}
                        className="w-full pl-10 pr-4 py-3 bg-slate-100 border border-slate-200 rounded-xl text-sm text-slate-500 outline-none cursor-not-allowed"
                      />
                    </div>
                  </div>
                )}

                {otpStep === 'verify' && (
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">6-Digit Code</label>
                    <div className="relative">
                      <ShieldCheck className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input 
                        required
                        type="text" 
                        maxLength={6}
                        value={otpCode}
                        onChange={e => setOtpCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="000000"
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:border-transparent transition-all outline-none text-center text-xl font-black tracking-[1em]"
                      />
                    </div>
                    {mockOtp && (
                      <p className="mt-2 text-[10px] text-amber-600 font-bold text-center bg-amber-50 py-2 rounded-lg">
                        DEMO CODE: <span className="text-lg mx-1">{mockOtp}</span>
                      </p>
                    )}
                  </div>
                )}

                {otpStep === 'reset' && (
                  <>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">New Password</label>
                      <div className="relative">
                        <Shield className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input 
                          required
                          type="password" 
                          value={newPassword}
                          onChange={e => setNewPassword(e.target.value)}
                          className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                          placeholder="••••••••"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Confirm Password</label>
                      <div className="relative">
                        <Shield className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input 
                          required
                          type="password" 
                          value={confirmPassword}
                          onChange={e => setConfirmPassword(e.target.value)}
                          className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                          placeholder="••••••••"
                        />
                      </div>
                    </div>
                  </>
                )}
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <div className="flex justify-between items-center px-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Current Password</label>
                    <button 
                      type="button"
                      onClick={() => { setOtpMode(true); setOtpStep('send'); setError(null); }}
                      className="text-[10px] font-bold text-amber-600 hover:text-amber-700 uppercase"
                    >
                      Forgot?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input 
                      required
                      type="password" 
                      value={currentPassword}
                      onChange={e => setCurrentPassword(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:border-transparent transition-all outline-none"
                      placeholder="••••••••"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">New Password</label>
                  <div className="relative">
                    <Shield className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input 
                      required
                      type="password" 
                      value={newPassword}
                      onChange={e => setNewPassword(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                      placeholder="••••••••"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Confirm Password</label>
                  <div className="relative">
                    <Shield className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input 
                      required
                      type="password" 
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                      placeholder="••••••••"
                    />
                  </div>
                </div>
              </>
            )}

            <button 
              disabled={isPasswordUpdating}
              type="submit"
              className="w-full bg-amber-600 text-white font-black text-[10px] uppercase tracking-[0.2em] py-4 rounded-xl flex items-center justify-center gap-2 hover:bg-amber-700 transition-all shadow-lg shadow-amber-200 disabled:opacity-50"
            >
              {isPasswordUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
              {otpMode ? (
                otpStep === 'send' ? 'Request Security Code' :
                otpStep === 'verify' ? 'Verify Identity' :
                'Set New Password'
              ) : 'Update Security Code'}
            </button>
          </form>
        </div>
      </div>

      <AnimatePresence>
        {(error || success) && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className={`p-6 rounded-2xl flex items-center gap-4 ${error ? 'bg-rose-50 text-rose-700 border border-rose-100' : 'bg-emerald-50 text-emerald-700 border border-emerald-100'}`}
          >
            {error ? <AlertCircle className="w-5 h-5 shrink-0" /> : <CheckCircle className="w-5 h-5 shrink-0" />}
            <div className="text-sm font-bold tracking-tight">{error || success}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
