import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Coins } from 'lucide-react';

interface SuperPointsCoinWidgetProps {
  balance: number;
  cycleSeconds: number;
  dailyEarned: number;
  dailyLimit: number;
  awardBurstKey: number;
  lastAwarded: number;
  compact?: boolean;
}

export const SuperPointsCoinWidget: React.FC<SuperPointsCoinWidgetProps> = ({
  balance,
  cycleSeconds,
  dailyEarned,
  dailyLimit,
  awardBurstKey,
  lastAwarded,
  compact = false,
}) => {
  const progress = Math.min(1, Math.max(0, cycleSeconds / 60));
  const radius = compact ? 13 : 18;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  if (compact) {
    return (
      <div className="relative inline-flex items-center gap-2 rounded-full bg-slate-950/80 backdrop-blur border border-amber-400/40 px-2.5 py-1 text-white shadow-md">
        <div className="relative w-8 h-8 flex items-center justify-center">
          <svg className="w-8 h-8 -rotate-90" viewBox="0 0 32 32">
            <circle cx="16" cy="16" r={radius} stroke="rgba(255,255,255,0.2)" strokeWidth="2.5" fill="none" />
            <circle
              cx="16"
              cy="16"
              r={radius}
              stroke="#f59e0b"
              strokeWidth="2.5"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-500"
            />
          </svg>
          <Coins size={13} className="absolute text-amber-400" />
        </div>
        <div className="leading-tight pr-0.5">
          <div className="text-[11px] font-extrabold text-amber-300">{balance} SP</div>
          <div className="text-[9px] text-slate-300">{cycleSeconds}s / 60s</div>
        </div>

        <AnimatePresence>
          {awardBurstKey > 0 && (
            <motion.div
              key={awardBurstKey}
              initial={{ opacity: 0, y: 10, scale: 0.7 }}
              animate={{ opacity: 1, y: -26, scale: 1.1 }}
              exit={{ opacity: 0, y: -44, scale: 0.9 }}
              transition={{ duration: 1.1, ease: 'easeOut' }}
              className="pointer-events-none absolute -top-2 right-1 inline-flex items-center gap-1 rounded-full bg-amber-400 text-slate-950 px-2 py-0.5 text-[11px] font-black shadow-lg"
            >
              +{lastAwarded} Super Point!
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="relative rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-orange-50 p-4 space-y-3 shadow-xs">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
            <svg className="w-11 h-11 -rotate-90" viewBox="0 0 44 44">
              <circle cx="22" cy="22" r={radius} stroke="#fde68a" strokeWidth="3.5" fill="none" />
              <circle
                cx="22"
                cy="22"
                r={radius}
                stroke="#f59e0b"
                strokeWidth="3.5"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-500"
              />
            </svg>
            <Coins size={18} className="absolute text-amber-600" />
          </div>
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700">
              Super Points
            </div>
            <div className="text-xl font-black text-slate-950">{balance.toLocaleString()} SP</div>
          </div>
        </div>
        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-800">
          {cycleSeconds}s / 60s
        </span>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between text-[11px] font-semibold text-slate-600">
          <span>Scroll 1 min = +1 SP coin</span>
          <span>
            Today: {dailyEarned}/{dailyLimit}
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-amber-100 overflow-hidden">
          <div
            className="h-full bg-amber-500 rounded-full transition-all duration-500"
            style={{ width: `${Math.min(100, (dailyEarned / Math.max(1, dailyLimit)) * 100)}%` }}
          />
        </div>
      </div>

      <AnimatePresence>
        {awardBurstKey > 0 && (
          <motion.div
            key={awardBurstKey}
            initial={{ opacity: 0, y: 12, scale: 0.75 }}
            animate={{ opacity: 1, y: -18, scale: 1.08 }}
            exit={{ opacity: 0, y: -38, scale: 0.9 }}
            transition={{ duration: 1.2, ease: 'easeOut' }}
            className="pointer-events-none absolute top-2 right-3 inline-flex items-center gap-1 rounded-full bg-amber-500 text-white px-3 py-1 text-xs font-black shadow-lg"
          >
            <Coins size={13} /> +{lastAwarded} Super Point!
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
