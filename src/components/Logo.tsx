import React from 'react';

interface LogoProps {
  className?: string;
  variant?: 'full' | 'icon' | 'dark' | 'sidebar';
}

export default function Logo({ className = "h-12", variant = 'full' }: LogoProps) {
  if (variant === 'sidebar') {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        <div className="relative w-8 h-8 flex items-center justify-center">
           <div className="absolute inset-0 bg-gradient-to-br from-[#F3E2A4] to-[#B8860B] rounded shadow-sm" />
           <span className="relative z-10 text-[10px] font-black text-slate-950 tracking-tighter">RID</span>
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-black tracking-widest text-white uppercase leading-none">REVATHI</span>
          <span className="text-[6px] font-bold tracking-[0.2em] text-amber-500 uppercase leading-none mt-1">INFRA DEVELOPERS</span>
        </div>
      </div>
    );
  }
  if (variant === 'icon') {
    return (
      <div className={`relative flex items-center justify-center ${className} aspect-square`}>
        <div className="absolute inset-0 bg-gradient-to-br from-amber-400 via-amber-200 to-amber-500 rounded-lg shadow-inner shadow-black/20" />
        <span className="relative z-10 font-black text-slate-900 tracking-tighter">RID</span>
      </div>
    );
  }

  return (
    <div className={`flex flex-col items-center justify-center ${className} select-none`}>
      {/* RID Part with Metallic 3D Effect */}
      <div className="relative flex items-end">
        <div className="relative">
          <span className="text-6xl font-black italic tracking-tighter bg-clip-text text-transparent bg-gradient-to-b from-[#F3E2A4] via-[#B8860B] to-[#5C4033] drop-shadow-[0_2px_2px_rgba(0,0,0,0.5)]">
            R
          </span>
        </div>
        
        {/* The Skyline/Building Element integrated into I and D */}
        <div className="relative -ml-2 mb-[2px]">
           <div className="absolute left-1/2 -translate-x-1/2 bottom-0 w-8 h-14 bg-gradient-to-t from-slate-400 via-slate-200 to-white clip-path-skyline blur-[0.5px]" 
                style={{ clipPath: 'polygon(50% 0%, 100% 20%, 80% 20%, 80% 100%, 20% 100%, 20% 20%, 0% 20%)' }} />
           <span className="text-6xl font-black italic tracking-tighter bg-clip-text text-transparent bg-gradient-to-b from-[#F3E2A4] via-[#B8860B] to-[#5C4033] drop-shadow-[0_2px_2px_rgba(0,0,0,0.5)]">
            ID
          </span>
        </div>
      </div>
      
      {/* REVATHI Part - Gold Serif */}
      <div className="mt-2 leading-none text-center">
        <span className="text-3xl font-serif font-bold tracking-[0.15em] bg-clip-text text-transparent bg-gradient-to-b from-[#F3E2A4] via-[#B8860B] to-[#5C4033] block uppercase drop-shadow-sm">
          REVATHI
        </span>
        
        {/* INFRA DEVELOPERS with flanking lines */}
        <div className="flex items-center justify-center gap-3 mt-1.5 w-full">
          <div className="h-[1.5px] flex-1 bg-gradient-to-r from-transparent via-[#B8860B] to-[#F3E2A4]" />
          <span className="text-[8px] font-black tracking-[0.3em] text-[#F3E2A4] whitespace-nowrap uppercase">
            INFRA DEVELOPERS
          </span>
          <div className="h-[1.5px] flex-1 bg-gradient-to-l from-transparent via-[#B8860B] to-[#F3E2A4]" />
        </div>
        
        {/* INDIA PVT.LTD. - Bold White */}
        <span className="text-base font-black tracking-[0.05em] text-white block mt-2 drop-shadow-md">
          INDIA PVT.LTD.
        </span>
      </div>
    </div>
  );
}
