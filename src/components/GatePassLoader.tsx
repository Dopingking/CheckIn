import React from 'react';

interface GatePassLoaderProps {
  label?: string;
  sublabel?: string;
  size?: 'sm' | 'md' | 'lg';
  fullScreen?: boolean;
  inline?: boolean;
}

export const GatePassLoader: React.FC<GatePassLoaderProps> = ({
  label = 'AUTHENTICATING...',
  sublabel,
  size = 'md',
  fullScreen = false,
  inline = false,
}) => {
  const isSm = size === 'sm';
  const isLg = size === 'lg';

  const boxSizeClass = isSm ? 'w-8 h-8' : isLg ? 'w-20 h-20' : 'w-14 h-14';
  const cornerSizeClass = isSm ? 'w-2 h-2 border-[2px]' : isLg ? 'w-4 h-4 border-[3px]' : 'w-3 h-3 border-[2.5px]';

  const animationContent = (
    <div className="flex flex-col items-center justify-center gap-3">
      {/* QR Corner-Bracket Scan Motif */}
      <div className={`relative ${boxSizeClass} rounded-xl bg-[#161B26] border border-slate-700/80 flex items-center justify-center overflow-hidden shadow-md group`}>
        {/* Four Corner Brackets */}
        <div className={`absolute top-1 left-1 ${cornerSizeClass} border-t border-l border-[#E8A33D] rounded-tl-[3px]`} />
        <div className={`absolute top-1 right-1 ${cornerSizeClass} border-t border-r border-[#E8A33D] rounded-tr-[3px]`} />
        <div className={`absolute bottom-1 left-1 ${cornerSizeClass} border-b border-l border-[#E8A33D] rounded-bl-[3px]`} />
        <div className={`absolute bottom-1 right-1 ${cornerSizeClass} border-b border-r border-[#E8A33D] rounded-br-[3px]`} />

        {/* Center Target Dot */}
        <div className="w-1.5 h-1.5 rounded-full bg-[#E8A33D]/60 animate-ping" />

        {/* Animated Amber Scan Line sweeping vertically */}
        <div className="absolute inset-x-1 h-0.5 bg-[#E8A33D] shadow-[0_0_8px_#E8A33D] animate-scan-beam" />
      </div>

      {/* Label and Sublabel */}
      {(label || sublabel) && (
        <div className="text-center space-y-0.5">
          {label && (
            <div className="font-mono font-bold text-xs uppercase tracking-wider text-[#1C2333]">
              {label}
            </div>
          )}
          {sublabel && (
            <div className="text-[11px] text-slate-500 font-mono">
              {sublabel}
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (inline) {
    return (
      <div className="inline-flex items-center gap-2">
        <div className="relative w-4 h-4 rounded bg-[#161B26] border border-slate-700 overflow-hidden flex-shrink-0">
          <div className="absolute inset-x-0.5 h-[2px] bg-[#E8A33D] shadow-[0_0_4px_#E8A33D] animate-scan-beam" />
        </div>
        {label && <span className="font-mono font-bold text-xs">{label}</span>}
      </div>
    );
  }

  if (fullScreen) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#F1F4F6]/90 backdrop-blur-sm animate-in fade-in duration-150">
        {animationContent}
      </div>
    );
  }

  return (
    <div className="py-8 flex items-center justify-center w-full">
      {animationContent}
    </div>
  );
};
