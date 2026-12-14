import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Calculator,
  CheckCircle2,
  Compass,
  Eraser,
  Eye,
  HardHat,
  Layers,
  Paintbrush,
  Pipette,
  Redo2,
  RotateCw,
  Save,
  Signpost,
  SlidersHorizontal,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatCurrency } from '@/lib/utils';
import { useAppSelector } from '@/store/hooks';
import {
  fetchBuilderPricing,
  getBuilderProject,
  updateBuilderProject,
  uploadBuilderThumbnail,
} from '../api/builder.api';
import { BuilderEngine } from '../engine/BuilderEngine';
import {
  BUILDER_COLORS,
  BUILDER_MATERIALS,
  BUILDER_SHAPES,
  type BlockTuple,
  type BuilderMode,
  type BuilderTool,
  type LabelData,
  type QualityTier,
} from '../types/builder.types';
import {
  computeClientBomAndCost,
  computeStrategyPhases,
  DEFAULT_PH_PRICING,
} from '../utils/costEstimator';

interface BuilderStudioViewProps {
  projectId: string;
}

const TOOLS: { id: BuilderTool; label: string; icon: React.ReactNode }[] = [
  { id: 'place', label: 'Place', icon: <Box size={16} /> },
  { id: 'wall', label: 'Wall', icon: <Layers size={16} /> },
  { id: 'paint', label: 'Paint', icon: <Paintbrush size={16} /> },
  { id: 'erase', label: 'Erase', icon: <Eraser size={16} /> },
  { id: 'eyedropper', label: 'Pick', icon: <Pipette size={16} /> },
  { id: 'sign', label: 'Sign', icon: <Signpost size={16} /> },
];

