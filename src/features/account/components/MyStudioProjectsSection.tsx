import React, { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Blocks,
  Calculator,
  ExternalLink,
  Hammer,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatCurrency } from '@/lib/utils';
import {
  deleteBuilderProject,
  listBuilderProjects,
} from '@/features/builder/api/builder.api';
import type { BuilderProject } from '@/features/builder/types/builder.types';

export const MyStudioProjectsSection: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const { data: projects = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['builder', 'projects'],
    queryFn: listBuilderProjects,
    staleTime: 30_000,
  });

  const deleteMutation = useMutation({
    mutationFn: deleteBuilderProject,
    onSuccess: (_, id) => {
      queryClient.setQueryData<BuilderProject[]>(['builder', 'projects'], (prev = []) =>
        prev.filter((p) => p.id !== id)
      );
      setConfirmDeleteId(null);
      toast.success('Construction site deleted');
    },
    onError: () => {
      toast.error('Could not delete construction site');
    },
  });

  const openInStudioTab = (projectId: string) => {
    const url = `${window.location.origin}/builder/studio/${projectId}`;
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (!win) {
      void navigate({ to: '/builder/studio/$projectId', params: { projectId } });
    }
  };

  return (
    <section className="bg-white rounded-3xl border border-slate-200 p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-extrabold text-slate-950">Construction Studio</h2>
            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#0066ff] text-xs font-extrabold">
              {projects.length}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Your saved 3D construction sites, material estimates, and blueprints.
          </p>
        </div>

        <Link
          to="/builder"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0066ff] text-white text-xs font-extrabold hover:bg-[#0052cc] transition"
        >
          <Plus size={14} />
          New Site
        </Link>
      </div>

      {isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 flex items-center justify-between gap-4 text-xs">
          <span className="font-bold text-rose-800">
            Could not load saved construction sites. Check builder-api connection.
          </span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
          >
            Retry
          </button>
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="h-56 rounded-2xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl bg-slate-50 border border-slate-100 p-8 text-center">
          <Blocks size={28} className="mx-auto text-slate-400 mb-2" />
          <p className="text-sm font-bold text-slate-800">No construction sites saved yet</p>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Open the 3D Construction Simulator to design a build and estimate cement, materials &amp; wages.
          </p>
          <Link
            to="/builder"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0066ff] text-white text-xs font-extrabold"
          >
            <Plus size={14} />
            Launch 3D Builder
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((p) => {
            const total = p.estimatedMaterialPhp + p.estimatedLaborPhp;
            return (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 overflow-hidden bg-white flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-32 bg-gradient-to-br from-slate-900 to-blue-950 flex items-center justify-center overflow-hidden">
                    {p.thumbnailUrl ? (
                      <img
                        src={p.thumbnailUrl}
                        alt={p.title}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Blocks size={30} className="text-blue-400/70" />
                    )}
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur text-[10px] font-extrabold text-white">
                      {p.mode === 'STRATEGY' ? 'Site Manager' : 'Creative'}
                    </span>
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur text-[10px] font-bold text-white">
                      {p.blockCount} blocks
                    </span>
                  </div>

                  <div className="p-3.5 space-y-1">
                    <h3 className="text-sm font-extrabold text-slate-950 truncate">{p.title}</h3>
                    <p className="text-xs font-bold text-[#0066ff] flex items-center gap-1">
                      <Calculator size={12} />
                      Est. {formatCurrency(total)} ({p.estimatedDays}d)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Saved {new Date(p.updatedAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="px-3.5 pb-3.5">
                  {confirmDeleteId === p.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => deleteMutation.mutate(p.id)}
                        disabled={deleteMutation.isPending}
                        className="flex-1 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold hover:bg-rose-700 disabled:opacity-60"
                      >
                        {deleteMutation.isPending ? 'Deleting...' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openInStudioTab(p.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[#0066ff] hover:bg-[#0052cc] text-white text-[11px] font-extrabold transition"
                      >
                        Open <ExternalLink size={11} />
                      </button>
                      <Link
                        to="/hire"
                        search={{ projectId: p.id }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-extrabold"
                      >
                        <Hammer size={11} /> Hire
                      </Link>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(p.id)}
                        className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                        aria-label="Delete site"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
