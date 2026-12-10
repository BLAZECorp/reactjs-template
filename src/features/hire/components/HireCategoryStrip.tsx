import React from 'react';
import { LayoutGrid } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { HireCategory } from '../types/hire.types';

export interface HireCategoryStripProps {
  categories: HireCategory[];
  selectedCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
}

export const HireCategoryStrip: React.FC<HireCategoryStripProps> = ({
  categories,
  selectedCategoryId,
  onSelectCategory,
}) => {
  return (
    <div className="flex items-stretch gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar py-1 snap-x snap-mandatory">
      <button
        type="button"
        onClick={() => onSelectCategory('all')}
        className={cn(
          'snap-start inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-extrabold whitespace-nowrap shrink-0 transition-all',
          selectedCategoryId === 'all'
            ? 'bg-[#0066ff] text-white border-[#0066ff] shadow-sm'
            : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
        )}
      >
        <span
          className={cn(
            'w-6 h-6 rounded-lg flex items-center justify-center',
            selectedCategoryId === 'all' ? 'bg-white/20 text-white' : 'bg-blue-50 text-[#0066ff]'
          )}
        >
          <LayoutGrid size={13} />
        </span>
        <span>All Sectors</span>
      </button>

      {categories.map((cat) => {
        const active = selectedCategoryId === cat.id;
        return (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelectCategory(cat.id)}
            className={cn(
              'snap-start inline-flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-all',
              active
                ? 'bg-[#0066ff] text-white border-[#0066ff] shadow-sm'
                : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
            )}
          >
            <span
              className={cn(
                'w-6 h-6 rounded-lg flex items-center justify-center text-sm',
                active ? 'bg-white/20' : 'bg-slate-100'
              )}
            >
              {cat.emoji}
            </span>
            <span>{cat.shortLabel}</span>
            <span
              className={cn(
                'text-[10px] font-extrabold px-1.5 py-0.5 rounded-full',
                active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
              )}
            >
              {cat.skills.length}
            </span>
          </button>
        );
      })}
    </div>
  );
};
