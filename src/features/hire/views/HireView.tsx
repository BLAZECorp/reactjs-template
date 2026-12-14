import React, { useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  BadgeCheck,
  Blocks,
  Calendar,
  ChevronRight,
  Receipt,
} from 'lucide-react';
import { PageContainer } from '@/components/layout';
import { useAppSelector } from '@/store/hooks';
import { cn, formatCurrency } from '@/lib/utils';
import { getBuilderProject } from '@/features/builder/api/builder.api';
import { HIRE_CATEGORIES } from '../data/hire.data';
import { HireHeroSection, type HireRateModeFilter } from '../components/HireHeroSection';
import { HireCategoryStrip } from '../components/HireCategoryStrip';
import { HireServicesGrid } from '../components/HireServicesGrid';
import { HireInfoSection } from '../components/HireInfoSection';
import { HireSampleBookingModal } from '../components/HireSampleBookingModal';
import {
  fetchMyHireBookings,
  fetchPublicWorkers,
  type PublicSkilledWorker,
} from '../api/hire.api';
import type { HireCategory, HireSkill } from '../types/hire.types';

const PROMO_BANNERS = [
  {
    id: 'escrow',
    badge: 'ESCROW PROTECTED',
    title: 'Zero Off-Platform Risk',
    image: '/images/hire/escrow-banner.jpg',
    gradient: 'from-[#002868]/90 via-[#003580]/75 to-[#0066ff]/65',
  },
  {
    id: 'consult',
    badge: 'FLEXIBLE QUOTES',
    title: 'Direct Rate or Site Visit',
    image: '/images/hire/consult-banner.jpg',
    gradient: 'from-[#064e3b]/90 via-[#0f766e]/75 to-[#11a800]/65',
  },
  {
    id: 'referral',
    badge: 'SUPER CREDITS',
    title: 'Earn 1%–0.1% Referral SC',
    image: '/images/hire/referral-banner.jpg',
    gradient: 'from-[#7c2d12]/90 via-[#c2410c]/75 to-[#ea580c]/65',
  },
] as const;

