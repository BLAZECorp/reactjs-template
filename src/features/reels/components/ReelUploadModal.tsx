import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  Eraser,
  Grid2x2,
  Hash,
  Maximize2,
  Paintbrush,
  Play,
  Plus,
  Scissors,
  Sparkles,
  Type,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  createReel,
  presignMediaUpload,
  uploadReelMedia,
  type ReelItem,
  type UploadQuotaInfo,
} from '../api/reels.api';
import {
  formatSeconds,
  MAX_REEL_DURATION_SEC,
  MAX_UPLOAD_BYTES,
  processVideoForUpload,
  REEL_FILTERS,
  renderCompositeImageToWebP,
  TEXT_GRADIENTS,
  type DoodleStroke,
  type ReelFilterId,
  type TextOverlayItem,
} from '../utils/mediaStudio';

interface ReelUploadModalProps {
  open: boolean;
  onClose: () => void;
  quota?: UploadQuotaInfo;
  onCreated: (reel: ReelItem, nextQuota: UploadQuotaInfo) => void;
}

interface GalleryItem {
  id: string;
  file: File;
  url: string;
  kind: 'VIDEO' | 'IMAGE';
  duration?: number;
}

type StudioStep = 'picker' | 'editor' | 'details';
type ActiveTool = 'none' | 'cut' | 'doodle' | 'text' | 'filter';

const DOODLE_COLORS = ['#ffffff', '#000000', '#1877f2', '#ef4444', '#facc15', '#22c55e', '#ec4899'];

