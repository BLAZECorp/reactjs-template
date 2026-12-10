import React from 'react';
import { Briefcase, CalendarCheck, QrCode, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { PageContainer } from '@/components/layout';
import { cn } from '@/lib/utils';

export type HireRateModeFilter = 'ALL' | 'DIRECT_RATE' | 'CONSULTATION';

export interface HireHeroSectionProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  totalSkillsCount: number;
  onOpenQuickSample: () => void;
  rateModeFilter?: HireRateModeFilter;
  onRateModeFilterChange?: (mode: HireRateModeFilter) => void;
}

export const HireHeroSection: React.FC<HireHeroSectionProps> = ({
  searchQuery,
  onSearchChange,
  totalSkillsCount,
  onOpenQuickSample,
  rateModeFilter = 'ALL',
  onRateModeFilterChange,
}) => {
  return (
    <section className="relative">
      {/* Trip.com-style deep blue hero header */}
      <div className="bg-gradient-to-br from-[#003580] via-[#0052cc] to-[#0066ff] text-white pb-10 sm:pb-12 pt-4 sm:pt-7">
        <PageContainer className="space-y-3 sm:space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div className="space-y-1.5">
              <div className="inline-flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 backdrop-blur px-2.5 py-0.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-white">
                  <Briefcase size={11} />
                  LetsGrex Hire
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#11a800] px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold text-white">
                  <ShieldCheck size={11} />
                  Escrow &amp; QR Verified
                </span>
              </div>

              <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                Book Verified Skilled Pros Across {totalSkillsCount} Trades
              </h1>
            </div>

            <div className="hidden sm:flex items-center gap-4 text-xs text-blue-100 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <CalendarCheck size={14} className="text-emerald-300" /> Multi-Day Booking
              </span>
              <span className="inline-flex items-center gap-1.5">
                <QrCode size={14} className="text-emerald-300" /> Daily QR Attendance
              </span>
            </div>
          </div>
        </PageContainer>
      </div>

      {/* Overlapping Trip.com floating search & booking widget */}
      <PageContainer className="-mt-7 sm:-mt-8 relative z-20">
        <div className="rounded-2xl bg-white border border-slate-200/90 shadow-lg p-3 sm:p-4 space-y-2.5">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search electrician, aircon tech, mechanic, carpenter..."
                aria-label="Search skilled services"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:border-[#0066ff] focus:ring-2 focus:ring-blue-500/15"
              />
            </div>

            <button
              type="button"
              onClick={onOpenQuickSample}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0066ff] hover:bg-[#0052cc] text-white px-5 py-2.5 text-xs sm:text-sm font-extrabold shadow-xs transition-colors shrink-0"
            >
              <Sparkles size={14} />
              <span>Book a Pro</span>
            </button>
          </div>

          {onRateModeFilterChange && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
              {(
                [
                  { id: 'ALL', label: 'All Booking Modes' },
                  { id: 'DIRECT_RATE', label: 'Direct Daily Rate' },
                  { id: 'CONSULTATION', label: 'Site Consultation' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onRateModeFilterChange(tab.id)}
                  className={cn(
                    'px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors',
                    rateModeFilter === tab.id
                      ? 'bg-blue-50 text-[#0066ff] border border-blue-200'
                      : 'text-slate-500 hover:bg-slate-100 border border-transparent'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </PageContainer>
    </section>
  );
};