export const HireView: React.FC<{ projectId?: string }> = ({ projectId }) => {
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState(projectId ? 'construction' : 'all');

  const { data: attachedProject } = useQuery({
    queryKey: ['builder', 'project', projectId],
    queryFn: () => getBuilderProject(projectId!),
    enabled: Boolean(projectId && isAuthenticated),
  });
  const [rateModeFilter, setRateModeFilter] = useState<HireRateModeFilter>('ALL');
  const [activePromoIdx, setActivePromoIdx] = useState(0);
  const [modalState, setModalState] = useState<{
    open: boolean;
    category: HireCategory | null;
    skill: HireSkill | null;
    worker: PublicSkilledWorker | null;
  }>({
    open: false,
    category: null,
    skill: null,
    worker: null,
  });

  const { data: myBookings = [] } = useQuery({
    queryKey: ['hire', 'my-bookings'],
    queryFn: fetchMyHireBookings,
    enabled: isAuthenticated,
  });

  const { data: publicWorkers = [] } = useQuery({
    queryKey: ['hire', 'workers', selectedCategoryId, rateModeFilter],
    queryFn: () =>
      fetchPublicWorkers({
        ...(selectedCategoryId !== 'all' ? { categoryId: selectedCategoryId } : {}),
        ...(rateModeFilter !== 'ALL' ? { rateMode: rateModeFilter } : {}),
      }),
  });

  const filteredWorkers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return publicWorkers;
    return publicWorkers.filter((w) => {
      const fullName = `${w.firstName ?? ''} ${w.lastName ?? ''}`.toLowerCase();
      return (
        fullName.includes(q) ||
        (w.headline ?? '').toLowerCase().includes(q) ||
        w.skillIds.some((id) => id.toLowerCase().includes(q))
      );
    });
  }, [publicWorkers, searchQuery]);

  const totalSkillsCount = useMemo(
    () => HIRE_CATEGORIES.reduce((acc, cat) => acc + cat.skills.length, 0),
    []
  );

  const handleOpenBookingModal = (
    skill?: HireSkill,
    category?: HireCategory,
    worker?: PublicSkilledWorker
  ) => {
    setModalState({
      open: true,
      category: category ?? HIRE_CATEGORIES[0],
      skill: skill ?? HIRE_CATEGORIES[0].skills[0],
      worker: worker ?? null,
    });
  };

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#f8fafc] pb-24">
      <HireHeroSection
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        totalSkillsCount={totalSkillsCount}
        onOpenQuickSample={() => handleOpenBookingModal()}
        rateModeFilter={rateModeFilter}
        onRateModeFilterChange={setRateModeFilter}
      />

      <PageContainer className="py-4 sm:py-6 space-y-5 sm:space-y-6">
        {attachedProject && (
          <div className="rounded-3xl border border-blue-200 bg-gradient-to-r from-blue-50 to-sky-50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3.5">
              {attachedProject.thumbnailUrl ? (
                <img
                  src={attachedProject.thumbnailUrl}
                  alt={attachedProject.title}
                  className="w-16 h-16 rounded-2xl object-cover border border-blue-200 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-[#0066ff] text-white flex items-center justify-center shrink-0">
                  <Blocks size={24} />
                </div>
              )}
              <div className="space-y-0.5">
                <p className="text-[11px] font-black uppercase tracking-wider text-[#0066ff]">
                  Attached 3D Blueprint
                </p>
                <h3 className="text-sm sm:text-base font-black text-slate-950">
                  {attachedProject.title}
                </h3>
                <p className="text-xs text-slate-600">
                  Est.{' '}
                  <span className="font-extrabold text-slate-900">
                    {formatCurrency(
                      attachedProject.estimatedMaterialPhp + attachedProject.estimatedLaborPhp
                    )}
                  </span>{' '}
                  ({formatCurrency(attachedProject.estimatedLaborPhp)} wages •{' '}
                  {attachedProject.estimatedDays}d)
                  {attachedProject.bomSummary
                    ? ` • ${attachedProject.bomSummary.cementBags} cement bags, ${attachedProject.bomSummary.chbPcs} CHB`
                    : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleOpenBookingModal()}
              className="px-4 py-2.5 rounded-xl bg-[#0066ff] hover:bg-[#0052cc] text-white text-xs font-black shrink-0"
            >
              Book Pros for Blueprint
            </button>
          </div>
        )}

        {/* Sector Tabs */}
        <HireCategoryStrip
          categories={HIRE_CATEGORIES}
          selectedCategoryId={selectedCategoryId}
          onSelectCategory={setSelectedCategoryId}
        />

        {/* SuperMall-style Promo Banners with fast-loading images */}
        <div
          onScroll={(e) => {
            const el = e.currentTarget;
            const idx = Math.round(el.scrollLeft / Math.max(1, el.clientWidth * 0.72));
            setActivePromoIdx(Math.min(PROMO_BANNERS.length - 1, Math.max(0, idx)));
          }}
          className="flex sm:grid sm:grid-cols-3 gap-2.5 sm:gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1"
        >
          {PROMO_BANNERS.map((banner, idx) => {
            const isCurrent = idx === activePromoIdx;
            return (
              <div
                key={banner.id}
                className={cn(
                  'relative overflow-hidden snap-center min-w-[78%] sm:min-w-0 rounded-2xl p-4 text-white flex items-end justify-between transition-transform shrink-0 min-h-[96px] sm:min-h-[108px]',
                  isCurrent ? 'scale-100' : 'scale-[0.97] sm:scale-100 opacity-95 sm:opacity-100'
                )}
              >
                <img
                  src={banner.image}
                  alt={banner.title}
                  loading="eager"
                  decoding="async"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className={cn('absolute inset-0 bg-gradient-to-r', banner.gradient)} />
                <div className="relative z-10 space-y-0.5">
                  <span className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-white/90">
                    {banner.badge}
                  </span>
                  <div className="text-sm sm:text-base font-extrabold drop-shadow-xs">
                    {banner.title}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Active & Past Hire Bookings Strip */}
        {isAuthenticated && myBookings.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm sm:text-lg font-extrabold text-slate-950">
                My Bookings &amp; Receipts
              </h2>
              <span className="text-[11px] font-bold text-slate-500">{myBookings.length} total</span>
            </div>
            <div className="flex sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
              {myBookings.slice(0, 6).map((b) => (
                <Link
                  key={b.id}
                  to="/hire/$bookingId"
                  params={{ bookingId: b.id }}
                  className="snap-start min-w-[260px] sm:min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 hover:border-[#0066ff] hover:shadow-sm transition-all flex flex-col justify-between gap-2 shrink-0"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold text-[#0066ff]">{b.bookingCode}</div>
                      <div className="text-xs sm:text-sm font-extrabold text-slate-900">{b.skillName}</div>
                      <div className="text-[11px] text-slate-500">
                        {b.worker ? `${b.worker.firstName ?? ''} ${b.worker.lastName ?? ''}`.trim() : 'Specialist'}
                      </div>
                    </div>
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-blue-50 text-[#0066ff] shrink-0">
                      {b.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 pt-2 border-t border-slate-100">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> {b.startDate} ({b.durationDays}d)
                    </span>
                    <span className="inline-flex items-center gap-1 font-extrabold text-[#11a800]">
                      <Receipt className="w-3 h-3" /> {formatCurrency(b.receipt.totalAmountPhp)}
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Trip.com-Style Verified Skilled Specialists */}
        {filteredWorkers.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm sm:text-lg font-extrabold text-slate-950">
                Top Verified Specialists
              </h2>
              <span className="text-[11px] font-bold text-[#0066ff]">
                {filteredWorkers.length} available
              </span>
            </div>
            <div className="flex sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
              {filteredWorkers.map((w) => {
                const matchedCategory =
                  HIRE_CATEGORIES.find((c) => c.id === w.primaryCategoryId) ?? HIRE_CATEGORIES[0];
                const matchedSkill =
                  matchedCategory.skills.find((s) => w.skillIds.includes(s.id)) ??
                  matchedCategory.skills[0];
                return (
                  <div
                    key={w.workerId}
                    className="snap-start min-w-[270px] sm:min-w-0 rounded-2xl border border-slate-200/90 bg-white p-4 flex flex-col justify-between gap-3 hover:border-[#0066ff] hover:shadow-md transition-all shrink-0"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-extrabold text-slate-950 truncate">
                              {`${w.firstName ?? ''} ${w.lastName ?? ''}`.trim() || 'Specialist'}
                            </span>
                            <BadgeCheck className="w-4 h-4 text-[#0066ff] shrink-0" />
                          </div>
                          <p className="text-[11px] text-slate-500 line-clamp-1">
                            {w.headline || matchedCategory.title}
                          </p>
                        </div>

                        {/* Trip.com-style Numeric Score Pill */}
                        <div className="inline-flex items-center rounded-lg bg-[#003580] text-white px-2 py-1 text-xs font-extrabold shrink-0">
                          <span>{w.ratingAverage.toFixed(1)}/5</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold">
                          {w.verifiedJobsCount} Jobs
                        </span>
                        {w.distanceKm !== null && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold">
                            {w.distanceKm} km away
                          </span>
                        )}
                        {w.supportedRateModes.includes('CONSULTATION') && w.consultationFeePhp && (
                          <span className="rounded-full bg-blue-50 text-[#0066ff] px-2 py-0.5 font-bold">
                            Consult {formatCurrency(w.consultationFeePhp)}
                          </span>
                        )}
                      </div>

                      {w.portfolioUrls.length > 0 && (
                        <div className="flex gap-1.5 overflow-x-auto pt-1">
                          {w.portfolioUrls.slice(0, 4).map((url, idx) => (
                            <img
                              key={idx}
                              src={url}
                              alt="Portfolio"
                              className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-slate-400">
                          Daily Rate
                        </span>
                        <span className="text-sm font-extrabold text-[#11a800]">
                          {formatCurrency(w.dailyRatePhp)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenBookingModal(matchedSkill, matchedCategory, w)}
                        className="px-4 py-2 rounded-xl bg-[#0066ff] hover:bg-[#0052cc] text-white text-xs font-extrabold transition-colors"
                      >
                        Book Now
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <HireServicesGrid
          categories={HIRE_CATEGORIES}
          searchQuery={searchQuery}
          selectedCategoryId={selectedCategoryId}
          onSelectCategory={setSelectedCategoryId}
          onResetFilters={() => {
            setSearchQuery('');
            setSelectedCategoryId('all');
            setRateModeFilter('ALL');
          }}
          onSelectSkill={(skill, category) => handleOpenBookingModal(skill, category)}
        />

        <HireInfoSection />
      </PageContainer>

      <HireSampleBookingModal
        open={modalState.open}
        onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
        initialCategory={modalState.category}
        initialSkill={modalState.skill}
        initialWorker={modalState.worker}
      />
    </div>
  );
};
