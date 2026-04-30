/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, ReactNode, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Building2, 
  LayoutDashboard, 
  Map, 
  Users, 
  LogOut, 
  Bell, 
  Search,
  Menu,
  X,
  Clock,
  CheckCircle2,
  AlertCircle,
  User
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { BRAND_NAME, COLORS } from '../constants';
import { collection, query, orderBy, limit, onSnapshot, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Notification } from '../types';

interface LayoutProps {
  children: ReactNode;
  user: any;
  onLogout: () => void;
}

import Logo from './Logo';

// ... existing props/interface ...

export default function Layout({ children, user, onLogout }: LayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    // Listen for notifications
    const q = query(
      collection(db, 'notifications'), 
      orderBy('createdAt', 'desc'), 
      limit(5)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Notification[];
      setNotifications(data);
    }, (error) => {
      console.error("Error fetching notifications:", error);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const navItems = [
    { icon: LayoutDashboard, label: 'Dashboard', path: '/' },
    { icon: Map, label: 'Projects', path: '/projects' },
    { icon: Users, label: 'Employees', path: '/employees' },
    { icon: User, label: 'Profile Settings', path: '/profile' },
  ];

  return (
    <div className="min-h-screen bg-[var(--color-brand-bg)] flex font-sans text-slate-900 overflow-hidden relative">
      {/* Decorative texture to simulate the image's feel */}
      <div className="absolute inset-0 opacity-[0.15] pointer-events-none mix-blend-overlay"
           style={{ 
             backgroundImage: `url('https://www.transparenttextures.com/patterns/natural-paper.png')`
           }} 
      />
      
      {/* Sidebar */}
      <motion.aside 
        initial={false}
        animate={{ 
          width: isSidebarOpen ? (window.innerWidth < 1024 ? '100%' : '16rem') : (window.innerWidth < 1024 ? '0' : '5rem'),
          x: isSidebarOpen ? 0 : (window.innerWidth < 1024 ? -300 : 0)
        }}
        className={`bg-slate-900 text-white fixed lg:static inset-y-0 left-0 z-50 transition-all duration-300 ease-in-out flex flex-col shrink-0 overflow-hidden shadow-2xl lg:shadow-none`}
      >
        <div className="p-6 border-b border-slate-700 flex items-center justify-between">
          <div className={`flex items-center gap-3 overflow-hidden ${!isSidebarOpen && 'lg:opacity-0'}`}>
            <Logo variant="sidebar" className="h-8" />
            <h1 className="text-xl font-black tracking-tighter text-white whitespace-nowrap">
              Portal
            </h1>
          </div>
          <button 
            onClick={() => setIsSidebarOpen(false)}
            className="lg:hidden p-1.5 hover:bg-slate-800 rounded-lg text-slate-400"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-2 overflow-y-auto overflow-x-hidden">
          <div className={`text-[10px] font-bold text-slate-500 uppercase px-2 mb-2 tracking-widest transition-opacity duration-300 ${!isSidebarOpen && 'lg:opacity-0'}`}>
            Management
          </div>
          {navItems.map((item) => (
            <button
              key={item.label}
              onClick={() => navigate(item.path)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all group font-medium text-sm relative ${
                location.pathname === item.path 
                  ? 'bg-blue-600 text-white shadow-md' 
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <item.icon className={`w-4 h-4 shrink-0 ${location.pathname === item.path ? 'text-white' : 'text-slate-500 group-hover:text-blue-400'} transition-colors`} />
              <span className={`transition-opacity duration-300 whitespace-nowrap ${!isSidebarOpen && 'lg:opacity-0'}`}>
                {item.label}
              </span>
              {!isSidebarOpen && (
                <div className="absolute left-full ml-4 px-2 py-1 bg-slate-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-[70] hidden lg:block">
                  {item.label}
                </div>
              )}
            </button>
          ))}
        </nav>

        <div className="p-4 bg-slate-950/50 border-t border-slate-800">
          <div className="flex items-center gap-3 p-2 rounded-xl mb-2 overflow-hidden">
            <div className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center text-lg shadow-inner border border-slate-600 shrink-0">
              {user.username?.[0]?.toUpperCase() || '👤'}
            </div>
            <div className={`flex-1 min-w-0 transition-opacity duration-300 ${!isSidebarOpen && 'lg:opacity-0'}`}>
              <p className="text-sm font-semibold truncate text-slate-200">{user.username}</p>
              <p className="text-[10px] text-slate-500 font-mono uppercase tracking-wider">{user.role}</p>
            </div>
          </div>
          <button 
            onClick={onLogout}
            className={`w-full flex items-center gap-3 px-3 py-2 text-slate-500 hover:text-rose-400 transition-all text-xs font-bold uppercase tracking-widest overflow-hidden whitespace-nowrap`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className={`transition-opacity duration-300 ${!isSidebarOpen && 'lg:opacity-0'}`}>Sign Out</span>
          </button>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-full bg-transparent min-w-0 relative z-10">
        {/* Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-8 flex items-center justify-between shadow-sm shrink-0">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 hover:bg-slate-100 rounded-lg transition-colors group"
              title={isSidebarOpen ? "Collapse Sidebar" : "Expand Sidebar"}
            >
              <Menu className={`w-5 h-5 text-slate-600 group-hover:text-blue-600 transition-transform ${isSidebarOpen ? 'rotate-180' : ''}`} />
            </button>
            <h2 className="text-lg font-semibold text-slate-700 italic tracking-tight hidden sm:block">
              {location.pathname === '/' ? 'Dashboard Overview' : 'Live Portfolio'}
            </h2>
          </div>

          <div className="flex items-center gap-6">
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-400 focus-within:border-blue-500/50 focus-within:bg-white transition-all w-64">
              <Search className="w-4 h-4" />
              <input 
                type="text" 
                placeholder="Search resources..." 
                className="bg-transparent border-none focus:ring-0 text-xs placeholder:text-slate-400 w-full"
              />
            </div>
            <div className="h-8 w-[1px] bg-slate-200"></div>
            <div className="relative" ref={dropdownRef}>
              <button 
                onClick={() => setShowNotifications(!showNotifications)}
                className={`p-2 rounded-lg relative transition-colors ${showNotifications ? 'bg-blue-50 text-blue-600' : 'text-slate-400 hover:text-blue-600 hover:bg-blue-50'}`}
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-2 right-2 w-2 h-2 bg-rose-500 rounded-full border-2 border-white animate-pulse"></span>
                )}
              </button>

              <AnimatePresence>
                {showNotifications && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 10 }}
                    className="absolute right-0 mt-3 w-80 bg-white rounded-xl shadow-2xl border border-slate-200 z-[100] overflow-hidden"
                  >
                    <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900">Notifications</h3>
                      <button className="text-[10px] text-blue-600 font-bold hover:underline">Mark all read</button>
                    </div>

                    <div className="max-h-[400px] overflow-y-auto">
                      {notifications.length > 0 ? (
                        <div className="divide-y divide-slate-50">
                          {notifications.map((notification) => (
                            <button
                              key={notification.id}
                              className="w-full p-4 hover:bg-slate-50 text-left transition-colors flex gap-3 group"
                              onClick={() => {
                                if (notification.link) navigate(notification.link);
                                setShowNotifications(false);
                              }}
                            >
                              <div className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center ${
                                notification.type === 'success' ? 'bg-emerald-50 text-emerald-600' :
                                notification.type === 'warning' ? 'bg-amber-50 text-amber-600' :
                                notification.type === 'error' ? 'bg-rose-50 text-rose-600' : 'bg-blue-50 text-blue-600'
                              }`}>
                                {notification.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> :
                                 notification.type === 'warning' ? <AlertCircle className="w-4 h-4" /> :
                                 notification.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
                              </div>
                              <div className="flex-1">
                                <p className="text-xs font-bold text-slate-900 group-hover:text-blue-600 transition-colors">{notification.title}</p>
                                <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">{notification.message}</p>
                                <div className="flex items-center gap-1 mt-2 text-[9px] text-slate-400 font-medium">
                                  <Clock className="w-3 h-3" />
                                  {notification.createdAt?.toDate ? notification.createdAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}
                                </div>
                              </div>
                              {!notification.isRead && (
                                <div className="w-1.5 h-1.5 rounded-full bg-blue-600 self-center"></div>
                              )}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="p-8 text-center">
                          <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3 text-slate-300">
                            <Bell className="w-6 h-6" />
                          </div>
                          <p className="text-xs text-slate-400 font-medium italic">All caught up! No new notifications.</p>
                        </div>
                      )}
                    </div>
                    
                    <div className="p-3 border-t border-slate-100 bg-slate-50 text-center">
                      <button className="text-[10px] font-bold text-slate-500 hover:text-slate-700 transition-colors uppercase tracking-widest">
                        View Archive
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <div className="flex-1 p-6 overflow-auto">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            {children}
          </motion.div>
        </div>
      </main>
    </div>
  );
}
