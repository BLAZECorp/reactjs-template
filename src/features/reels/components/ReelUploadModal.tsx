import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  Eraser,
  Film,
  Grid2x2,
  Link2,
  Maximize2,
  Paintbrush,
  Pause,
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

const DOODLE_COLORS = ['#ffffff', '#0066ff', '#ef4444', '#facc15', '#22c55e', '#ec4899', '#000000'];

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
  const [showUrlMode, setShowUrlMode] = useState(false);

  // Active editor state
  const [mode, setMode] = useState<'VIDEO' | 'IMAGE' | 'COLLAGE' | 'TEXT' | 'URL'>('IMAGE');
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
  const stageRef = useRef<HTMLDivElement | null>(null);
  const doodleCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [textOverlay, setTextOverlay] = useState<TextOverlayItem | null>(null);

  // URL & Details
  const [externalMediaType, setExternalMediaType] = useState<'VIDEO' | 'IMAGE'>('VIDEO');
  const [externalUrl, setExternalUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [description, setDescription] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const activeFilterCss = useMemo(
    () => REEL_FILTERS.find((f) => f.id === filterId)?.css ?? 'none',
    [filterId]
  );

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      gallery.forEach((g) => URL.revokeObjectURL(g.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redraw doodle preview canvas whenever strokes or stage resize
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
    setShowUrlMode(false);
    setCaption('');
    setDescription('');
    setTagsRaw('');
    setExternalUrl('');
    onClose();
  };

  const ingestFiles = async (fileList: FileList | null, openFirst = false) => {
    if (!fileList || fileList.length === 0) return;
    const added: GalleryItem[] = [];

    for (const file of Array.from(fileList)) {
      if (file.size > MAX_UPLOAD_BYTES) {
        toast.error(`"${file.name}" exceeds 20 MB limit.`);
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
        toast.info('Select up to 4 photos for a collage.');
        return prev;
      }
      return [...prev, item.id];
    });
  };

  const startCollageEditor = () => {
    const items = collageIds
      .map((id) => gallery.find((g) => g.id === id))
      .filter((g): g is GalleryItem => Boolean(g));
    if (items.length < 2) {
      toast.error('Select at least 2 photos for a collage.');
      return;
    }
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
      text: 'Your story starts here...',
      color: '#ffffff',
      bgColor: 'transparent',
      yRatio: 0.5,
    });
    setActiveTool('text');
    setStep('editor');
  };

  // Pointer drawing handlers for Doodle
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
      if (putRes.ok) {
        return signed.publicUrl;
      }
    } catch {
      // Fallback to backend upload below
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
      toast.error(`Daily upload limit (${quota.limit}/day) reached.`);
      return;
    }

    setSubmitting(true);
    try {
      let finalMediaType: 'VIDEO' | 'IMAGE' = 'IMAGE';
      let finalVideoUrl: string | undefined;
      let finalImageUrl = '';
      let finalDuration: number | undefined;

      if (mode === 'URL') {
        const cleanUrl = externalUrl.trim();
        if (!cleanUrl) {
          toast.error('Please enter a valid media URL.');
          setSubmitting(false);
          return;
        }
        finalMediaType = externalMediaType;
        if (externalMediaType === 'VIDEO') {
          finalVideoUrl = cleanUrl;
          finalImageUrl = 'https://placehold.co/720x1280/0f172a/ffffff?text=LetsGrex+Reel';
        } else {
          finalImageUrl = cleanUrl;
        }
      } else if (mode === 'VIDEO' && selectedItem) {
        finalMediaType = 'VIDEO';
        setProgressLabel('Optimizing video clip...');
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
        setProgressLabel('Uploading video...');
        finalVideoUrl = await uploadBlobToStorage(processed.blob, processed.contentType, 'VIDEO');
        finalImageUrl = 'https://placehold.co/720x1280/0f172a/ffffff?text=LetsGrex+Reel';
      } else {
        finalMediaType = 'IMAGE';
        setProgressLabel('Compressing to WebP...');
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
        setProgressLabel('Uploading optimized WebP...');
        finalImageUrl = await uploadBlobToStorage(rendered.blob, rendered.contentType, 'IMAGE');
      }

      setProgressLabel('Publishing reel...');
      const tags = tagsRaw
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await createReel({
        mediaType: finalMediaType,
        videoUrl: finalVideoUrl,
        imageUrl: finalImageUrl,
        caption: caption.trim() || undefined,
        description: description.trim() || undefined,
        durationSeconds: finalDuration,
        tags,
      });

      toast.success('Reel published!');
      onCreated(res.reel, res.quota);
      resetAllAndClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || err?.message || 'Failed to publish reel');
    } finally {
      setSubmitting(false);
      setProgressLabel('');
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-neutral-950 text-white flex flex-col select-none">
      {/* Hidden native pickers */}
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

      {/* STEP 1: FACEBOOK-STYLE GALLERY PICKER */}
      {step === 'picker' && (
        <div className="flex flex-col h-full max-w-2xl w-full mx-auto">
          {/* Top Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
            <button
              type="button"
              onClick={resetAllAndClose}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              aria-label="Close"
            >
              <X size={20} />
            </button>
            <h2 className="text-base font-extrabold tracking-tight">Create reel</h2>
            {quota ? (
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#0066ff]/20 text-blue-300 border border-[#0066ff]/40">
                {quota.remainingToday}/{quota.limit} left
              </span>
            ) : (
              <div className="w-9" />
            )}
          </div>

          {/* Facebook Reels Option Pills (Above Gallery) */}
          <div className="px-4 py-3 flex items-center gap-2.5 overflow-x-auto border-b border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-bold"
            >
              <Camera size={16} className="text-sky-400" />
              Camera
            </button>

            <button
              type="button"
              onClick={() => {
                setCollageMode((v) => !v);
                setCollageIds([]);
              }}
              className={`shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-2xl border text-xs font-bold transition ${
                collageMode
                  ? 'bg-[#0066ff] border-[#0066ff] text-white'
                  : 'bg-neutral-900 hover:bg-neutral-800 border-white/10 text-white'
              }`}
            >
              <Grid2x2 size={16} className={collageMode ? 'text-white' : 'text-emerald-400'} />
              Collage
            </button>

            <button
              type="button"
              onClick={startTextReelEditor}
              className="shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-bold"
            >
              <Type size={16} className="text-pink-400" />
              Text
            </button>

            <button
              type="button"
              onClick={() => setShowUrlMode((v) => !v)}
              className={`shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-2xl border text-xs font-bold ${
                showUrlMode
                  ? 'bg-white text-black border-white'
                  : 'bg-neutral-900 hover:bg-neutral-800 border-white/10 text-white'
              }`}
            >
              <Link2 size={16} />
              Paste URL
            </button>
          </div>

          {/* Optional Paste URL panel */}
          {showUrlMode && (
            <div className="mx-4 mt-3 p-3.5 rounded-2xl bg-neutral-900 border border-white/10 space-y-2.5 shrink-0">
              <div className="flex gap-2">
                {(['VIDEO', 'IMAGE'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setExternalMediaType(t)}
                    className={`flex-1 py-1.5 rounded-xl text-xs font-bold ${
                      externalMediaType === t ? 'bg-[#0066ff] text-white' : 'bg-white/10 text-neutral-300'
                    }`}
                  >
                    {t === 'VIDEO' ? 'Video URL' : 'Image URL'}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 rounded-xl bg-neutral-950 border border-white/15 px-3 py-2 text-xs text-white focus:border-[#0066ff] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!externalUrl.trim()) return toast.error('Paste a URL first');
                    setMode('URL');
                    setStep('details');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0066ff] text-xs font-extrabold"
                >
                  Next
                </button>
              </div>
            </div>
          )}

          {/* Gallery Sub-Header */}
          <div className="px-4 py-2.5 flex items-center justify-between shrink-0">
            <span className="text-xs font-extrabold uppercase tracking-wider text-neutral-400">
              {collageMode ? `Pick 2–4 photos (${collageIds.length}/4)` : 'Gallery'}
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-sky-400 hover:text-sky-300"
            >
              <Plus size={15} /> Add from Phone
            </button>
          </div>

          {/* Phone Gallery Grid */}
          <div className="flex-1 overflow-y-auto px-2 pb-20">
            {gallery.length === 0 ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full h-72 mt-2 rounded-3xl border-2 border-dashed border-white/15 bg-neutral-900/60 hover:bg-neutral-900 flex flex-col items-center justify-center gap-3 px-6 text-center transition"
              >
                <div className="w-14 h-14 rounded-full bg-[#0066ff]/20 flex items-center justify-center text-[#0066ff]">
                  <Film size={28} />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-white">Select photos or videos from your gallery</p>
                  <p className="text-xs text-neutral-400 mt-1">
                    Images are auto-compressed to WebP (~100KB). Videos up to 20 MB.
                  </p>
                </div>
              </button>
            ) : (
              <div className="grid grid-cols-3 gap-1">
                {/* Quick Add tile */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="aspect-[3/4] bg-neutral-900 hover:bg-neutral-800 rounded-lg flex flex-col items-center justify-center gap-1.5 border border-white/10"
                >
                  <Plus size={24} className="text-sky-400" />
                  <span className="text-[11px] font-bold text-neutral-300">Browse</span>
                </button>

                {gallery.map((item) => {
                  const colIdx = collageIds.indexOf(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => (collageMode ? toggleCollagePick(item) : openItemInEditor(item))}
                      className="relative aspect-[3/4] bg-neutral-900 rounded-lg overflow-hidden group"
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
                        <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-bold">
                          {item.duration ? formatSeconds(item.duration) : 'VIDEO'}
                        </span>
                      )}

                      {collageMode && item.kind === 'IMAGE' && (
                        <span
                          className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold border ${
                            colIdx >= 0
                              ? 'bg-[#0066ff] border-white text-white'
                              : 'bg-black/40 border-white/70 text-transparent'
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
            <div className="p-4 border-t border-white/10 bg-neutral-950/95 shrink-0">
              <button
                type="button"
                onClick={startCollageEditor}
                className="w-full py-3 rounded-2xl bg-[#0066ff] hover:bg-[#0052cc] text-sm font-extrabold"
              >
                Create Collage ({collageIds.length} photos)
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: FULL-SCREEN PLAYABLE EDITOR (CUT, DOODLE, TEXT, FILTER) */}
      {step === 'editor' && (
        <div className="relative flex-1 flex flex-col items-center justify-center bg-black overflow-hidden">
          {/* Top Bar */}
          <div className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-4 py-3 bg-gradient-to-b from-black/70 to-transparent">
            <button
              type="button"
              onClick={() => setStep('picker')}
              className="w-9 h-9 rounded-full bg-black/50 backdrop-blur flex items-center justify-center"
              aria-label="Back to gallery"
            >
              <ChevronLeft size={22} />
            </button>

            {mode === 'VIDEO' && (
              <div className="px-3 py-1 rounded-full bg-black/50 backdrop-blur text-[11px] font-bold">
                {formatSeconds(currentTime)} / {formatSeconds(trimEnd - trimStart)}
              </div>
            )}

            <button
              type="button"
              onClick={resetAllAndClose}
              className="w-9 h-9 rounded-full bg-black/50 backdrop-blur flex items-center justify-center"
              aria-label="Close"
            >
              <X size={20} />
            </button>
          </div>

          {/* 9:16 Stage */}
          <div
            ref={stageRef}
            className="relative w-full max-w-[430px] h-full max-h-[88dvh] md:rounded-2xl overflow-hidden bg-neutral-950 flex items-center justify-center"
          >
            {/* Media Layer */}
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
                className={`w-full h-full grid gap-1 bg-black ${
                  selectedCollageItems.length === 2
                    ? 'grid-rows-2'
                    : selectedCollageItems.length === 3
                      ? 'grid-cols-2 grid-rows-2'
                      : 'grid-cols-2 grid-rows-2'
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

            {/* Video Play/Pause Center Indicator */}
            {mode === 'VIDEO' && !isPlaying && activeTool !== 'doodle' && (
              <button
                type="button"
                onClick={toggleVideoPlay}
                className="absolute z-10 w-14 h-14 rounded-full bg-black/55 backdrop-blur flex items-center justify-center"
              >
                <Play size={26} className="fill-white ml-0.5" />
              </button>
            )}

            {/* Text Overlay Layer */}
            {textOverlay?.text.trim() && (
              <div
                style={{ top: `${textOverlay.yRatio * 100}%`, color: textOverlay.color }}
                className="absolute inset-x-6 -translate-y-1/2 z-10 pointer-events-none text-center"
              >
                <span
                  style={{ backgroundColor: textOverlay.bgColor }}
                  className="inline-block px-3 py-1.5 rounded-xl text-xl font-extrabold whitespace-pre-wrap break-words"
                >
                  {textOverlay.text}
                </span>
              </div>
            )}

            {/* Doodle Canvas Layer */}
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

            {/* Right-Side Facebook Reels Toolbar */}
            <div className="absolute right-3 top-1/2 -translate-y-1/2 z-30 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => {
                  if (mode === 'IMAGE') {
                    setFitMode((m) => (m === 'cover' ? 'contain' : 'cover'));
                  } else {
                    setActiveTool((t) => (t === 'cut' ? 'none' : 'cut'));
                  }
                }}
                className={`flex flex-col items-center gap-1 ${
                  activeTool === 'cut' ? 'text-sky-400' : 'text-white'
                }`}
              >
                <span className="w-10 h-10 rounded-full bg-black/55 backdrop-blur flex items-center justify-center">
                  {mode === 'IMAGE' ? <Maximize2 size={18} /> : <Scissors size={18} />}
                </span>
                <span className="text-[10px] font-bold drop-shadow">
                  {mode === 'IMAGE' ? (fitMode === 'cover' ? 'Fill' : 'Fit') : 'Cut'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTool((t) => (t === 'doodle' ? 'none' : 'doodle'))}
                className={`flex flex-col items-center gap-1 ${
                  activeTool === 'doodle' ? 'text-sky-400' : 'text-white'
                }`}
              >
                <span className="w-10 h-10 rounded-full bg-black/55 backdrop-blur flex items-center justify-center">
                  <Paintbrush size={18} />
                </span>
                <span className="text-[10px] font-bold drop-shadow">Doodle</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!textOverlay) {
                    setTextOverlay({
                      text: '',
                      color: '#ffffff',
                      bgColor: 'rgba(0,0,0,0.55)',
                      yRatio: 0.5,
                    });
                  }
                  setActiveTool((t) => (t === 'text' ? 'none' : 'text'));
                }}
                className={`flex flex-col items-center gap-1 ${
                  activeTool === 'text' ? 'text-sky-400' : 'text-white'
                }`}
              >
                <span className="w-10 h-10 rounded-full bg-black/55 backdrop-blur flex items-center justify-center">
                  <Type size={18} />
                </span>
                <span className="text-[10px] font-bold drop-shadow">Text</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTool((t) => (t === 'filter' ? 'none' : 'filter'))}
                className={`flex flex-col items-center gap-1 ${
                  activeTool === 'filter' ? 'text-sky-400' : 'text-white'
                }`}
              >
                <span className="w-10 h-10 rounded-full bg-black/55 backdrop-blur flex items-center justify-center">
                  <Sparkles size={18} />
                </span>
                <span className="text-[10px] font-bold drop-shadow">Effects</span>
              </button>

              {mode === 'VIDEO' && (
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  className="flex flex-col items-center gap-1 text-white"
                >
                  <span className="w-10 h-10 rounded-full bg-black/55 backdrop-blur flex items-center justify-center">
                    {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                  </span>
                  <span className="text-[10px] font-bold drop-shadow">{isMuted ? 'Muted' : 'Audio'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Contextual Tool Drawer (above Next bar) */}
          {activeTool === 'cut' && mode === 'VIDEO' && (
            <div className="w-full max-w-[430px] px-4 py-2.5 bg-neutral-900/95 border-t border-white/10 space-y-2 z-30">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>Trim Clip ({formatSeconds(trimEnd - trimStart)} selected)</span>
                <span className="text-neutral-400">Max {MAX_REEL_DURATION_SEC}s</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-[11px]">
                <label className="space-y-1">
                  <span className="text-neutral-400">Start: {formatSeconds(trimStart)}</span>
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
                    className="w-full accent-[#0066ff]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-neutral-400">End: {formatSeconds(trimEnd)}</span>
                  <input
                    type="range"
                    min={Math.min(videoDuration, trimStart + 1)}
                    max={Math.min(videoDuration || 15, trimStart + MAX_REEL_DURATION_SEC)}
                    step={0.5}
                    value={trimEnd}
                    onChange={(e) => setTrimEnd(Number(e.target.value))}
                    className="w-full accent-[#0066ff]"
                  />
                </label>
              </div>
            </div>
          )}

          {activeTool === 'doodle' && (
            <div className="w-full max-w-[430px] px-4 py-2.5 bg-neutral-900/95 border-t border-white/10 flex items-center justify-between gap-2 z-30">
              <div className="flex items-center gap-1.5">
                {DOODLE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDoodleColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-6 h-6 rounded-full border-2 ${
                      doodleColor === c ? 'border-sky-400 scale-110' : 'border-white/40'
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={2}
                  max={14}
                  value={doodleSize}
                  onChange={(e) => setDoodleSize(Number(e.target.value))}
                  className="w-16 accent-[#0066ff]"
                />
                <button
                  type="button"
                  onClick={() => setStrokes((s) => s.slice(0, -1))}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
                  title="Undo stroke"
                >
                  <Undo2 size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setStrokes([])}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
                  title="Clear doodles"
                >
                  <Eraser size={15} />
                </button>
              </div>
            </div>
          )}

          {activeTool === 'text' && (
            <div className="w-full max-w-[430px] px-4 py-2.5 bg-neutral-900/95 border-t border-white/10 space-y-2 z-30">
              <input
                type="text"
                maxLength={120}
                value={textOverlay?.text ?? ''}
                onChange={(e) =>
                  setTextOverlay((prev) => ({
                    text: e.target.value,
                    color: prev?.color ?? '#ffffff',
                    bgColor: prev?.bgColor ?? 'rgba(0,0,0,0.55)',
                    yRatio: prev?.yRatio ?? 0.5,
                  }))
                }
                placeholder="Type text to show on reel..."
                className="w-full rounded-xl bg-neutral-950 border border-white/15 px-3 py-2 text-xs text-white focus:border-[#0066ff] focus:outline-none"
              />
              <div className="flex items-center justify-between gap-2 text-[11px]">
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
                  className="px-2.5 py-1 rounded-lg bg-white/10 font-bold"
                >
                  Toggle Pill
                </button>
                {mode === 'TEXT' && (
                  <div className="flex items-center gap-1.5">
                    {TEXT_GRADIENTS.map((g, idx) => (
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
                )}
                <button
                  type="button"
                  onClick={() => setActiveTool('none')}
                  className="px-3 py-1 rounded-lg bg-[#0066ff] font-bold inline-flex items-center gap-1"
                >
                  <Check size={13} /> Done
                </button>
              </div>
            </div>
          )}

          {activeTool === 'filter' && (
            <div className="w-full max-w-[430px] px-4 py-2.5 bg-neutral-900/95 border-t border-white/10 flex items-center gap-2 overflow-x-auto z-30">
              {REEL_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterId(f.id)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold border ${
                    filterId === f.id
                      ? 'bg-[#0066ff] border-[#0066ff] text-white'
                      : 'bg-white/10 border-white/10 text-neutral-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          {/* Bottom Next Bar */}
          <div className="w-full max-w-[430px] px-4 py-3 bg-neutral-950 border-t border-white/10 flex items-center justify-between gap-3 z-30">
            {mode === 'VIDEO' ? (
              <button
                type="button"
                onClick={toggleVideoPlay}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold inline-flex items-center gap-1.5"
              >
                {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                {isPlaying ? 'Pause' : 'Play'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStep('picker')}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold"
              >
                Change
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveTool('none');
                setStep('details');
              }}
              className="flex-1 py-2.5 rounded-xl bg-[#0066ff] hover:bg-[#0052cc] text-sm font-extrabold"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: CAPTION, TAGS & SHARE */}
      {step === 'details' && (
        <form
          onSubmit={handlePublish}
          className="flex flex-col h-full max-w-lg w-full mx-auto bg-neutral-950"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
            <button
              type="button"
              onClick={() => setStep(mode === 'URL' ? 'picker' : 'editor')}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
            >
              <ChevronLeft size={20} />
            </button>
            <h2 className="text-base font-extrabold">New reel</h2>
            <div className="w-9" />
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Preview badge */}
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-neutral-900 border border-white/10">
              <div className="w-14 h-20 rounded-xl overflow-hidden bg-black shrink-0 flex items-center justify-center">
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
                  <Sparkles size={20} className="text-sky-400" />
                )}
              </div>
              <div className="text-xs space-y-1">
                <p className="font-extrabold text-white">
                  {mode === 'VIDEO'
                    ? `Video Reel (${formatSeconds(trimEnd - trimStart)})`
                    : mode === 'COLLAGE'
                      ? `Photo Collage (${selectedCollageItems.length} photos)`
                      : mode === 'TEXT'
                        ? 'Text Card Reel'
                        : mode === 'URL'
                          ? `External ${externalMediaType}`
                          : 'Photo Reel'}
                </p>
                <p className="text-neutral-400">
                  {mode === 'VIDEO'
                    ? 'Auto-optimized before upload to save bandwidth.'
                    : 'Auto-compressed to ~100KB WebP for fast loading.'}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-300 mb-1.5">Caption</label>
              <input
                type="text"
                maxLength={300}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write a catchy headline..."
                className="w-full rounded-xl bg-neutral-900 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:border-[#0066ff] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-300 mb-1.5">
                Description / Story
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Share more details about this reel..."
                className="w-full rounded-xl bg-neutral-900 border border-white/15 px-3.5 py-2.5 text-xs text-white focus:border-[#0066ff] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-300 mb-1.5">Hashtags</label>
              <input
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="#food #manila #trending"
                className="w-full rounded-xl bg-neutral-900 border border-white/15 px-3.5 py-2.5 text-xs text-white focus:border-[#0066ff] focus:outline-none"
              />
            </div>
          </div>

          <div className="p-4 border-t border-white/10">
            <button
              type="submit"
              disabled={submitting || (quota ? quota.remainingToday <= 0 : false)}
              className="w-full py-3.5 rounded-2xl bg-[#0066ff] hover:bg-[#0052cc] disabled:opacity-50 text-sm font-extrabold transition"
            >
              {submitting ? progressLabel || 'Sharing reel...' : 'Share Reel'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
