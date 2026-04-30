/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import ProjectDetail from './pages/ProjectDetail';
import Employees from './pages/Employees';
import Profile from './pages/Profile';
import Layout from './components/Layout';
import SplashScreen from './components/SplashScreen';
import { FirebaseProvider, useFirebase } from './lib/FirebaseProvider';
import { auth } from './lib/firebase';
import { signOut } from 'firebase/auth';
import { Shield } from 'lucide-react';

function AppRoutes() {
  const { user, employee, loading } = useFirebase();
  const [showSplash, setShowSplash] = React.useState(true);

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error("Sign out error", err);
    }
  };

  if (showSplash) {
    return <SplashScreen onComplete={() => setShowSplash(false)} />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-blue-600/30 border-t-blue-600 rounded-full animate-spin" />
          <p className="text-slate-400 text-[10px] uppercase tracking-[0.2em] font-bold">Initializing Portal</p>
        </div>
      </div>
    );
  }

  // Handle Password Reset Mode - Stay on Login if reset link is clicked
  const isResetMode = 
    window.location.search.includes('mode=resetPassword') || 
    window.location.search.includes('mode=recoverEmail') ||
    window.location.hash.includes('mode=resetPassword') || 
    window.location.hash.includes('mode=recoverEmail');

  if (user && !employee && !isResetMode) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-24 h-24 bg-rose-500/10 rounded-[2.5rem] flex items-center justify-center mb-8 border border-rose-500/20 shadow-[0_0_40px_rgba(244,63,94,0.1)]">
          <Shield className="w-10 h-10 text-rose-500" />
        </div>
        <h1 className="text-3xl font-black tracking-tighter text-white mb-3 uppercase italic">Access <span className="text-rose-500">Denied</span></h1>
        <div className="space-y-4 max-w-sm mb-10">
          <p className="text-slate-400 text-sm leading-relaxed">
            Your employee record has been deactivated or removed by an administrator.
          </p>
          <div className="p-3 bg-white/5 rounded-xl border border-white/10">
            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest leading-none">Security Protocol</p>
            <p className="text-xs text-slate-300 mt-2 font-mono">{user.email}</p>
          </div>
        </div>
        <button 
          onClick={handleLogout}
          className="group relative px-10 py-4 bg-white text-slate-950 text-xs font-black uppercase tracking-[0.2em] rounded-2xl hover:bg-rose-500 hover:text-white transition-all duration-300 shadow-xl"
        >
          <span className="relative z-10 flex items-center gap-2">
            Exit Portal <span className="text-[10px] opacity-50">→</span>
          </span>
        </button>
      </div>
    );
  }

  return (
    <Router>
      {(!user || isResetMode) ? (
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      ) : (
        <Layout user={employee || { username: user.email?.split('@')[0], role: 'staff' }} onLogout={handleLogout}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/projects/:id" element={<ProjectDetail />} />
            <Route path="/employees" element={<Employees />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      )}
    </Router>
  );
}

export default function App() {
  return (
    <FirebaseProvider>
      <AppRoutes />
    </FirebaseProvider>
  );
}

