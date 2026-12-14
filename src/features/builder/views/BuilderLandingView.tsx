import React, { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Blocks,
  Calculator,
  ExternalLink,
  Hammer,
  HardHat,
  Layers,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageContainer } from '@/components/layout';
import { formatCurrency } from '@/lib/utils';
import { useAppSelector } from '@/store/hooks';
import {
  createBuilderProject,
  deleteBuilderProject,
  listBuilderProjects,
} from '../api/builder.api';
import type { BuilderMode } from '../types/builder.types';

const TEMPLATES: {
  id: 'blank' | 'starter-house' | 'cafe' | 'garage';
  title: string;
  subtitle: string;
  badge: string;
  accent: string;
}[] = [
  {
    id: 'starter-house',
    title: '1-Bedroom Starter House',
    subtitle: '6×5m concrete slab, CHB walls, glass windows & GI roof',
    badge: 'Popular',
    accent: 'from-blue-600 to-sky-500',
  },
  {
    id: 'cafe',
    title: 'Corner Café / Store',
    subtitle: 'Wood & brick storefront with glass display & roof bay',
    badge: 'Business',
    accent: 'from-amber-500 to-orange-500',
  },
  {
    id: 'garage',
    title: 'Steel Carport / Bay',
    subtitle: '5×5m steel columns with GI roof & poured slab',
    badge: 'Quick',
    accent: 'from-slate-700 to-slate-500',
  },
  {
    id: 'blank',
    title: 'Blank 24×24m Lot',
    subtitle: 'Start from scratch with full creative freedom',
    badge: 'Sandbox',
    accent: 'from-emerald-600 to-teal-500',
  },
];