export const ReelUploadModal: React.FC<ReelUploadModalProps> = ({
  open,
  onClose,
  quota,
  onCreated,
}) => {
  const [step, setStep] = useState<StudioStep>('picker');
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [collageMode, setCollageMode] = useState(false);
  const [collageIds, setCollageIds] = useState<string[]>([]);

  // Active editor state
  const [mode, setMode] = useState<'VIDEO' | 'IMAGE' | 'COLLAGE' | 'TEXT'>('IMAGE');
  const [selectedItem, setSelectedItem] = useState<GalleryItem | null>(null);
  const [selectedCollageItems, setSelectedCollageItems] = useState<GalleryItem[]>([]);
  const [textGradientIdx, setTextGradientIdx] = useState(0);
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const [filterId, setFilterId] = useState<ReelFilterId>('none');
  const [activeTool, setActiveTool] = useState<ActiveTool>('none');

  // Video playback & trim
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [videoDuration, setVideoDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(15);

  // Doodle & Text overlay
  const [strokes, setStrokes] = useState<DoodleStroke[]>([]);
  const [doodleColor, setDoodleColor] = useState('#ffffff');
  const [doodleSize, setDoodleSize] = useState(5);
  const drawingRef = useRef(false);
  const doodleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [textOverlay, setTextOverlay] = useState<TextOverlayItem | null>(null);

  // Share details
  const [caption, setCaption] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const activeFilterCss = useMemo(
    () => REEL_FILTERS.find((f) => f.id === filterId)?.css ?? 'none',
    [filterId]
  );

  useEffect(() => {
    return () => {
      gallery.forEach((g) => URL.revokeObjectURL(g.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const canvas = doodleCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      canvas.width = rect.width * window.devicePixelRatio;
      canvas.height = rect.height * window.devicePixelRatio;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const s of strokes) {
      if (s.points.length < 2) continue;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size * (canvas.width / 360);
      ctx.beginPath();
      ctx.moveTo(s.points[0].x * canvas.width, s.points[0].y * canvas.height);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x * canvas.width, s.points[i].y * canvas.height);
      }
      ctx.stroke();
    }
  }, [strokes, step, activeTool]);

  if (!open) return null;

  const resetEditorTools = () => {
    setFilterId('none');
    setFitMode('cover');
    setActiveTool('none');
    setStrokes([]);
    setTextOverlay(null);
    setTrimStart(0);
    setTrimEnd(15);
    setIsPlaying(true);
  };

  const resetAllAndClose = () => {
    resetEditorTools();
    setStep('picker');
    setCollageMode(false);
    setCollageIds([]);
    setCaption('');
    setTagsRaw('');
    onClose();
  };

  const ingestFiles = async (fileList: FileList | null, openFirst = false) => {
    if (!fileList || fileList.length === 0) return;
    const added: GalleryItem[] = [];

    for (const file of Array.from(fileList)) {
      if (file.size > MAX_UPLOAD_BYTES) {
        toast.error(`"${file.name}" is over 20 MB.`);
        continue;
      }
      const kind: 'VIDEO' | 'IMAGE' = file.type.startsWith('video/') ? 'VIDEO' : 'IMAGE';
      const url = URL.createObjectURL(file);
      let duration: number | undefined;

      if (kind === 'VIDEO') {
        duration = await new Promise<number | undefined>((resolve) => {
          const v = document.createElement('video');
          v.preload = 'metadata';
          v.src = url;
          v.onloadedmetadata = () => resolve(Number.isFinite(v.duration) ? v.duration : undefined);
          v.onerror = () => resolve(undefined);
        });
      }

      added.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        url,
        kind,
        duration,
      });
    }

    if (added.length === 0) return;
    setGallery((prev) => [...added, ...prev]);

    if (openFirst && !collageMode) {
      openItemInEditor(added[0]);
    }
  };

  const openItemInEditor = (item: GalleryItem) => {
    resetEditorTools();
    setSelectedItem(item);
    setSelectedCollageItems([]);
    if (item.kind === 'VIDEO') {
      setMode('VIDEO');
      const dur = item.duration && item.duration > 0 ? item.duration : 15;
      setVideoDuration(dur);
      setTrimStart(0);
      setTrimEnd(Math.min(MAX_REEL_DURATION_SEC, dur));
    } else {
      setMode('IMAGE');
    }
    setStep('editor');
  };

  const toggleCollagePick = (item: GalleryItem) => {
    if (item.kind !== 'IMAGE') {
      toast.info('Collage supports photos only.');
      return;
    }
    setCollageIds((prev) => {
      if (prev.includes(item.id)) return prev.filter((id) => id !== item.id);
      if (prev.length >= 4) {
        toast.info('Select up to 4 photos.');
        return prev;
      }
      return [...prev, item.id];
    });
  };

  const startCollageEditor = () => {
    const items = collageIds
      .map((id) => gallery.find((g) => g.id === id))
      .filter((g): g is GalleryItem => Boolean(g));
    if (items.length < 2) return;
    resetEditorTools();
    setMode('COLLAGE');
    setSelectedItem(null);
    setSelectedCollageItems(items);
    setStep('editor');
  };

  const startTextReelEditor = () => {
    resetEditorTools();
    setMode('TEXT');
    setSelectedItem(null);
    setSelectedCollageItems([]);
    setTextOverlay({
      text: '',
      color: '#ffffff',
      bgColor: 'transparent',
      yRatio: 0.5,
    });
    setActiveTool('text');
    setStep('editor');
  };

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool !== 'doodle') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getNormalizedPoint(e);
    setStrokes((prev) => [...prev, { color: doodleColor, size: doodleSize, points: [pt] }]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || activeTool !== 'doodle') return;
    const pt = getNormalizedPoint(e);
    setStrokes((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      return [...prev.slice(0, -1), { ...last, points: [...last.points, pt] }];
    });
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const toggleVideoPlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setIsPlaying(true);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const uploadBlobToStorage = async (
    blob: Blob,
    contentType: string,
    mediaKind: 'VIDEO' | 'IMAGE'
  ): Promise<string> => {
    try {
      const signed = await presignMediaUpload('reels', contentType);
      const putRes = await fetch(signed.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        body: blob,
      });
      if (putRes.ok) return signed.publicUrl;
    } catch {
      // Fallback to backend upload
    }

    const dataUri = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read media'));
      reader.readAsDataURL(blob);
    });
    const uploaded = await uploadReelMedia(mediaKind, dataUri);
    return uploaded.url;
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quota && quota.remainingToday <= 0) {
      toast.error(`Daily limit (${quota.limit}/day) reached.`);
      return;
    }

    setSubmitting(true);
    try {
      let finalMediaType: 'VIDEO' | 'IMAGE' = 'IMAGE';
      let finalVideoUrl: string | undefined;
      let finalImageUrl = '';
      let finalDuration: number | undefined;

      if (mode === 'VIDEO' && selectedItem) {
        finalMediaType = 'VIDEO';
        setProgressLabel('Optimizing...');
        const processed = await processVideoForUpload({
          file: selectedItem.file,
          videoEl: videoRef.current,
          trimStart,
          trimEnd,
          totalDuration: videoDuration || 15,
          filterCss: activeFilterCss,
          strokes,
          textOverlay,
          muted: isMuted,
        });
        finalDuration = processed.durationSeconds;
        setProgressLabel('Uploading...');
        finalVideoUrl = await uploadBlobToStorage(processed.blob, processed.contentType, 'VIDEO');
        finalImageUrl = 'https://placehold.co/720x1280/0f172a/ffffff?text=LetsGrex';
      } else {
        finalMediaType = 'IMAGE';
        setProgressLabel('Saving...');
        const filesToRender =
          mode === 'COLLAGE'
            ? selectedCollageItems.map((i) => i.file)
            : mode === 'IMAGE' && selectedItem
              ? [selectedItem.file]
              : [];

        const rendered = await renderCompositeImageToWebP({
          files: filesToRender,
          gradient: mode === 'TEXT' ? TEXT_GRADIENTS[textGradientIdx] : null,
          filterCss: activeFilterCss,
          fitMode,
          strokes,
          textOverlay,
        });
        setProgressLabel('Uploading...');
        finalImageUrl = await uploadBlobToStorage(rendered.blob, rendered.contentType, 'IMAGE');
      }

      setProgressLabel('Sharing...');
      const tags = tagsRaw
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await createReel({
        mediaType: finalMediaType,
        videoUrl: finalVideoUrl,
        imageUrl: finalImageUrl,
        caption: caption.trim() || undefined,
        tags,
        durationSeconds: finalDuration,
      });

      toast.success('Reel shared!');
      onCreated(res.reel, res.quota);
      resetAllAndClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || err?.message || 'Could not share reel');
    } finally {
      setSubmitting(false);
      setProgressLabel('');
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black text-white flex flex-col select-none">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
        onChange={(e) => ingestFiles(e.target.files, gallery.length === 0)}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="video/*,image/*"
        capture="environment"
        onChange={(e) => ingestFiles(e.target.files, true)}
        className="hidden"
      />

      {/* STEP 1: FACEBOOK-STYLE CREATE REEL GALLERY */}
      {step === 'picker' && (
        <div className="flex flex-col h-full max-w-xl w-full mx-auto bg-neutral-950">
          {/* Header */}
          <div className="flex items-center justify-between px-4 h-14 shrink-0">
            <button
              type="button"
              onClick={resetAllAndClose}
              className="p-1.5 -ml-1.5 text-white hover:opacity-75"
              aria-label="Close"
            >
              <X size={24} />
            </button>
            <h2 className="text-[17px] font-bold">Create reel</h2>
            <div className="w-8" />
          </div>

          {/* Facebook Reels Top Shortcut Cards */}
          <div className="px-3 pb-3 grid grid-cols-3 gap-2 shrink-0">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-1.5 py-3.5 rounded-xl bg-neutral-900 active:scale-[0.98] transition"
            >
              <Camera size={22} className="text-sky-400" />
              <span className="text-xs font-semibold">Camera</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCollageMode((v) => !v);
                setCollageIds([]);
              }}
              className={`flex flex-col items-center justify-center gap-1.5 py-3.5 rounded-xl active:scale-[0.98] transition ${
                collageMode ? 'bg-[#1877f2] text-white' : 'bg-neutral-900 text-white'
              }`}
            >
              <Grid2x2 size={22} className={collageMode ? 'text-white' : 'text-emerald-400'} />
              <span className="text-xs font-semibold">Collage</span>
            </button>

            <button
              type="button"
              onClick={startTextReelEditor}
              className="flex flex-col items-center justify-center gap-1.5 py-3.5 rounded-xl bg-neutral-900 active:scale-[0.98] transition"
            >
              <Type size={22} className="text-pink-400" />
              <span className="text-xs font-semibold">Text</span>
            </button>
          </div>

          {/* Recents Bar */}
          <div className="px-3 py-2 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 text-sm font-bold text-white"
            >
              Recents <ChevronDown size={16} />
            </button>

            <div className="flex items-center gap-2">
              {collageMode && (
                <span className="text-xs text-neutral-400 font-medium">
                  {collageIds.length}/4 selected
                </span>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-full bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus size={14} /> Add photos/videos
              </button>
            </div>
          </div>

          {/* Edge-to-edge 3-column Phone Gallery Grid */}
          <div className="flex-1 overflow-y-auto">
            {gallery.length === 0 ? (
              <div className="relative h-full">
                {/* Native-looking blurred placeholder grid behind prompt */}
                <div className="grid grid-cols-3 gap-[2px] opacity-25 pointer-events-none">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <div key={i} className="aspect-[3/4] bg-neutral-800" />
                  ))}
                </div>
                <div className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
                  <p className="text-base font-bold text-white mb-1.5">
                    Select photos and videos
                  </p>
                  <p className="text-xs text-neutral-400 mb-5">
                    Pick media from your device to preview, trim, doodle, and share.
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-6 py-2.5 rounded-full bg-[#1877f2] hover:bg-[#166fe5] text-sm font-bold text-white"
                  >
                    Open Gallery
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-[2px] pb-20">
                {/* First tile: Camera */}
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="aspect-[3/4] bg-neutral-900 flex flex-col items-center justify-center gap-1.5 text-neutral-200 hover:bg-neutral-800"
                >
                  <Camera size={24} />
                </button>

                {gallery.map((item) => {
                  const colIdx = collageIds.indexOf(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => (collageMode ? toggleCollagePick(item) : openItemInEditor(item))}
                      className="relative aspect-[3/4] bg-neutral-900 overflow-hidden"
                    >
                      {item.kind === 'VIDEO' ? (
                        <video
                          src={item.url}
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <img src={item.url} alt="" className="w-full h-full object-cover" />
                      )}

                      {item.kind === 'VIDEO' && (
                        <span className="absolute bottom-1.5 right-1.5 text-[11px] font-semibold text-white drop-shadow">
                          {item.duration ? formatSeconds(item.duration) : '0:15'}
                        </span>
                      )}

                      {collageMode && item.kind === 'IMAGE' && (
                        <span
                          className={`absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold border-2 ${
                            colIdx >= 0
                              ? 'bg-[#1877f2] border-white text-white'
                              : 'bg-black/35 border-white/80 text-transparent'
                          }`}
                        >
                          {colIdx >= 0 ? colIdx + 1 : ''}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {collageMode && collageIds.length >= 2 && (
            <div className="p-3 bg-neutral-950 border-t border-white/10 shrink-0">
              <button
                type="button"
                onClick={startCollageEditor}
                className="w-full py-3 rounded-full bg-[#1877f2] hover:bg-[#166fe5] text-sm font-bold"
              >
                Next ({collageIds.length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: FULL-SCREEN PLAYABLE EDITOR */}
      {step === 'editor' && (
        <div className="relative flex-1 flex flex-col items-center justify-center bg-black overflow-hidden">
          <div className="relative w-full max-w-[430px] h-full md:h-[92dvh] md:rounded-2xl overflow-hidden bg-black flex items-center justify-center">
            {/* Top Overlay Controls */}
            <div className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-4 pt-3 pb-6 bg-gradient-to-b from-black/60 to-transparent">
              {activeTool === 'doodle' || activeTool === 'text' ? (
                <button
                  type="button"
                  onClick={() => setActiveTool('none')}
                  className="px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-bold"
                >
                  Done
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStep('picker')}
                  className="p-1.5 text-white drop-shadow"
                  aria-label="Back"
                >
                  <ChevronLeft size={26} />
                </button>
              )}

              {activeTool === 'doodle' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStrokes((s) => s.slice(0, -1))}
                    className="w-9 h-9 rounded-full bg-black/50 flex items-center justify-center"
                    aria-label="Undo"
                  >
                    <Undo2 size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setStrokes([])}
                    className="w-9 h-9 rounded-full bg-black/50 flex items-center justify-center"
                    aria-label="Clear"
                  >
                    <Eraser size={18} />
                  </button>
                </div>
              )}

              {activeTool === 'none' && mode === 'VIDEO' && (
                <span className="text-xs font-semibold text-white/90 drop-shadow">
                  {formatSeconds(currentTime)} / {formatSeconds(trimEnd - trimStart)}
                </span>
              )}

              {activeTool !== 'doodle' && (
                <button
                  type="button"
                  onClick={resetAllAndClose}
                  className="p-1.5 text-white drop-shadow"
                  aria-label="Close"
                >
                  <X size={24} />
                </button>
              )}
            </div>

            {/* Media Canvas / Video */}
            {mode === 'VIDEO' && selectedItem && (
              <video
                ref={videoRef}
                src={selectedItem.url}
                autoPlay
                playsInline
                muted={isMuted}
                onClick={activeTool === 'doodle' ? undefined : toggleVideoPlay}
                onLoadedMetadata={(e) => {
                  const dur = e.currentTarget.duration || 15;
                  setVideoDuration(dur);
                  setTrimStart(0);
                  setTrimEnd(Math.min(MAX_REEL_DURATION_SEC, dur));
                }}
                onTimeUpdate={(e) => {
                  const v = e.currentTarget;
                  setCurrentTime(v.currentTime);
                  if (v.currentTime >= trimEnd || v.currentTime < trimStart) {
                    v.currentTime = trimStart;
                  }
                }}
                style={{ filter: activeFilterCss }}
                className="w-full h-full object-contain cursor-pointer"
              />
            )}

            {mode === 'IMAGE' && selectedItem && (
              <img
                src={selectedItem.url}
                alt=""
                style={{ filter: activeFilterCss }}
                className={`w-full h-full ${fitMode === 'cover' ? 'object-cover' : 'object-contain'}`}
              />
            )}

            {mode === 'COLLAGE' && (
              <div
                style={{ filter: activeFilterCss }}
                className={`w-full h-full grid gap-[3px] bg-black ${
                  selectedCollageItems.length === 2 ? 'grid-rows-2' : 'grid-cols-2 grid-rows-2'
                }`}
              >
                {selectedCollageItems.map((item, idx) => (
                  <img
                    key={item.id}
                    src={item.url}
                    alt=""
                    className={`w-full h-full object-cover ${
                      selectedCollageItems.length === 3 && idx === 0 ? 'col-span-2' : ''
                    }`}
                  />
                ))}
              </div>
            )}

            {mode === 'TEXT' && (
              <div
                style={{
                  background: `linear-gradient(135deg, ${TEXT_GRADIENTS[textGradientIdx].from}, ${TEXT_GRADIENTS[textGradientIdx].to})`,
                  filter: activeFilterCss,
                }}
                className="w-full h-full"
              />
            )}

            {/* Tap to play icon */}
            {mode === 'VIDEO' && !isPlaying && activeTool === 'none' && (
              <button
                type="button"
                onClick={toggleVideoPlay}
                className="absolute z-10 w-16 h-16 rounded-full bg-black/45 flex items-center justify-center"
              >
                <Play size={30} className="fill-white ml-1" />
              </button>
            )}

            {/* Inline Text Editor Overlay */}
            {activeTool === 'text' ? (
              <div className="absolute inset-x-6 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-3">
                <textarea
                  autoFocus
                  rows={2}
                  maxLength={120}
                  value={textOverlay?.text ?? ''}
                  onChange={(e) =>
                    setTextOverlay((prev) => ({
                      text: e.target.value,
                      color: prev?.color ?? '#ffffff',
                      bgColor: prev?.bgColor ?? 'transparent',
                      yRatio: prev?.yRatio ?? 0.5,
                    }))
                  }
                  placeholder="Start typing..."
                  className="w-full bg-transparent text-center text-2xl font-extrabold text-white placeholder:text-white/50 focus:outline-none resize-none drop-shadow"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setTextOverlay((p) =>
                        p
                          ? {
                              ...p,
                              bgColor: p.bgColor === 'transparent' ? 'rgba(0,0,0,0.6)' : 'transparent',
                            }
                          : null
                      )
                    }
                    className="px-3 py-1 rounded-full bg-black/55 text-xs font-semibold"
                  >
                    Highlight
                  </button>
                  {mode === 'TEXT' &&
                    TEXT_GRADIENTS.map((g, idx) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setTextGradientIdx(idx)}
                        style={{ background: `linear-gradient(135deg, ${g.from}, ${g.to})` }}
                        className={`w-6 h-6 rounded-full border-2 ${
                          textGradientIdx === idx ? 'border-white' : 'border-transparent'
                        }`}
                      />
                    ))}
                </div>
              </div>
            ) : (
              textOverlay?.text.trim() && (
                <div
                  style={{ top: `${textOverlay.yRatio * 100}%`, color: textOverlay.color }}
                  className="absolute inset-x-6 -translate-y-1/2 z-10 pointer-events-none text-center"
                >
                  <span
                    style={{ backgroundColor: textOverlay.bgColor }}
                    className="inline-block px-3.5 py-1.5 rounded-xl text-2xl font-extrabold whitespace-pre-wrap break-words drop-shadow"
                  >
                    {textOverlay.text}
                  </span>
                </div>
              )
            )}

            {/* Doodle Canvas */}
            <canvas
              ref={doodleCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`absolute inset-0 w-full h-full z-20 ${
                activeTool === 'doodle' ? 'touch-none cursor-crosshair' : 'pointer-events-none'
              }`}
            />

            {/* Right-side Facebook Reels Icon Rail */}
            {activeTool === 'none' && (
              <div className="absolute right-3.5 top-20 z-30 flex flex-col gap-5">
                {mode === 'VIDEO' && (
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    className="flex flex-col items-center gap-1 text-white drop-shadow"
                  >
                    {isMuted ? <VolumeX size={24} /> : <Volume2 size={24} />}
                    <span className="text-[11px] font-semibold">Audio</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (!textOverlay) {
                      setTextOverlay({
                        text: '',
                        color: '#ffffff',
                        bgColor: 'transparent',
                        yRatio: 0.5,
                      });
                    }
                    setActiveTool('text');
                  }}
                  className="flex flex-col items-center gap-1 text-white drop-shadow"
                >
                  <Type size={24} />
                  <span className="text-[11px] font-semibold">Text</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTool('doodle')}
                  className="flex flex-col items-center gap-1 text-white drop-shadow"
                >
                  <Paintbrush size={23} />
                  <span className="text-[11px] font-semibold">Draw</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTool('filter')}
                  className="flex flex-col items-center gap-1 text-white drop-shadow"
                >
                  <Sparkles size={23} />
                  <span className="text-[11px] font-semibold">Effects</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (mode === 'IMAGE') {
                      setFitMode((m) => (m === 'cover' ? 'contain' : 'cover'));
                    } else if (mode === 'VIDEO') {
                      setActiveTool('cut');
                    }
                  }}
                  className="flex flex-col items-center gap-1 text-white drop-shadow"
                >
                  {mode === 'IMAGE' ? <Maximize2 size={22} /> : <Scissors size={23} />}
                  <span className="text-[11px] font-semibold">
                    {mode === 'IMAGE' ? (fitMode === 'cover' ? 'Fit' : 'Fill') : 'Trim'}
                  </span>
                </button>
              </div>
            )}

            {/* Bottom Tool Controls (Doodle / Cut / Effects) */}
            {activeTool === 'doodle' && (
              <div className="absolute bottom-5 inset-x-4 z-30 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {DOODLE_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setDoodleColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-7 h-7 rounded-full border-2 transition ${
                        doodleColor === c ? 'border-white scale-115' : 'border-white/50'
                      }`}
                    />
                  ))}
                </div>
                <input
                  type="range"
                  min={2}
                  max={14}
                  value={doodleSize}
                  onChange={(e) => setDoodleSize(Number(e.target.value))}
                  className="w-20 accent-white"
                />
              </div>
            )}

            {activeTool === 'cut' && mode === 'VIDEO' && (
              <div className="absolute bottom-4 inset-x-4 z-30 rounded-2xl bg-black/75 backdrop-blur-md p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Trim ({formatSeconds(trimEnd - trimStart)})</span>
                  <button
                    type="button"
                    onClick={() => setActiveTool('none')}
                    className="text-[#1877f2] font-bold"
                  >
                    Done
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 text-[11px]">
                  <label className="space-y-1">
                    <span className="text-neutral-300">Start {formatSeconds(trimStart)}</span>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0, trimEnd - 1)}
                      step={0.5}
                      value={trimStart}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setTrimStart(val);
                        if (videoRef.current) videoRef.current.currentTime = val;
                      }}
                      className="w-full accent-[#1877f2]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-neutral-300">End {formatSeconds(trimEnd)}</span>
                    <input
                      type="range"
                      min={Math.min(videoDuration, trimStart + 1)}
                      max={Math.min(videoDuration || 15, trimStart + MAX_REEL_DURATION_SEC)}
                      step={0.5}
                      value={trimEnd}
                      onChange={(e) => setTrimEnd(Number(e.target.value))}
                      className="w-full accent-[#1877f2]"
                    />
                  </label>
                </div>
              </div>
            )}

            {activeTool === 'filter' && (
              <div className="absolute bottom-4 inset-x-3 z-30 flex items-center gap-2 overflow-x-auto pb-1">
                {REEL_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterId(f.id)}
                    className={`shrink-0 px-4 py-1.5 rounded-full text-xs font-semibold backdrop-blur-md ${
                      filterId === f.id ? 'bg-white text-black' : 'bg-black/60 text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setActiveTool('none')}
                  className="shrink-0 px-4 py-1.5 rounded-full bg-[#1877f2] text-white text-xs font-bold"
                >
                  Done
                </button>
              </div>
            )}

            {/* Bottom Next Button */}
            {activeTool === 'none' && (
              <div className="absolute bottom-0 inset-x-0 z-30 p-4 bg-gradient-to-t from-black/75 to-transparent flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setStep('details')}
                  className="px-7 py-2.5 rounded-full bg-[#1877f2] hover:bg-[#166fe5] text-sm font-bold text-white shadow-lg"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 3: FACEBOOK-STYLE NEW REEL SHARE SHEET */}
      {step === 'details' && (
        <form
          onSubmit={handlePublish}
          className="flex flex-col h-full max-w-xl w-full mx-auto bg-neutral-950"
        >
          <div className="flex items-center justify-between px-4 h-14 border-b border-white/10">
            <button
              type="button"
              onClick={() => setStep('editor')}
              className="p-1.5 -ml-1.5 text-white"
              aria-label="Back"
            >
              <ChevronLeft size={24} />
            </button>
            <h2 className="text-[17px] font-bold">New reel</h2>
            <div className="w-8" />
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-5 space-y-5">
            {/* Thumbnail + Description side by side (Facebook style) */}
            <div className="flex gap-3.5 items-start">
              <div className="w-24 h-36 rounded-xl overflow-hidden bg-neutral-900 shrink-0 flex items-center justify-center">
                {mode === 'VIDEO' && selectedItem ? (
                  <video src={selectedItem.url} muted className="w-full h-full object-cover" />
                ) : mode === 'IMAGE' && selectedItem ? (
                  <img src={selectedItem.url} alt="" className="w-full h-full object-cover" />
                ) : mode === 'COLLAGE' && selectedCollageItems[0] ? (
                  <img
                    src={selectedCollageItems[0].url}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    style={{
                      background: `linear-gradient(135deg, ${TEXT_GRADIENTS[textGradientIdx].from}, ${TEXT_GRADIENTS[textGradientIdx].to})`,
                    }}
                    className="w-full h-full"
                  />
                )}
              </div>

              <textarea
                rows={5}
                maxLength={300}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Describe your reel..."
                className="flex-1 bg-transparent text-sm text-white placeholder:text-neutral-500 focus:outline-none resize-none pt-1"
              />
            </div>

            <div className="border-t border-white/10 pt-4 flex items-center gap-2.5">
              <Hash size={18} className="text-neutral-400 shrink-0" />
              <input
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="Add hashtags (e.g. food manila trending)"
                className="flex-1 bg-transparent text-sm text-white placeholder:text-neutral-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="p-4 border-t border-white/10 space-y-2.5">
            {quota && (
              <p className="text-center text-xs text-neutral-400">
                {quota.remainingToday} of {quota.limit} daily uploads remaining
              </p>
            )}
            <button
              type="submit"
              disabled={submitting || (quota ? quota.remainingToday <= 0 : false)}
              className="w-full py-3 rounded-full bg-[#1877f2] hover:bg-[#166fe5] disabled:opacity-50 text-sm font-bold text-white"
            >
              {submitting ? progressLabel || 'Sharing...' : 'Share now'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
