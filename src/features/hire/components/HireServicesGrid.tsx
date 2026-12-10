import React from 'react';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { formatCurrency } from '@/lib/utils';
import type { HireCategory, HireSkill } from '../types/hire.types';

const SECTOR_THUMBNAILS = [
  '/images/hire/consult-banner.jpg',
  '/images/hire/escrow-banner.jpg',
  '/images/hire/referral-banner.jpg',
] as const;

export interface HireServicesGridProps {
  categories: HireCategory[];
  searchQuery: string;
  selectedCategoryId: string;
  onSelectCategory?: (categoryId: string) => void;
  onResetFilters: () => void;
  onSelectSkill: (skill: HireSkill, category: HireCategory) => void;
}

export const HireServicesGrid: React.FC<HireServicesGridProps> = ({
  categories,
  searchQuery,
  selectedCategoryId,
  onSelectCategory,
  onResetFilters,
  onSelectSkill,
}) => {
  const q = searchQuery.trim().toLowerCase();

  // Default view: 1-column full-width on mobile, left-side image, zero icons
  if (!q && selectedCategoryId === 'all') {
    return (
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm sm:text-lg font-extrabold text-slate-950">
            Browse Service Sectors
          </h2>
          <span className="text-[11px] font-bold text-slate-500">
            {categories.length} sectors
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {categories.map((cat, idx) => {
            const minRate = Math.min(...cat.skills.map((s) => s.dailyRateMin));
            const thumb = SECTOR_THUMBNAILS[idx % SECTOR_THUMBNAILS.length];
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() =>
                  onSelectCategory
                    ? onSelectCategory(cat.id)
                    : onSelectSkill(cat.skills[0], cat)
                }
                className="group w-full text-left rounded-2xl border border-slate-200/90 bg-white overflow-hidden hover:border-[#0066ff] hover:shadow-md transition-all flex items-stretch min-h-[104px]"
              >
                {/* Left-side fast-loading image */}
                <div className="w-28 sm:w-32 shrink-0 bg-slate-100 relative overflow-hidden">
                  <img
                    src={thumb}
                    alt={cat.title}
                    loading="eager"
                    decoding="async"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>

                {/* Right-side content */}
                <div className="flex-1 p-3.5 flex flex-col justify-between gap-2 min-w-0">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0066ff]">
                        {cat.skills.length} trades
                      </span>
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-950 leading-snug group-hover:text-[#0066ff] transition-colors line-clamp-2">
                      {cat.title}
                    </h3>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                    <span className="text-xs sm:text-sm font-extrabold text-[#11a800]">
                      From {formatCurrency(minRate)}/day
                    </span>
                    <span className="rounded-xl bg-blue-50 group-hover:bg-[#0066ff] px-3 py-1 text-[11px] font-extrabold text-[#0066ff] group-hover:text-white transition-colors shrink-0">
                      Explore
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  // Filtered view: when user picks a sector or searches
  const visibleSections = categories
    .filter((cat) => selectedCategoryId === 'all' || cat.id === selectedCategoryId)
    .map((cat) => ({
      category: cat,
      skills: q
        ? cat.skills.filter(
            (s) =>
              s.name.toLowerCase().includes(q) ||
              s.shortDesc.toLowerCase().includes(q) ||
              cat.title.toLowerCase().includes(q)
          )
        : cat.skills,
    }))
    .filter((section) => section.skills.length > 0);

  if (visibleSections.length === 0) {
    return (
      <Card className="p-8 sm:p-10 text-center space-y-3 bg-white">
        <p className="text-base font-extrabold text-slate-900">
          No matching skilled services found
        </p>
        <p className="text-xs sm:text-sm text-slate-500">
          Try &quot;electrician&quot;, &quot;aircon&quot;, &quot;mechanic&quot;, or &quot;carpenter&quot;.
        </p>
        <Button pill variant="outline" leftIcon={<RotateCcw size={14} />} onClick={onResetFilters}>
          Show All Sectors
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onResetFilters}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0066ff] hover:underline"
        >
          <ArrowLeft size={14} /> All Service Sectors
        </button>
      </div>

      {visibleSections.map(({ category, skills }) => (
        <section key={category.id} className="space-y-3">
          <h2 className="text-sm sm:text-lg font-extrabold text-slate-950 flex items-center gap-2">
            <span>{category.title}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
              {skills.length}
            </span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {skills.map((skill, idx) => {
              const thumb = SECTOR_THUMBNAILS[idx % SECTOR_THUMBNAILS.length];
              return (
                <div
                  key={skill.id}
                  onClick={() => onSelectSkill(skill, category)}
                  className="group cursor-pointer rounded-2xl border border-slate-200/90 bg-white overflow-hidden hover:border-[#0066ff] hover:shadow-md transition-all flex items-stretch min-h-[100px]"
                >
                  <div className="w-24 sm:w-28 shrink-0 bg-slate-100 overflow-hidden">
                    <img
                      src={thumb}
                      alt={skill.name}
                      loading="eager"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 p-3.5 flex flex-col justify-between gap-2 min-w-0">
                    <div className="space-y-0.5">
                      <h3 className="text-xs sm:text-sm font-extrabold text-slate-950 leading-snug line-clamp-1 group-hover:text-[#0066ff] transition-colors">
                        {skill.name}
                      </h3>
                      <p className="text-[11px] sm:text-xs text-slate-500 leading-snug line-clamp-2">
                        {skill.shortDesc}
                      </p>
                    </div>

                    <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-extrabold text-[#11a800]">
                        {formatCurrency(skill.dailyRateMin)}/day
                      </span>
                      <span className="rounded-xl bg-blue-50 group-hover:bg-[#0066ff] px-3 py-1 text-[11px] font-extrabold text-[#0066ff] group-hover:text-white transition-colors shrink-0">
                        Book
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};