export const BuilderLandingView: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [selectedMode, setSelectedMode] = useState<BuilderMode>('STRATEGY');
  const [budgetInput, setBudgetInput] = useState('150000');

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ['builder', 'projects'],
    queryFn: listBuilderProjects,
    enabled: isAuthenticated,
  });

  const openInIsolatedTab = (projectId: string) => {
    const url = `${window.location.origin}/builder/studio/${projectId}`;
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (!win) {
      void navigate({ to: '/builder/studio/$projectId', params: { projectId } });
    }
  };

  const createMutation = useMutation({
    mutationFn: createBuilderProject,
    onSuccess: (project) => {
      void queryClient.invalidateQueries({ queryKey: ['builder', 'projects'] });
      toast.success('Site created! Opening isolated 3D Studio...');
      openInIsolatedTab(project.id);
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.error?.message ||
          'Could not connect to Builder Studio server. Make sure builder-api is running.'
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteBuilderProject,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['builder', 'projects'] });
      toast.success('Construction site deleted');
    },
    onError: () => {
      toast.error('Failed to delete site');
    },
  });

  const handleLaunchTemplate = (templateId: 'blank' | 'starter-house' | 'cafe' | 'garage') => {
    if (!isAuthenticated) {
      toast.info('Please log in to save and open your 3D construction site.');
      void navigate({ to: '/login' });
      return;
    }
    const parsedBudget = Number(budgetInput);
    createMutation.mutate({
      templateId,
      mode: selectedMode,
      targetBudgetPhp:
        selectedMode === 'STRATEGY' && Number.isFinite(parsedBudget) && parsedBudget >= 5000
          ? parsedBudget
          : null,
    });
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] pb-20">
      {/* Hero Banner */}
      <section className="bg-gradient-to-br from-[#002868] via-[#004aad] to-[#0066ff] text-white">
        <PageContainer className="py-10 sm:py-14">
          <div className="max-w-3xl space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-xs font-extrabold tracking-wide uppercase">
              <Blocks size={14} /> 3D Construction Simulator &amp; Planner
            </span>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight leading-tight">
              Design your build in 3D. Estimate cement, materials &amp; wages. Hire real pros.
            </h1>
            <p className="text-sm sm:text-base text-blue-100 leading-relaxed max-w-2xl">
              Build Roblox-style with CHB hollow blocks, wood, steel, glass, and GI roofing inside a
              dedicated 60 FPS studio tab—then send your Bill of Materials straight to verified{' '}
              <span className="font-bold text-white">Hire Pros</span>.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleLaunchTemplate('starter-house')}
                disabled={createMutation.isPending}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white text-[#004aad] text-sm font-black shadow-lg hover:bg-blue-50 active:scale-95 transition disabled:opacity-60"
              >
                <Plus size={18} />
                {createMutation.isPending ? 'Creating Site...' : 'Launch 3D Studio'}
              </button>
              <Link
                to="/hire"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white/15 hover:bg-white/25 text-white text-sm font-bold border border-white/25 transition"
              >
                <HardHat size={17} /> Browse Skilled Workers
              </Link>
            </div>
          </div>
        </PageContainer>
      </section>

      <PageContainer className="py-8 space-y-10">
        {/* Mode & Strategy Budget Selector */}
        <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-black text-slate-950 flex items-center gap-2">
              <Sparkles size={17} className="text-[#0066ff]" /> Choose Simulator Mode
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Play as a Site Manager with a PHP budget &amp; 5 construction phases, or freebuild in Creative mode.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedMode('STRATEGY')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold border transition ${
                selectedMode === 'STRATEGY'
                  ? 'bg-[#0066ff] border-[#0066ff] text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              Site Manager (Strategy)
            </button>
            <button
              type="button"
              onClick={() => setSelectedMode('CREATIVE')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold border transition ${
                selectedMode === 'CREATIVE'
                  ? 'bg-[#0066ff] border-[#0066ff] text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              Creative Sandbox
            </button>
            {selectedMode === 'STRATEGY' && (
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700">
                <span>Budget ₱</span>
                <input
                  type="number"
                  min={5000}
                  step={5000}
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className="w-24 bg-transparent font-black text-slate-950 focus:outline-none"
                />
              </label>
            )}
          </div>
        </section>

        {/* Starter Templates */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black text-slate-950">Start from a Blueprint Template</h2>
            <span className="text-xs font-semibold text-slate-500">Opens in a secure new tab</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                disabled={createMutation.isPending}
                onClick={() => handleLaunchTemplate(tpl.id)}
                className="group text-left bg-white rounded-3xl border border-slate-200 p-5 hover:border-[#0066ff] hover:shadow-md transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div
                      className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${tpl.accent} text-white flex items-center justify-center shadow-sm`}
                    >
                      <Layers size={20} />
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[10px] font-black uppercase">
                      {tpl.badge}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-950 group-hover:text-[#0066ff] transition">
                      {tpl.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">{tpl.subtitle}</p>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0066ff]">
                  Open Studio <ExternalLink size={13} />
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Saved Sites */}
        <section className="space-y-4">
          <h2 className="text-lg font-black text-slate-950">My Construction Sites</h2>

          {!isAuthenticated ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center">
              <p className="text-sm font-bold text-slate-800">
                Sign in to save your 3D blueprints and material estimates.
              </p>
              <Link
                to="/login"
                className="inline-flex mt-3 px-5 py-2.5 rounded-full bg-[#0066ff] text-white text-xs font-extrabold"
              >
                Log In
              </Link>
            </div>
          ) : isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="h-56 rounded-3xl bg-white border border-slate-200 animate-pulse" />
              ))}
            </div>
          ) : projects.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              No saved construction sites yet. Pick any template above to start building!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {projects.map((p) => {
                const total = p.estimatedMaterialPhp + p.estimatedLaborPhp;
                return (
                  <div
                    key={p.id}
                    className="bg-white rounded-3xl border border-slate-200 overflow-hidden flex flex-col justify-between shadow-sm"
                  >
                    <div>
                      <div className="h-36 bg-gradient-to-br from-slate-900 to-blue-950 relative overflow-hidden flex items-center justify-center">
                        {p.thumbnailUrl ? (
                          <img
                            src={p.thumbnailUrl}
                            alt={p.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Blocks size={36} className="text-blue-400/60" />
                        )}
                        <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-black/60 backdrop-blur text-[10px] font-extrabold text-white">
                          {p.mode === 'STRATEGY' ? 'Site Manager' : 'Creative'}
                        </span>
                        <span className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-black/60 backdrop-blur text-[10px] font-bold text-white">
                          {p.blockCount} blocks
                        </span>
                      </div>

                      <div className="p-4 space-y-1.5">
                        <h3 className="text-sm font-black text-slate-950 truncate">{p.title}</h3>
                        <p className="text-xs font-bold text-[#0066ff] flex items-center gap-1">
                          <Calculator size={13} />
                          Est. {formatCurrency(total)} ({p.estimatedDays}d)
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Updated {new Date(p.updatedAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>

                    <div className="px-4 pb-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openInIsolatedTab(p.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#0066ff] hover:bg-[#0052cc] text-white text-xs font-extrabold"
                      >
                        Open Studio <ExternalLink size={12} />
                      </button>
                      <Link
                        to="/hire"
                        search={{ projectId: p.id }}
                        className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-extrabold"
                        title="Hire Skilled Workers for this plan"
                      >
                        <Hammer size={13} /> Hire
                      </Link>
                      <button
                        type="button"
                        onClick={() => deleteMutation.mutate(p.id)}
                        disabled={deleteMutation.isPending}
                        className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600"
                        aria-label="Delete project"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </PageContainer>
    </div>
  );
};
