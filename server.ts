import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';
import { initializeApp, getApps, App } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import admin from 'firebase-admin';
import { initializeApp as initializeClientApp } from 'firebase/app';
import { 
  getFirestore as getClientFirestore, 
  collection, 
  addDoc, 
  query, 
  where, 
  getDocs, 
  deleteDoc, 
  Timestamp as ClientTimestamp,
  serverTimestamp
} from 'firebase/firestore';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('--- SERVER STARTING ---');
console.log('Environment:', process.env.NODE_ENV);
console.log('CWD:', process.cwd());

// Load Firebase Config safely
function getFirebaseConfig() {
  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      console.log('Firebase Config loaded for project:', config.projectId);
      return config;
    }
  } catch (error) {
    console.error('FAILED to load firebase-applet-config.json:', error);
  }
  return {};
}

const firebaseConfig = getFirebaseConfig();

// Initialize Client SDK (Fallback for Firestore)
const clientApp = initializeClientApp(firebaseConfig);
const clientDb = getClientFirestore(clientApp, firebaseConfig.firestoreDatabaseId || undefined);

// Lazy Firebase Admin Initialization
let _adminApp: App | null = null;
function getAdminApp() {
  if (!_adminApp && firebaseConfig.projectId) {
    try {
      const apps = getApps();
      if (apps.length > 0) {
        _adminApp = apps[0];
        console.log('Using existing Firebase Admin app.');
      } else {
        _adminApp = initializeApp({
          projectId: firebaseConfig.projectId,
          credential: admin.credential.applicationDefault()
        });
        console.log(`Firebase Admin initialized for project: ${firebaseConfig.projectId}`);
      }
    } catch (error) {
      console.warn('Firebase Admin initialized with projectId only (ADC fallback):', error);
      // Try fallback if credential.applicationDefault() fails
      try {
        _adminApp = initializeApp({
          projectId: firebaseConfig.projectId
        });
      } catch (fError) {
        console.error('CRITICAL: Admin SDK failed to initialize even with fallback:', fError);
      }
    }
  }
  return _adminApp;
}

// Global DB helper (Prefers Client SDK for OTPs to avoid Admin IAM issues)
const otpCollection = collection(clientDb, 'otps');

