import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import Logo from './Logo';

interface SplashScreenProps {
  onComplete: () => void;
}

export default function SplashScreen({ onComplete }: SplashScreenProps) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const sequence = async () => {
      await new Promise(r => setTimeout(r, 800));
      setStep(1); // Logo appears
      
      await new Promise(r => setTimeout(r, 2000));
      onComplete();
    };
    sequence();
  }, [onComplete]);

  return (
    <div className="fixed inset-0 z-[1000] bg-slate-950 flex items-center justify-center overflow-hidden">
      {/* Structural Grid Background */}
      <div className="absolute inset-0 opacity-[0.03]" 
           style={{ 
             backgroundImage: `linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)`,
             backgroundSize: '40px 40px' 
           }} 
      />

      <div className="relative flex flex-col items-center">
        <AnimatePresence>
          {step >= 1 && (
            <motion.div
              initial={{ scale: 0.8, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            >
              <Logo className="h-64" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Loading Bar */}
        <div className="absolute bottom-[-140px] w-48 h-[2px] bg-white/5 rounded-full overflow-hidden">
          <motion.div
            initial={{ left: '-100%' }}
            animate={{ left: '100%' }}
            transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
            className="absolute top-0 bottom-0 w-1/2 bg-gradient-to-r from-transparent via-[#B8860B] to-transparent"
          />
        </div>
      </div>
    </div>
  );
}