export const BuilderStudioView: React.FC<BuilderStudioViewProps> = ({ projectId }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BuilderEngine | null>(null);

  const [title, setTitle] = useState('Untitled Site');
  const [mode, setMode] = useState<BuilderMode>('CREATIVE');
  const [targetBudget, setTargetBudget] = useState<number | null>(null);
  const [blocks, setBlocks] = useState<BlockTuple[]>([]);
  const [labels, setLabels] = useState<LabelData[]>([]);

  const [tool, setTool] = useState<BuilderTool>('place');
  const [matId, setMatId] = useState(0);
  const [colorIdx, setColorIdx] = useState(0);
  const [shapeId, setShapeId] = useState(0);
  const [rot, setRot] = useState(0);
  const [sliceMaxY, setSliceMaxY] = useState<number | null>(null);
  const [is2D, setIs2D] = useState(false);
  const [quality, setQuality] = useState<QualityTier>(() =>
    typeof window !== 'undefined' && window.innerWidth >= 1024 ? 'ultra' : 'balanced'
  );

  const [showBomDrawer, setShowBomDrawer] = useState(false);
  const [signModal, setSignModal] = useState<{ x: number; y: number; z: number } | null>(null);
  const [signText, setSignText] = useState('');
  const [savingState, setSavingState] = useState<'saved' | 'saving' | 'dirty'>('saved');
  const [hiringBusy, setHiringBusy] = useState(false);

  const { data: pricing = DEFAULT_PH_PRICING } = useQuery({
    queryKey: ['builder', 'pricing'],
    queryFn: fetchBuilderPricing,
    staleTime: 5 * 60_000,
  });

  const { data: project, isLoading, isError } = useQuery({
    queryKey: ['builder', 'project', projectId],
    queryFn: () => getBuilderProject(projectId),
    enabled: isAuthenticated,
    retry: 1,
  });

  useEffect(() => {
    if (!isAuthenticated) {
      toast.info('Please log in to access your Construction Studio.');
      void navigate({ to: '/login' });
    }
  }, [isAuthenticated, navigate]);

  // Initialize Three.js engine once project loads
  useEffect(() => {
    const container = viewportRef.current;
    if (!container || !project) return;

    const engine = new BuilderEngine(container, quality, {
      onChange: (nextBlocks, nextLabels) => {
        setBlocks(nextBlocks);
        setLabels(nextLabels);
        setSavingState('dirty');
      },
      onEyedrop: (m, c, s) => {
        setMatId(m);
        setColorIdx(c);
        setShapeId(s);
        setTool('place');
        toast.success(`Picked ${BUILDER_MATERIALS[m]?.shortName ?? 'Block'}`);
      },
      onRequestLabel: (x, y, z) => {
        setSignModal({ x, y, z });
        setSignText('');
      },
    });

    const initialBlocks = (project.blocks ?? []) as BlockTuple[];
    const initialLabels = (project.labels ?? []) as LabelData[];
    setTitle(project.title);
    setMode(project.mode);
    setTargetBudget(project.targetBudgetPhp ?? null);
    setBlocks(initialBlocks);
    setLabels(initialLabels);
    engine.loadState(initialBlocks, initialLabels);
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id]);

  // Sync brush/tool/quality changes into engine without recreating it
  useEffect(() => {
    engineRef.current?.setTool(tool);
  }, [tool]);

  useEffect(() => {
    engineRef.current?.setBrush(matId, colorIdx, shapeId, rot);
  }, [matId, colorIdx, shapeId, rot]);

  useEffect(() => {
    engineRef.current?.setSliceMaxY(sliceMaxY);
  }, [sliceMaxY]);

  useEffect(() => {
    engineRef.current?.set2DTopDown(is2D);
  }, [is2D]);

  useEffect(() => {
    engineRef.current?.applyQuality(quality);
  }, [quality]);

  // Keyboard shortcuts (desktop)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key.toLowerCase() === 'r') {
        setRot((r) => (r + 1) % 4);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) engineRef.current?.redo();
        else engineRef.current?.undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        engineRef.current?.redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Debounced autosave
  useEffect(() => {
    if (savingState !== 'dirty' || !project) return;
    const timer = setTimeout(() => {
      void persistSave(false);
    }, 2500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savingState, blocks, labels, title, mode, targetBudget]);

  const bom = useMemo(() => computeClientBomAndCost(blocks, pricing), [blocks, pricing]);
  const phases = useMemo(() => computeStrategyPhases(blocks, labels), [blocks, labels]);
  const completedPhases = phases.filter((p) => p.done).length;

  const persistSave = async (withThumbnail: boolean) => {
    setSavingState('saving');
    try {
      let thumbnailUrl: string | undefined;
      if (withThumbnail && engineRef.current) {
        const blob = await engineRef.current.captureThumbnailBlob();
        if (blob) {
          const uploaded = await uploadBuilderThumbnail(blob);
          if (uploaded) thumbnailUrl = uploaded;
        }
      }

      await updateBuilderProject(projectId, {
        title: title.trim() || 'Untitled Site',
        mode,
        targetBudgetPhp: targetBudget,
        blocks,
        labels,
        ...(thumbnailUrl ? { thumbnailUrl } : {}),
      });
      void queryClient.invalidateQueries({ queryKey: ['builder', 'projects'] });
      void queryClient.invalidateQueries({ queryKey: ['builder', 'project', projectId] });
      setSavingState('saved');
    } catch {
      setSavingState('dirty');
    }
  };

  const handleHireForPlan = async () => {
    setHiringBusy(true);
    try {
      await persistSave(true);
      void navigate({ to: '/hire', search: { projectId } });
    } finally {
      setHiringBusy(false);
    }
  };

  if (isLoading) {
    return (
      <div className="h-[100dvh] w-screen bg-slate-950 text-white flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 rounded-full border-4 border-blue-500 border-t-transparent animate-spin" />
        <p className="text-sm font-bold text-slate-300">Loading 3D Construction Studio...</p>
      </div>
    );
  }

  if (isError || !project) {
    return (
      <div className="h-[100dvh] w-screen bg-slate-950 text-white flex flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-lg font-black">Construction Site Not Found or Unauthorized</p>
        <p className="text-xs text-slate-400">
          Only the owner of this blueprint can open this studio tab.
        </p>
        <button
          type="button"
          onClick={() => void navigate({ to: '/builder' })}
          className="px-5 py-2.5 rounded-full bg-[#0066ff] text-xs font-extrabold"
        >
          Back to Builder Home
        </button>
      </div>
    );
  }

  const budgetRatio =
    targetBudget && targetBudget > 0 ? Math.min(100, (bom.estimatedTotalPhp / targetBudget) * 100) : 0;
  const overBudget = targetBudget ? bom.estimatedTotalPhp > targetBudget : false;

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-sky-100 select-none">
      {/* 3D Canvas Viewport */}
      <div ref={viewportRef} className="absolute inset-0 w-full h-full" />

      {/* TOP BAR */}
      <header className="absolute top-0 inset-x-0 z-20 p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 bg-slate-950/85 backdrop-blur-md text-white px-3 py-1.5 rounded-2xl shadow-lg border border-white/10">
          <input
            type="text"
            value={title}
            maxLength={60}
            onChange={(e) => {
              setTitle(e.target.value);
              setSavingState('dirty');
            }}
            className="w-32 sm:w-48 bg-transparent text-xs sm:text-sm font-extrabold focus:outline-none truncate"
          />
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-slate-300">
            {savingState === 'saving' ? 'Saving...' : savingState === 'dirty' ? 'Unsaved' : 'Saved'}
          </span>
          <button
            type="button"
            onClick={() => void persistSave(true)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-sky-400"
            title="Save & Capture Snapshot"
          >
            <Save size={15} />
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          {/* Quality Switcher */}
          <button
            type="button"
            onClick={() =>
              setQuality((q) => (q === 'low' ? 'balanced' : q === 'balanced' ? 'ultra' : 'low'))
            }
            className="px-2.5 py-2 rounded-xl bg-slate-950/85 backdrop-blur-md text-white text-[11px] font-extrabold border border-white/10 inline-flex items-center gap-1 shadow-lg"
            title="Switch Graphics Tier"
          >
            <SlidersHorizontal size={13} className="text-sky-400" />
            <span className="uppercase">{quality}</span>
          </button>

          {/* Cost & BOM Trigger */}
          <button
            type="button"
            onClick={() => setShowBomDrawer(true)}
            className="px-3 py-2 rounded-xl bg-slate-950/85 backdrop-blur-md text-white text-xs font-extrabold border border-white/10 inline-flex items-center gap-1.5 shadow-lg"
          >
            <Calculator size={14} className="text-emerald-400" />
            <span>{formatCurrency(bom.estimatedTotalPhp)}</span>
          </button>

          {/* Hire Workers Bridge */}
          <button
            type="button"
            onClick={() => void handleHireForPlan()}
            disabled={hiringBusy}
            className="px-3.5 py-2 rounded-xl bg-[#0066ff] hover:bg-[#0052cc] text-white text-xs font-black inline-flex items-center gap-1.5 shadow-lg disabled:opacity-60"
          >
            <HardHat size={14} />
            <span className="hidden sm:inline">{hiringBusy ? 'Preparing...' : 'Hire Workers'}</span>
            <span className="sm:hidden">Hire</span>
          </button>
        </div>
      </header>

      {/* DESKTOP CONTROLS HINT */}
      <div className="hidden md:flex absolute top-14 right-3 z-10 pointer-events-none px-3 py-1 rounded-full bg-slate-950/65 backdrop-blur text-[10px] font-bold text-slate-200 border border-white/10">
        WASD Move • E/Q Up/Down • Drag Look • Left-Click Place • Right-Click Erase • Ctrl+Z Undo
      </div>

      {/* STRATEGY MODE HUD */}
      {mode === 'STRATEGY' && (
        <div className="absolute top-14 left-2.5 sm:left-3 z-20 pointer-events-auto bg-slate-950/80 backdrop-blur-md text-white rounded-2xl p-2.5 border border-white/10 shadow-lg max-w-[270px] sm:max-w-xs space-y-2">
          <div className="flex items-center justify-between text-[11px] font-extrabold">
            <span>Site Manager ({completedPhases}/5 phases)</span>
            {targetBudget && (
              <span className={overBudget ? 'text-rose-400' : 'text-emerald-400'}>
                {Math.round(budgetRatio)}% budget
              </span>
            )}
          </div>
          {targetBudget && (
            <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
              <div
                style={{ width: `${budgetRatio}%` }}
                className={`h-full transition-all ${overBudget ? 'bg-rose-500' : 'bg-emerald-400'}`}
              />
            </div>
          )}
          <div className="flex flex-wrap gap-1">
            {phases.map((ph) => (
              <span
                key={ph.id}
                title={ph.hint}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  ph.done ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-300'
                }`}
              >
                {ph.done && <CheckCircle2 size={10} />}
                {ph.title}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* RIGHT VERTICAL VIEW & HISTORY RAIL */}
      <div className="absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-1.5 bg-slate-950/85 backdrop-blur-md p-1.5 rounded-2xl border border-white/10 text-white shadow-lg">
        <button
          type="button"
          onClick={() => engineRef.current?.undo()}
          className="p-2 rounded-xl hover:bg-white/10"
          title="Undo (Ctrl+Z)"
        >
          <Undo2 size={16} />
        </button>
        <button
          type="button"
          onClick={() => engineRef.current?.redo()}
          className="p-2 rounded-xl hover:bg-white/10"
          title="Redo (Ctrl+Y)"
        >
          <Redo2 size={16} />
        </button>
        <button
          type="button"
          onClick={() => setRot((r) => (r + 1) % 4)}
          className="p-2 rounded-xl hover:bg-white/10"
          title="Rotate Block (R)"
        >
          <RotateCw size={16} />
        </button>
        <button
          type="button"
          onClick={() => setIs2D((v) => !v)}
          className={`p-2 rounded-xl ${is2D ? 'bg-[#0066ff]' : 'hover:bg-white/10'}`}
          title="Toggle 2D Blueprint Top-Down"
        >
          <Compass size={16} />
        </button>
        <button
          type="button"
          onClick={() =>
            setSliceMaxY((y) => (y === null ? 0 : y === 0 ? 2 : y === 2 ? 4 : null))
          }
          className={`p-2 rounded-xl text-[10px] font-black ${
            sliceMaxY !== null ? 'bg-amber-500 text-black' : 'hover:bg-white/10'
          }`}
          title="Floor Elevation Slicer"
        >
          <Eye size={16} />
        </button>
        <button
          type="button"
          onClick={() => {
            if (window.confirm('Clear all blocks on this site?')) {
              engineRef.current?.clearAll();
            }
          }}
          className="p-2 rounded-xl hover:bg-rose-500/20 text-rose-400"
          title="Clear Site"
        >
          <Trash2 size={16} />
        </button>
      </div>

      {/* BOTTOM ROBLOX-STYLE BUILDER DOCK */}
      <div className="absolute bottom-2.5 inset-x-2 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-20 max-w-3xl bg-slate-950/90 backdrop-blur-md text-white rounded-3xl p-2.5 border border-white/10 shadow-2xl space-y-2">
        {/* Tools Row */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto pb-0.5">
          <div className="flex items-center gap-1">
            {TOOLS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTool(t.id)}
                className={`shrink-0 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1 transition ${
                  tool === t.id ? 'bg-[#0066ff] text-white' : 'bg-white/10 text-slate-300 hover:bg-white/15'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {/* Shape Selector */}
          <div className="flex items-center gap-1 shrink-0">
            {BUILDER_SHAPES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setShapeId(s.id)}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                  shapeId === s.id
                    ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                    : 'border-white/10 text-slate-400'
                }`}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>

        {/* Materials + Color Swatches */}
        <div className="flex items-center gap-2 overflow-x-auto">
          {BUILDER_MATERIALS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMatId(m.id);
                if (tool === 'erase' || tool === 'eyedropper') setTool('place');
              }}
              className={`shrink-0 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition ${
                matId === m.id
                  ? 'border-white bg-white text-slate-950'
                  : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <span
                style={{ backgroundColor: m.defaultHex }}
                className="w-3 h-3 rounded-sm border border-black/20"
              />
              {m.shortName}
            </button>
          ))}
        </div>

        {/* Color Palette */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
          {BUILDER_COLORS.map((hex, idx) => (
            <button
              key={hex}
              type="button"
              onClick={() => setColorIdx(idx)}
              style={{ backgroundColor: hex }}
              className={`shrink-0 w-5 h-5 rounded-full border-2 transition ${
                colorIdx === idx ? 'border-sky-400 scale-115' : 'border-white/25'
              }`}
              title={`Color ${idx + 1}`}
            />
          ))}
        </div>
      </div>

      {/* 3D TEXT SIGN MODAL */}
      {signModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (signText.trim()) {
                engineRef.current?.addOrUpdateLabel(signModal.x, signModal.y, signModal.z, signText);
              }
              setSignModal(null);
            }}
            className="w-full max-w-sm bg-slate-900 text-white rounded-3xl border border-white/15 p-5 space-y-4"
          >
            <h3 className="text-base font-black">Place 3D Zone Sign</h3>
            <input
              autoFocus
              type="text"
              maxLength={40}
              value={signText}
              onChange={(e) => setSignText(e.target.value)}
              placeholder="e.g. Master Bedroom 4x3m"
              className="w-full rounded-xl bg-slate-950 border border-white/15 px-3.5 py-2.5 text-sm focus:border-[#0066ff] focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSignModal(null)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs font-bold"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0066ff] text-xs font-extrabold">
                Add Sign
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BILL OF MATERIALS & WAGES DRAWER */}
      {showBomDrawer && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="w-full max-w-md bg-white h-full overflow-y-auto p-6 space-y-5 text-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-950">Material &amp; Wage Estimator</h3>
                <p className="text-xs text-slate-500">
                  {bom.blockCount} blocks • {bom.footprintSqm} sqm footprint • ~{bom.estimatedDays} days
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBomDrawer(false)}
                className="p-2 rounded-full bg-slate-100 hover:bg-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            {/* Totals */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-[11px] font-bold text-slate-500">Est. Materials</p>
                <p className="text-lg font-black text-slate-950 mt-0.5">
                  {formatCurrency(bom.estimatedMaterialPhp)}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-[11px] font-bold text-slate-500">Est. Skilled Wages</p>
                <p className="text-lg font-black text-slate-950 mt-0.5">
                  {formatCurrency(bom.estimatedLaborPhp)}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-blue-50 border border-blue-200 p-4 flex items-center justify-between">
              <span className="text-xs font-extrabold text-blue-900">Grand Total Estimate</span>
              <span className="text-xl font-black text-[#0066ff]">
                {formatCurrency(bom.estimatedTotalPhp)}
              </span>
            </div>

            {/* Raw Materials Breakdown */}
            <div className="space-y-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                Real-World Philippine Materials
              </h4>
              <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 text-xs">
                {[
                  ['Portland Cement (40kg bags)', `${bom.cementBags} bags`],
                  ['Concrete Hollow Blocks (CHB)', `${bom.chbPcs} pcs`],
                  ['Washed Sand', `${bom.sandCuM} m³`],
                  ['Gravel', `${bom.gravelCuM} m³`],
                  ['Good Lumber / Wood', `${bom.lumberBdFt} bd.ft`],
                  ['Red Clay Bricks', `${bom.brickPcs} pcs`],
                  ['Structural Steel', `${bom.steelMeters} m`],
                  ['Tempered Glass Panels', `${bom.glassSqm} sqm`],
                  ['Pre-Painted GI Roofing', `${bom.roofSqm} sqm`],
                ].map(([label, val]) => (
                  <div key={label} className="px-3.5 py-2.5 flex items-center justify-between">
                    <span className="font-semibold text-slate-700">{label}</span>
                    <span className="font-black text-slate-950">{val}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Labor Wages */}
            <div className="space-y-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                Skilled Worker Wages Breakdown
              </h4>
              {bom.tradesNeeded.length === 0 ? (
                <p className="text-xs text-slate-500">Place blocks to calculate required trades.</p>
              ) : (
                <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 text-xs">
                  {bom.tradesNeeded.map((t) => (
                    <div key={t.trade} className="px-3.5 py-2.5 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-slate-900">{t.trade}</p>
                        <p className="text-[11px] text-slate-500">
                          {t.manDays} man-days × {formatCurrency(t.dailyRatePhp)}/day
                        </p>
                      </div>
                      <span className="font-black text-slate-950">
                        {formatCurrency(t.subtotalPhp)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              * Preliminary Philippine market estimate. Actual hardware and contractor quotes may vary by location and site conditions.
            </p>

            <button
              type="button"
              onClick={() => void handleHireForPlan()}
              disabled={hiringBusy}
              className="w-full py-3.5 rounded-2xl bg-[#0066ff] hover:bg-[#0052cc] text-white text-sm font-black inline-flex items-center justify-center gap-2 shadow-lg"
            >
              <HardHat size={17} />
              {hiringBusy ? 'Saving Blueprint...' : 'Hire Skilled Workers for This Plan'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
