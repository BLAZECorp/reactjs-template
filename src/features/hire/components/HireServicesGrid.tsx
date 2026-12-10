import React from 'react';
import { CheckCircle2, ChevronRight, RotateCcw } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { formatCurrency } from '@/lib/utils';
import type { HireCategory, HireSkill } from '../types/hire.types';

export interface HireServicesGridProps {
  categories: HireCategory[];
  searchQuery: string;
  selectedCategoryId: string;
  onResetFilters: () => void;
  onSelectSkill: (skill: HireSkill, category: HireCategory) => void;
}

export const HireServicesGrid: React.FC<HireServicesGridProps> = ({
  categories,
  searchQuery,
  selectedCategoryId,
  onResetFilters,
  onSelectSkill,
}) => {
  const q = searchQuery.trim().toLowerCase();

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
          Show All Services
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {visibleSections.map(({ category, skills }) => (
        <section key={category.id} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-lg font-extrabold text-slate-950 flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-blue-50 flex items-center justify-center text-base">
                {category.emoji}
              </span>
              <span>{category.title}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                {skills.length}
              </span>
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4">
            {skills.map((skill) => (
              <div
                key={skill.id}
                onClick={() => onSelectSkill(skill, category)}
                className="group cursor-pointer rounded-2xl border border-slate-200/90 bg-white p-3 sm:p-4 hover:border-[#0066ff] hover:shadow-md transition-all flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-1.5">
                    <h3 className="text-xs sm:text-sm font-extrabold text-slate-950 leading-snug line-clamp-2 group-hover:text-[#0066ff] transition-colors">
                      {skill.name}
                    </h3>
                    <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-[#11a800] shrink-0">
                      <CheckCircle2 size={10} />
                      Vetted
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-500 leading-snug line-clamp-2">
                    {skill.shortDesc}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-end justify-between gap-1.5">
                  <div>
                    <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      From / day
                    </p>
                    <p className="text-xs sm:text-sm font-extrabold text-[#11a800]">
                      {formatCurrency(skill.dailyRateMin)}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-0.5 rounded-xl bg-blue-50 group-hover:bg-[#0066ff] px-2.5 py-1.5 text-[11px] font-extrabold text-[#0066ff] group-hover:text-white transition-colors shrink-0">
                    Book <ChevronRight size={12} />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};
