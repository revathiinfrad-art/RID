/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Building, 
  CheckCircle2, 
  Clock, 
  CircleDollarSign, 
  TrendingUp,
  MapPin,
  Loader2,
  Bell,
  AlertCircle,
  Info,
  CheckCircle,
  X,
  LogOut,
  Timer,
  Camera,
  RefreshCw,
  UserCheck
} from 'lucide-react';
import { Project, PlotStatus, Notification, AttendanceRecord } from '../types';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, orderBy, limit, onSnapshot, addDoc, serverTimestamp, where, updateDoc, doc, getDocs } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { useFirebase } from '../lib/FirebaseProvider';
import Logo from '../components/Logo';

export default function Dashboard() {
  const navigate = useNavigate();
  const { isAdmin, employee, user } = useFirebase();
  const [projects, setProjects] = useState<Project[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Attendance State
  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null);
  const [recentAttendance, setRecentAttendance] = useState<AttendanceRecord[]>([]);
  const [clockingInProgress, setClockingInProgress] = useState(false);
  const todayDate = new Date().toISOString().split('T')[0];

  // Camera State
  const [showCamera, setShowCamera] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<{ lat: number; lng: number } | null>(null);

  const getCurrentLocation = (): Promise<{ lat: number; lng: number } | null> => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        console.warn("Geolocation not supported by this browser");
        resolve(null);
        return;
      }

      const options: PositionOptions = { 
        timeout: 10000, 
        enableHighAccuracy: true, 
        maximumAge: 0 
      };

      const successHandler = (position: GeolocationPosition) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude
        });
      };

      const errorHandler = (error: GeolocationPositionError) => {
        const errorDetails = {
          code: error.code,
          message: error.message,
          PERMISSION_DENIED: error.code === error.PERMISSION_DENIED,
          POSITION_UNAVAILABLE: error.code === error.POSITION_UNAVAILABLE,
          TIMEOUT: error.code === error.TIMEOUT,
        };
        
        console.error("Geolocation error detail:", errorDetails);

        // If high accuracy failed but wasn't a permission issue, try again with low accuracy
        if (options.enableHighAccuracy && error.code !== error.PERMISSION_DENIED) {
          console.log("Retrying geolocation with enableHighAccuracy: false");
          navigator.geolocation.getCurrentPosition(
            successHandler,
            (retryError) => {
              console.error("Geolocation retry failed:", {
                code: retryError.code,
                message: retryError.message
              });
              resolve(null);
            },
            { ...options, enableHighAccuracy: false, timeout: 5000 }
          );
        } else {
          resolve(null);
        }
      };

      navigator.geolocation.getCurrentPosition(successHandler, errorHandler, options);
    });
  };

  const startCamera = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert("Camera access is not supported by your browser or is blocked by your settings/security (needs HTTPS).");
      return;
    }
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: false 
      });
      console.log("Stream obtained:", mediaStream.id);
      setStream(mediaStream);
      setShowCamera(true);
    } catch (err) {
      console.error("Camera error:", err);
      alert("Please allow camera access to clock in/out. Error: " + (err as any).message);
    }
  };

  const stopCamera = () => {
    console.log("Stopping camera");
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    setShowCamera(false);
    setCapturedPhoto(null);
    setVideoPlaying(false);
  };

  const takePhoto = () => {
    console.log("Attempting to take photo");
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      
      if (video.readyState < 2) {
        console.warn("Video not ready yet", video.readyState);
        alert("Camera is still warming up. Please wait a second.");
        return;
      }

      const context = canvas.getContext('2d');
      if (context) {
        // Set fixed capture size
        const targetWidth = 480;
        const targetHeight = 640;
        canvas.width = targetWidth;
        canvas.height = targetHeight;

        // Calculate crop to maintain aspect ratio and center the image
        const videoWidth = video.videoWidth;
        const videoHeight = video.videoHeight;
        const videoAspect = videoWidth / videoHeight;
        const targetAspect = targetWidth / targetHeight;

        let sourceX = 0;
        let sourceY = 0;
        let sourceWidth = videoWidth;
        let sourceHeight = videoHeight;

        if (videoAspect > targetAspect) {
          sourceWidth = videoHeight * targetAspect;
          sourceX = (videoWidth - sourceWidth) / 2;
        } else {
          sourceHeight = videoWidth / targetAspect;
          sourceY = (videoHeight - sourceHeight) / 2;
        }

        // Draw and flip horizontally for mirror effect (since it's a selfie)
        context.save();
        context.translate(targetWidth, 0);
        context.scale(-1, 1);
        context.drawImage(video, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, targetWidth, targetHeight);
        context.restore();

        try {
          const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
          if (dataUrl && dataUrl.length > 1000) {
            setCapturedPhoto(dataUrl);
            console.log("Photo captured successfully, length:", dataUrl.length);
          } else {
            throw new Error("Captured image is invalid or empty");
          }
        } catch (err: any) {
          console.error("Capture processing error:", err);
          alert("Failed to process photo: " + err.message);
        }
      }
    } else {
      console.error("Camera components missing", { hasVideo: !!videoRef.current, hasCanvas: !!canvasRef.current });
      alert("Camera system error. Please refresh the page.");
    }
  };

  const handleClockInOut = async () => {
    console.log("Handle Clock In/Out triggered", { hasUser: !!user, hasEmployee: !!employee, hasPhoto: !!capturedPhoto, todayRecord });
    if (!user || !employee || !capturedPhoto) {
      console.warn("Clock in/out prerequisites missing");
      return;
    }
    setClockingInProgress(true);
    try {
      const location = await getCurrentLocation();
      if (!todayRecord) {
        // Clock In
        await addDoc(collection(db, 'attendance'), {
          employeeId: user.uid,
          employeeName: employee.name,
          date: todayDate,
          signInTime: serverTimestamp(),
          signOutTime: null,
          signInPhoto: capturedPhoto,
          signOutPhoto: null,
          signInLocation: location,
          signOutLocation: null,
          status: 'present'
        });
      } else if (!todayRecord.signOutTime) {
        // Clock Out
        await updateDoc(doc(db, 'attendance', todayRecord.id), {
          signOutTime: serverTimestamp(),
          signOutPhoto: capturedPhoto,
          signOutLocation: location
        });
      }
      stopCamera();
    } catch (error: any) {
      console.error("Clock in/out failed:", error);
      alert(`Clock ${!todayRecord ? 'in' : 'out'} failed: ${error.message || 'Unknown error'}`);
      handleFirestoreError(error, OperationType.WRITE, 'attendance');
    } finally {
      setClockingInProgress(false);
    }
  };

  // New Notification Form State
  const [showNotifModal, setShowNotifModal] = useState(false);
  const [newNotif, setNewNotif] = useState({
    title: '',
    message: '',
    type: 'info' as 'info' | 'success' | 'warning' | 'error'
  });
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!user) return;

    // Listen for projects
    const qProjects = query(collection(db, 'projects'), orderBy('createdAt', 'desc'), limit(5));
    const unsubscribeProjects = onSnapshot(qProjects, (snapshot) => {
      const projectsList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as Project));
      setProjects(projectsList);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'projects');
    });

    // Listen for notifications
    const qNotifs = query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(4));
    const unsubscribeNotifs = onSnapshot(qNotifs, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Notification[];
      setNotifications(data);
    }, (error) => {
      console.error("Dashboard notifications error:", error);
    });

    // Listen for today's attendance
    const qAttendance = query(
      collection(db, 'attendance'), 
      where('employeeId', '==', user.uid),
      where('date', '==', todayDate)
    );
    const unsubscribeAttendance = onSnapshot(qAttendance, (snapshot) => {
      if (!snapshot.empty) {
        const doc = snapshot.docs[0];
        setTodayRecord({ id: doc.id, ...doc.data() } as AttendanceRecord);
      } else {
        setTodayRecord(null);
      }
    }, (error) => {
      console.error("Today's attendance error:", error);
      handleFirestoreError(error, OperationType.LIST, 'attendance');
    });

    // Listen for recent attendance logs (Admin sees all, Staff sees own)
    const qRecentAttendance = isAdmin 
      ? query(collection(db, 'attendance'), orderBy('date', 'desc'), orderBy('signInTime', 'desc'), limit(6))
      : query(collection(db, 'attendance'), where('employeeId', '==', user.uid), orderBy('date', 'desc'), limit(6));
    
    const unsubscribeRecentAttendance = onSnapshot(qRecentAttendance, (snapshot) => {
      const logs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AttendanceRecord));
      setRecentAttendance(logs);
    }, (error) => {
      console.error("Attendance logs error:", error);
    });

    return () => {
      unsubscribeProjects();
      unsubscribeNotifs();
      unsubscribeAttendance();
      unsubscribeRecentAttendance();
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, [user, isAdmin]);

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !newNotif.title || !newNotif.message) return;

    setSending(true);
    try {
      await addDoc(collection(db, 'notifications'), {
        ...newNotif,
        isRead: false,
        createdAt: serverTimestamp(),
      });
      setShowNotifModal(false);
      setNewNotif({ title: '', message: '', type: 'info' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'notifications');
    } finally {
      setSending(false);
    }
  };

  const totalProjects = projects.length;
  const totalAvailable = projects.reduce((acc, p) => acc + (p.availablePlots || 0), 0);
  const totalPlots = projects.reduce((acc, p) => acc + (p.totalPlots || 0), 0);
  const percentSold = totalPlots > 0 ? Math.round(((totalPlots - totalAvailable) / totalPlots) * 100) : 0;

  const stats = [
    { label: 'Total Projects', value: totalProjects.toString(), icon: Building, color: 'bg-indigo-500' },
    { label: 'Available Plots', value: totalAvailable.toString(), icon: CheckCircle2, color: 'bg-emerald-500' },
    { label: 'Sold Units (%)', value: `${percentSold}%`, icon: Clock, color: 'bg-amber-500' },
    { label: 'Active Employees', value: 'Live', icon: CircleDollarSign, color: 'bg-rose-500' },
  ];

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 grayscale opacity-50 min-h-[60vh]">
        <Loader2 className="w-10 h-10 animate-spin text-amber-500" />
        <p className="mt-4 font-bold text-slate-900">Calculating stats...</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 relative">
      <AnimatePresence>
        {showCamera && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/90 backdrop-blur-sm p-4"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white rounded-3xl overflow-hidden shadow-2xl w-full max-w-md relative"
            >
              <div className="p-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Camera className="w-4 h-4 text-blue-600" />
                  <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-900">
                    Verification Photo Needed
                  </h3>
                </div>
                <button onClick={stopCamera} className="p-1 hover:bg-slate-200 rounded-full transition-colors">
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>

              <div className="aspect-[3/4] bg-slate-900 relative overflow-hidden flex items-center justify-center">
                {!videoPlaying && !capturedPhoto && (
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Initializing Lens...</p>
                  </div>
                )}
                
                {!capturedPhoto ? (
                  <video 
                    ref={el => {
                      if (el) {
                        (videoRef as any).current = el;
                        if (stream && el.srcObject !== stream) {
                          console.log("Attaching stream via callback ref");
                          el.srcObject = stream;
                          el.onplaying = () => setVideoPlaying(true);
                          el.onpause = () => setVideoPlaying(false);
                          el.play().catch(e => console.error("Callback ref play failed:", e));
                        }
                      }
                    }} 
                    autoPlay 
                    playsInline 
                    muted
                    className={`w-full h-full object-cover scale-x-[-1] ${!videoPlaying ? 'hidden' : 'block'}`}
                  />
                ) : (
                  <img 
                    src={capturedPhoto} 
                    alt="Captured" 
                    className="w-full h-full object-cover" 
                    referrerPolicy="no-referrer"
                  />
                )}
                
                <canvas ref={canvasRef} className="hidden" />

                <div className="absolute bottom-6 left-0 right-0 flex justify-center px-6">
                  {!capturedPhoto ? (
                    <button 
                      disabled={!videoPlaying}
                      onClick={takePhoto}
                      className="w-16 h-16 bg-white rounded-full border-4 border-blue-600 shadow-xl flex items-center justify-center active:scale-95 transition-transform disabled:opacity-50 disabled:scale-100"
                    >
                      <div className="w-10 h-10 bg-white rounded-full border-2 border-slate-200" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-4 w-full">
                      <button 
                        onClick={() => setCapturedPhoto(null)}
                        className="flex-1 bg-slate-800 text-white py-4 rounded-2xl font-bold text-[10px] uppercase tracking-widest flex items-center justify-center gap-2"
                      >
                        <RefreshCw className="w-4 h-4" />
                        Retake
                      </button>
                      <button 
                        disabled={clockingInProgress}
                        onClick={handleClockInOut}
                        className="flex-1 bg-blue-600 text-white py-4 rounded-2xl font-bold text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg shadow-blue-400/20"
                      >
                        {clockingInProgress ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                        Confirm
                      </button>
                    </div>
                  )}
                </div>
              </div>
              
              <div className="p-6 text-center">
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest leading-loose">
                  Please ensure your face is clearly visible.<br/>This photo will be logged for verification.
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 p-10 rounded-3xl border border-white/5 shadow-2xl relative overflow-hidden">
        {/* Brand Accent */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-600/10 rounded-full -mr-48 -mt-48 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-64 h-64 bg-blue-600/5 rounded-full -ml-32 -mb-32 blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center gap-10">
          <Logo className="h-28 md:h-32 drop-shadow-2xl" />
          <div className="h-16 w-px bg-white/10 hidden md:block" />
          <div>
            <h2 className="text-4xl font-black tracking-tighter text-white uppercase leading-none">
              Control <span className="text-amber-500 italic">Hub</span>
            </h2>
            <p className="text-slate-500 text-[10px] font-black uppercase tracking-[0.4em] mt-3">Infrastructure & Operations Management</p>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="hidden sm:block text-right mr-2">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Attendance Status</p>
            <p className="text-xs font-bold text-slate-900">
              {todayRecord ? (todayRecord.signOutTime ? 'Shift Completed' : 'Currently On-Duty') : 'Not Checked In'}
            </p>
          </div>
          
          <button 
            disabled={clockingInProgress || (todayRecord && !!todayRecord.signOutTime)}
            onClick={startCamera}
            className={`px-6 py-3 rounded-xl font-black text-[10px] uppercase tracking-[0.2em] transition-all flex items-center gap-2 shadow-lg disabled:opacity-50 ${
              !todayRecord 
                ? 'bg-blue-600 text-white shadow-blue-200 hover:bg-blue-700' 
                : (todayRecord.signOutTime 
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed shadow-none' 
                    : 'bg-rose-600 text-white shadow-rose-200 hover:bg-rose-700')
            }`}
          >
            {clockingInProgress ? <Loader2 className="w-4 h-4 animate-spin" /> : 
             !todayRecord ? <Timer className="w-4 h-4" /> : <LogOut className="w-4 h-4" />}
            {!todayRecord ? 'Clock In' : (todayRecord.signOutTime ? 'Clocked Out' : 'Clock Out')}
          </button>

          {isAdmin && (
            <button 
              onClick={() => navigate('/projects')}
              className="px-6 py-3 bg-slate-900 text-white rounded-xl font-black text-[10px] uppercase tracking-[0.2em] hover:bg-slate-800 transition-all shadow-lg shadow-slate-200 flex items-center gap-2"
            >
              + Add Project
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat) => (
          <div key={`stat-${stat.label}`} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-all group">
            <div className="flex items-center justify-between mb-4">
              <div className={`${stat.color.replace('500', '600')} w-10 h-10 rounded-lg flex items-center justify-center shadow-inner`}>
                <stat.icon className="text-white w-5 h-5" />
              </div>
              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded uppercase">Live</span>
            </div>
            <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest">{stat.label}</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-1 tracking-tight">{stat.value}</h3>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Attendance Log Card */}
        <div className="lg:col-span-12 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-8">
            <div className="p-4 bg-slate-50/50 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-slate-400" />
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                        {isAdmin ? 'Corporate Attendance Board' : 'Personal Attendance History'}
                    </h3>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-[9px] font-bold text-slate-400 uppercase">Status: Secure</span>
                  <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                </div>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/20">
                            <th className="px-6 py-4 text-[9px] font-black uppercase tracking-widest text-slate-400">Employee</th>
                            <th className="px-6 py-4 text-[9px] font-black uppercase tracking-widest text-slate-400">Date</th>
                            <th className="px-6 py-4 text-[9px] font-black uppercase tracking-widest text-slate-400">Sign In (Selfie & GPS)</th>
                            <th className="px-6 py-4 text-[9px] font-black uppercase tracking-widest text-slate-400">Sign Out (Selfie & GPS)</th>
                            <th className="px-6 py-4 text-[9px] font-black uppercase tracking-widest text-slate-400">Duration</th>
                            <th className="px-6 py-4 text-[9px] font-black uppercase tracking-widest text-slate-400">Status</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                        {recentAttendance.length === 0 ? (
                            <tr>
                                <td colSpan={isAdmin ? 6 : 5} className="px-6 py-10 text-center text-slate-400 italic text-xs">
                                    No attendance records found for this period.
                                </td>
                            </tr>
                        ) : recentAttendance.map((log) => {
                            const signInStr = log.signInTime?.toDate ? log.signInTime.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '---';
                            const signOutStr = log.signOutTime?.toDate ? log.signOutTime.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '---';
                            
                            let duration = '---';
                            if (log.signInTime?.toDate && log.signOutTime?.toDate) {
                              const diff = log.signOutTime.toDate().getTime() - log.signInTime.toDate().getTime();
                              const hours = Math.floor(diff / (1000 * 60 * 60));
                              const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                              duration = `${hours}h ${minutes}m`;
                            }

                            return (
                                <tr key={log.id} className="hover:bg-slate-50/50 transition-colors">
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-[10px]">
                                                {log.employeeName ? log.employeeName.charAt(0) : '?'}
                                            </div>
                                            <div>
                                                <p className="text-xs font-bold text-slate-900">{log.employeeName || 'Unknown Employee'}</p>
                                                <p className="text-[9px] text-slate-400 font-medium">{log.employeeId.substring(0, 8)}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-xs font-medium text-slate-600">{log.date}</td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col gap-2">
                                          <div className="flex items-center gap-2">
                                            <span className="px-2 py-1 bg-emerald-50 text-emerald-600 rounded-md text-[10px] font-bold border border-emerald-100 w-fit">
                                                {signInStr}
                                            </span>
                                            {log.signInLocation && (
                                              <a 
                                                href={`https://www.google.com/maps?q=${log.signInLocation.lat},${log.signInLocation.lng}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="p-1 text-blue-500 hover:bg-blue-50 rounded transition-colors"
                                                title="View Location"
                                              >
                                                <MapPin className="w-3 h-3" />
                                              </a>
                                            )}
                                          </div>
                                          {log.signInPhoto && (
                                            <img 
                                              src={log.signInPhoto} 
                                              alt="Check In" 
                                              className="w-12 h-16 object-cover rounded-lg border border-slate-200 shadow-sm transition-transform hover:scale-[4] hover:z-50 cursor-zoom-in" 
                                              referrerPolicy="no-referrer"
                                            />
                                          )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col gap-2">
                                          <div className="flex items-center gap-2">
                                            <span className={`px-2 py-1 rounded-md text-[10px] font-bold border w-fit ${log.signOutTime ? 'bg-slate-50 text-slate-600 border-slate-100' : 'bg-amber-50 text-amber-600 border-amber-100'}`}>
                                                {log.signOutTime ? signOutStr : 'ACTIVE'}
                                            </span>
                                            {log.signOutLocation && (
                                              <a 
                                                href={`https://www.google.com/maps?q=${log.signOutLocation.lat},${log.signOutLocation.lng}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="p-1 text-blue-500 hover:bg-blue-50 rounded transition-colors"
                                                title="View Location"
                                              >
                                                <MapPin className="w-3 h-3" />
                                              </a>
                                            )}
                                          </div>
                                          {log.signOutPhoto && (
                                            <img 
                                              src={log.signOutPhoto} 
                                              alt="Check Out" 
                                              className="w-12 h-16 object-cover rounded-lg border border-slate-200 shadow-sm transition-transform hover:scale-[4] hover:z-50 cursor-zoom-in" 
                                              referrerPolicy="no-referrer"
                                            />
                                          )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-xs font-mono text-slate-400">{duration}</td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-1.5">
                                            <div className={`w-1.5 h-1.5 rounded-full ${log.signOutTime ? 'bg-slate-300' : 'bg-emerald-500'}`} />
                                            <span className="text-[10px] font-bold text-slate-500 uppercase">{log.signOutTime ? 'Shift Done' : 'On Duty'}</span>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>

        {/* Recent Activity List */}
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm flex flex-col">
          <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
            <h3 className="font-bold text-xs uppercase tracking-widest text-slate-500">Recent Portfolio Activity</h3>
            <button 
              onClick={() => navigate('/projects')}
              className="text-blue-600 text-xs font-bold hover:text-blue-700 transition-colors"
            >
              Advanced Search
            </button>
          </div>
          <div className="flex-1 divide-y divide-slate-100">
            {projects.length === 0 ? (
               <div className="p-12 text-center text-slate-400 italic text-sm">No active projects found.</div>
            ) : projects.map((project) => {
              const progress = project.totalPlots > 0 
                ? Math.round(((project.totalPlots - (project.availablePlots || 0)) / project.totalPlots) * 100) 
                : 0;
              return (
                <div 
                  key={`recent-project-${project.id}`} 
                  onClick={() => navigate(`/projects/${project.id}`)}
                  className="p-5 flex items-center justify-between hover:bg-slate-50/80 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-slate-100 rounded-lg flex items-center justify-center text-slate-400 border border-slate-200 group-hover:border-blue-200 group-hover:bg-blue-50 transition-colors">
                      <Building className="w-6 h-6 group-hover:text-blue-600 transition-colors" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors">{project.name}</h4>
                      <div className="flex items-center gap-1.5 text-slate-400 text-[10px] font-mono mt-0.5">
                        <MapPin className="w-3 h-3" />
                        {project.location.toUpperCase()}
                      </div>
                    </div>
                  </div>
                  <div className="text-right hidden sm:block">
                    <div className="flex items-center gap-4 mb-2">
                       <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">{progress}% Allocated</span>
                       <div className="w-24 h-1.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                          <div 
                            className={`h-full rounded-full ${progress > 80 ? 'bg-rose-500' : 'bg-emerald-500'}`}
                            style={{ width: `${progress}%` }}
                          />
                       </div>
                    </div>
                    <p className="text-[10px] text-slate-400 font-medium">Valid until {new Date().toLocaleDateString()}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Quick Actions / Internal Note */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-slate-900 p-6 rounded-xl text-white shadow-xl flex flex-col justify-between h-48 border border-slate-800">
            <div>
              <p className="text-xs text-blue-400 font-bold mb-2 italic tracking-wide">Internal Operational Note</p>
              <p className="text-[11px] leading-relaxed text-slate-300 opacity-90">
                Quarterly report cycles end this Friday. Ensure all pending reservations are confirmed or released to avoid inventory locks.
              </p>
            </div>
            <button className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-lg text-[11px] transition-all shadow-lg shadow-blue-900/30">
              Download Quarterly PDF
            </button>
          </div>

          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col min-h-[300px]">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Live Alerts & Notifications</h3>
              <div className="flex -space-x-2">
                 {notifications.slice(0, 3).map((n, i) => (
                   <div key={`avatar-${n.id}`} className={`w-6 h-6 rounded-full border-2 border-white flex items-center justify-center text-[8px] font-bold ${
                     n.type === 'success' ? 'bg-emerald-500 text-white' :
                     n.type === 'error' ? 'bg-rose-500 text-white' : 'bg-blue-500 text-white'
                   }`}>
                     {n.type[0].toUpperCase()}
                   </div>
                 ))}
              </div>
            </div>
            
            <div className="space-y-4 flex-1">
              {notifications.length > 0 ? (
                notifications.map((n) => (
                  <div key={`dash-notif-${n.id}`} className="group flex gap-3 cursor-pointer" onClick={() => n.link && navigate(n.link)}>
                    <div className={`w-8 h-8 rounded-lg shrink-0 flex items-center justify-center ${
                      n.type === 'success' ? 'bg-emerald-50 text-emerald-600' :
                      n.type === 'error' ? 'bg-rose-50 text-rose-600' :
                      n.type === 'warning' ? 'bg-amber-50 text-amber-600' : 'bg-blue-50 text-blue-600'
                    }`}>
                      {n.type === 'success' ? <CheckCircle className="w-4 h-4" /> :
                       n.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <Info className="w-4 h-4" />}
                    </div>
                    <div className="flex-1 border-b border-slate-50 pb-3 group-last:border-0 grow">
                      <div className="flex justify-between items-start">
                        <p className="text-xs font-bold text-slate-900 group-hover:text-blue-600 transition-colors uppercase">{n.title}</p>
                        <span className="text-[9px] text-slate-400 font-medium">
                          {n.createdAt?.toDate ? n.createdAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Now'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">{n.message}</p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center py-10">
                  <Bell className="w-8 h-8 text-slate-200 mb-2" />
                  <p className="text-[10px] text-slate-400 font-medium italic">System is currently quiet.<br/>No pending alerts.</p>
                </div>
              )}
            </div>

            {isAdmin ? (
              <button 
                onClick={() => setShowNotifModal(true)}
                className="w-full mt-4 flex items-center justify-center gap-2 p-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 shadow-sm transition-all group"
              >
                <Bell className="w-4 h-4 text-blue-200" />
                <span className="text-xs font-bold uppercase tracking-widest">Post System Alert</span>
              </button>
            ) : (
              <button className="w-full mt-4 flex items-center justify-center gap-2 p-3 bg-slate-50 border border-slate-100 rounded-lg hover:border-blue-300 hover:bg-blue-50/30 transition-all group">
                <span className="text-xs font-bold text-slate-600 group-hover:text-blue-600">Enter Admin Control Center</span>
                <TrendingUp className="w-4 h-4 text-slate-300 group-hover:text-blue-400" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Manual Notification Modal */}
      <AnimatePresence>
        {showNotifModal && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowNotifModal(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200"
            >
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest">Broadcast Alert</h3>
                <button onClick={() => setShowNotifModal(false)} className="p-2 hover:bg-slate-200 rounded-full transition-colors">
                  <X className="w-4 h-4 text-slate-500" />
                </button>
              </div>

              <form onSubmit={handleSendNotification} className="p-6 space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Alert Title</label>
                  <input 
                    required
                    type="text" 
                    className="input" 
                    value={newNotif.title}
                    onChange={e => setNewNotif({...newNotif, title: e.target.value})}
                    placeholder="e.g., System Update, New Policy"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Description</label>
                  <textarea 
                    required
                    rows={3}
                    className="input resize-none" 
                    value={newNotif.message}
                    onChange={e => setNewNotif({...newNotif, message: e.target.value})}
                    placeholder="Detailed message for all staff members..."
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Alert Severity</label>
                  <div className="grid grid-cols-4 gap-2">
                    {['info', 'success', 'warning', 'error'].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setNewNotif({...newNotif, type: t as any})}
                        className={`py-2 rounded border text-[10px] font-bold uppercase transition-all ${
                          newNotif.type === t 
                            ? 'bg-slate-900 text-white border-slate-900' 
                            : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-4">
                  <button 
                    disabled={sending}
                    type="submit"
                    className="w-full py-4 bg-blue-600 text-white rounded-xl text-xs font-black uppercase tracking-[0.2em] shadow-lg shadow-blue-200 hover:bg-blue-700 disabled:opacity-50 transition-all flex items-center justify-center gap-3"
                  >
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bell className="w-4 h-4" />}
                    {sending ? 'Broadcasting...' : 'Dispatch Notification'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