async function startServer() {
  const app = express();
  app.use(express.json());

  // Health check route
  app.get('/api/health', (req, res) => {
    return res.json({ 
      status: 'ok', 
      timestamp: new Date().toISOString(),
      env: process.env.NODE_ENV,
      firebaseReady: !!getAdminApp()
    });
  });

  // API Route for sending OTP
  app.post('/api/auth/send-otp', async (req, res) => {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });

    console.log('Request to send OTP to:', email);
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    try {
      // Use Client SDK to write - bypasses Admin IAM restrictions if rules allow
      await addDoc(otpCollection, {
        email,
        otp,
        expiresAt: expiresAt, // Client SDK handles Date objects
        createdAt: serverTimestamp()
      });

      // Send Email logic (Simplified)
      if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
        try {
          const transporter = nodemailer.createTransport({
            service: process.env.EMAIL_SERVICE || 'gmail',
            auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
          });
          
          await transporter.sendMail({
            from: `"Security Portal" <${process.env.EMAIL_USER}>`,
            to: email,
            subject: 'Your Password Reset OTP',
            text: `Your security code is: ${otp}. It expires in 10 minutes.`,
            html: `<div style="font-family: sans-serif; padding: 20px;"><h2>Security Verification</h2><p>Your code is: <b>${otp}</b></p></div>`
          });
          return res.json({ success: true, message: 'OTP sent to email.' });
        } catch (emailError: any) {
          console.error('Nodemailer Error:', emailError.message);
          
          if (emailError.message.includes('535-5.7.8') || emailError.code === 'EAUTH') {
            console.warn('--- GMAIL AUTHENTICATION TIP ---');
            console.warn('Your Gmail credentials were rejected. You likely need an "App Password".');
            console.warn('1. Enable 2FA on your Gmail account.');
            console.warn('2. Generate an "App Password" at https://myaccount.google.com/apppasswords');
            console.warn('3. Use that 16-character code in your EMAIL_PASS environment variable.');
            console.warn('-------------------------------');
          }

          // Fallback to Mock success so the user isn't stuck
          console.log(`[FALLBACK MOCK] OTP for ${email}: ${otp}`);
          return res.status(200).json({ 
            success: true, 
            message: 'Email service error (check server logs). Using simulated code for verification.',
            mockOtp: otp,
            emailError: (emailError.message.includes('535-5.7.8') || emailError.code === 'EAUTH') ? 'GMAIL_AUTH_FAILED' : 'EMAIL_SEND_FAILED'
          });
        }
      } else {
        console.log(`[MOCK OTP] ${email}: ${otp}`);
        return res.json({ success: true, message: 'OTP generated (Simulated).', mockOtp: otp });
      }
    } catch (error: any) {
      console.error('OTP Send Error:', error);
      return res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to send OTP.' });
    }
  });

  // API Route for verifying OTP
  app.post('/api/auth/verify-otp', async (req, res) => {
    const { email, otp } = req.body;
    if (!email || !otp) return res.status(400).json({ error: 'Email and OTP are required' });

    console.log(`Verifying OTP for ${email}...`);
    try {
      const q = query(otpCollection, where('email', '==', email), where('otp', '==', otp));
      const snapshot = await getDocs(q);
      
      console.log(`Found ${snapshot.size} matching OTP documents.`);
      let valid = false;
      const deletePromises: Promise<any>[] = [];
      
      snapshot.forEach((doc) => {
        const data = doc.data();
        let expires: Date;
        if (data.expiresAt && typeof data.expiresAt.toDate === 'function') {
          expires = data.expiresAt.toDate();
        } else {
          expires = new Date(data.expiresAt);
        }

        console.log(`Checking OTP doc ${doc.id}: expires at ${expires.toISOString()}, now is ${new Date().toISOString()}`);
        
        if (expires > new Date()) {
          valid = true;
        } else {
          console.warn(`OTP doc ${doc.id} has expired.`);
          deletePromises.push(deleteDoc(doc.ref)); // Delete expired ones as cleanup
        }
      });
      if (deletePromises.length > 0) await Promise.all(deletePromises);

      if (valid) {
        console.log(`OTP verification SUCCESS for ${email}`);
        return res.json({ success: true });
      } else {
        console.warn(`OTP verification FAILED for ${email}: No valid code found.`);
        return res.status(400).json({ error: 'INVALID_OTP', message: 'The security code you entered is invalid or expired.' });
      }
    } catch (error: any) {
      console.error('Verify OTP Error:', error.message || error);
      return res.status(500).json({ error: 'SERVER_ERROR', message: 'Verification system error. Please try again.' });
    }
  });

  // API Route for resetting password
  app.post('/api/auth/reset-password-otp', async (req, res) => {
    const { email, otp, newPassword } = req.body;
    if (!email || !otp || !newPassword) return res.status(400).json({ error: 'Missing required fields' });

    console.log(`Attempting password reset for ${email} with OTP...`);
    try {
      const adminApp = getAdminApp();
      if (!adminApp) {
        return res.status(500).json({ 
          error: 'CONFIG_ERROR', 
          message: 'Firebase Admin NOT initialized. Please check server configuration.' 
        });
      }

      // Verify OTP via Client SDK one last time
      const q = query(otpCollection, where('email', '==', email), where('otp', '==', otp));
      const snapshot = await getDocs(q);
      
      let valid = false;
      let docRef: any = null;
      snapshot.forEach((doc) => {
        const data = doc.data();
        let expires: Date;
        if (data.expiresAt && typeof data.expiresAt.toDate === 'function') {
          expires = data.expiresAt.toDate();
        } else {
          expires = new Date(data.expiresAt);
        }

        if (expires > new Date()) {
          valid = true;
          docRef = doc.ref;
        }
      });

      if (!valid) {
        console.warn(`Password reset FAILED for ${email}: OTP invalid at final check.`);
        return res.status(400).json({ error: 'INVALID_OTP', message: 'Verification code is invalid or expired.' });
      }

      // Update password via Admin SDK
      const auth = getAuth(adminApp);
      
      try {
        const userRecord = await auth.getUserByEmail(email);
        await auth.updateUser(userRecord.uid, { password: newPassword });
      } catch (authError: any) {
        const errStr = String(authError.message || authError || '').toLowerCase();
        const errCode = String(authError.code || '').toLowerCase();
        
        console.error('Detected Auth Error during password reset:', { errStr, errCode });

        // Broad detection for disabled API or permission issues
        if (
          errStr.includes('identitytoolkit') || 
          errStr.includes('permission_denied') ||
          errCode.includes('permission-denied') ||
          errCode.includes('insufficient-permission') ||
          errCode.includes('internal-error')
        ) {
          const apiLink = `https://console.developers.google.com/apis/api/identitytoolkit.googleapis.com/overview?project=${firebaseConfig.projectId}`;
          console.error('--- CRITICAL: API OR PERMISSION ISSUE ---');
          console.error('Enable Identity Toolkit API: ' + apiLink);
          console.error('------------------------------------------');
          
          return res.status(400).json({ 
            error: 'API_DISABLED',
            message: 'The password reset service (Identity Toolkit API) is not enabled or accessible in this project.',
            actionUrl: apiLink
          });
        }
        
        return res.status(500).json({ 
          error: 'AUTH_ERROR', 
          message: authError.message || 'The authentication service encountered an error.' 
        });
      }

      if (docRef) await deleteDoc(docRef);

      console.log(`Password reset SUCCESS for ${email}`);
      return res.json({ success: true, message: 'Password updated successfully.' });
    } catch (error: any) {
      console.error('Reset Password Global Error:', error.message || error);
      return res.status(500).json({ 
        error: 'SERVER_ERROR', 
        message: error.message || 'A server error occurred during password reset.' 
      });
    }
  });

  // Assets and SPA Logic
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.join(process.cwd(), 'dist');

  if (!isProd) {
    console.log('Initializing Vite dev middleware...');
    try {
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
      console.log('Vite middleware active.');
    } catch (vErr) {
      console.error('VITE STARTUP ERROR:', vErr);
      // Fallback to static if vite fails but dist exists
      if (fs.existsSync(distPath)) {
        console.warn('Vite failed, falling back to static dist serving.');
        app.use(express.static(distPath));
        app.get('*', (req, res) => res.sendFile(path.join(distPath, 'index.html')));
      } else {
        app.get('*', (req, res) => res.status(500).send('Vite initialization failed and dist not found.'));
      }
    }
  } else {
    console.log('Serving production build from:', distPath);
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (req, res) => res.sendFile(path.join(distPath, 'index.html')));
    } else {
      console.error('PRODUCTION ERROR: dist directory not found!');
      app.get('*', (req, res) => res.status(500).send('Production build not found. Please run build.'));
    }
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`--- SERVER LISTENING ON http://0.0.0.0:${PORT} ---`);
  });
}

startServer().catch(err => {
  console.error('FATAL SERVER ERROR:', err);
});
