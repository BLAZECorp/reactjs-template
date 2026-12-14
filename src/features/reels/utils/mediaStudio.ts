export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const MAX_REEL_DURATION_SEC = 60;

export type ReelFilterId = 'none' | 'vivid' | 'warm' | 'cool' | 'bw';

export const REEL_FILTERS: { id: ReelFilterId; label: string; css: string }[] = [
  { id: 'none', label: 'Normal', css: 'none' },
  { id: 'vivid', label: 'Vivid', css: 'contrast(1.15) saturate(1.32)' },
  { id: 'warm', label: 'Warm', css: 'sepia(0.22) saturate(1.22) brightness(1.04)' },
  { id: 'cool', label: 'Cool', css: 'hue-rotate(12deg) saturate(1.1) contrast(1.06)' },
  { id: 'bw', label: 'B&W', css: 'grayscale(1) contrast(1.15)' },
];

export interface DoodleStroke {
  color: string;
  size: number;
  /** Normalized 0..1 coordinates relative to the 9:16 stage */
  points: { x: number; y: number }[];
}

export interface TextOverlayItem {
  text: string;
  color: string;
  bgColor: string;
  /** Normalized 0..1 vertical position */
  yRatio: number;
}

export const TEXT_GRADIENTS = [
  { id: 'ocean', label: 'Ocean', from: '#0066ff', to: '#0ea5e9' },
  { id: 'sunset', label: 'Sunset', from: '#f97316', to: '#ec4899' },
  { id: 'midnight', label: 'Night', from: '#0f172a', to: '#312e81' },
  { id: 'emerald', label: 'Mint', from: '#059669', to: '#14b8a6' },
];

export function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function drawStrokesAndText(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: DoodleStroke[],
  textOverlay: TextOverlayItem | null
) {
  ctx.save();
  ctx.filter = 'none';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const stroke of strokes) {
    if (stroke.points.length < 2) continue;
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.size * (width / 360);
    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x * width, stroke.points[0].y * height);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x * width, stroke.points[i].y * height);
    }
    ctx.stroke();
  }

  if (textOverlay && textOverlay.text.trim()) {
    const fontSize = Math.round(width * 0.062);
    ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const lines = textOverlay.text.trim().split('\n').slice(0, 4);
    const lineHeight = fontSize * 1.28;
    const centerY = textOverlay.yRatio * height;
    const startY = centerY - ((lines.length - 1) * lineHeight) / 2;

    lines.forEach((line, idx) => {
      const y = startY + idx * lineHeight;
      const metrics = ctx.measureText(line);
      const padX = fontSize * 0.55;
      const padY = fontSize * 0.25;
      const boxW = Math.min(width - 32, metrics.width + padX * 2);
      const boxH = lineHeight;

      if (textOverlay.bgColor !== 'transparent') {
        ctx.fillStyle = textOverlay.bgColor;
        ctx.beginPath();
        ctx.roundRect(width / 2 - boxW / 2, y - boxH / 2 + padY * 0.2, boxW, boxH - padY * 0.4, 12);
        ctx.fill();
      }
      ctx.fillStyle = textOverlay.color;
      ctx.fillText(line, width / 2, y, width - 48);
    });
  }

  ctx.restore();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: ImageBitmap,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const imgRatio = img.width / img.height;
  const boxRatio = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

/**
 * Renders single photo, multi-photo collage, or gradient text card + filter + doodles + text
 * into a cost-optimized 720x1280 WebP (typically ~80-220KB).
 */
export async function renderCompositeImageToWebP(opts: {
  files: File[];
  gradient?: { from: string; to: string } | null;
  filterCss: string;
  fitMode: 'cover' | 'contain';
  strokes: DoodleStroke[];
  textOverlay: TextOverlayItem | null;
}): Promise<{ blob: Blob; contentType: string }> {
  const W = 720;
  const H = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Background fill
  if (opts.gradient) {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, opts.gradient.from);
    grad.addColorStop(1, opts.gradient.to);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, W, H);
  }

  if (opts.files.length > 0) {
    const bitmaps = await Promise.all(opts.files.slice(0, 4).map((f) => createImageBitmap(f)));
    ctx.save();
    ctx.filter = opts.filterCss || 'none';

    if (bitmaps.length === 1) {
      const bmp = bitmaps[0];
      if (opts.fitMode === 'cover') {
        drawCoverImage(ctx, bmp, 0, 0, W, H);
      } else {
        const scale = Math.min(W / bmp.width, H / bmp.height);
        const dw = bmp.width * scale;
        const dh = bmp.height * scale;
        ctx.drawImage(bmp, (W - dw) / 2, (H - dh) / 2, dw, dh);
      }
    } else if (bitmaps.length === 2) {
      const gap = 8;
      const cellH = (H - gap) / 2;
      drawCoverImage(ctx, bitmaps[0], 0, 0, W, cellH);
      drawCoverImage(ctx, bitmaps[1], 0, cellH + gap, W, cellH);
    } else if (bitmaps.length === 3) {
      const gap = 8;
      const topH = Math.round(H * 0.55);
      const botH = H - topH - gap;
      const halfW = (W - gap) / 2;
      drawCoverImage(ctx, bitmaps[0], 0, 0, W, topH);
      drawCoverImage(ctx, bitmaps[1], 0, topH + gap, halfW, botH);
      drawCoverImage(ctx, bitmaps[2], halfW + gap, topH + gap, halfW, botH);
    } else {
      const gap = 8;
      const halfW = (W - gap) / 2;
      const halfH = (H - gap) / 2;
      drawCoverImage(ctx, bitmaps[0], 0, 0, halfW, halfH);
      drawCoverImage(ctx, bitmaps[1], halfW + gap, 0, halfW, halfH);
      drawCoverImage(ctx, bitmaps[2], 0, halfH + gap, halfW, halfH);
      drawCoverImage(ctx, bitmaps[3], halfW + gap, halfH + gap, halfW, halfH);
    }

    bitmaps.forEach((b) => b.close());
    ctx.restore();
  }

  drawStrokesAndText(ctx, W, H, opts.strokes, opts.textOverlay);

  const contentType = 'image/webp';
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('WebP encoding failed'))),
      contentType,
      0.76
    );
  });

  return { blob, contentType };
}

/**
 * Optimizes / trims / bakes doodles onto a video when edits are present or file > 10MB.
 * Falls back cleanly to original file if MediaRecorder/captureStream is unsupported.
 */
export async function processVideoForUpload(opts: {
  file: File;
  videoEl: HTMLVideoElement | null;
  trimStart: number;
  trimEnd: number;
  totalDuration: number;
  filterCss: string;
  strokes: DoodleStroke[];
  textOverlay: TextOverlayItem | null;
  muted: boolean;
}): Promise<{ blob: Blob; contentType: string; durationSeconds: number }> {
  const trimmedDuration = Math.max(1, Math.min(MAX_REEL_DURATION_SEC, opts.trimEnd - opts.trimStart));
  const isTrimmed = opts.trimStart > 0.2 || opts.trimEnd < opts.totalDuration - 0.2;
  const hasEdits =
    isTrimmed ||
    opts.filterCss !== 'none' ||
    opts.strokes.length > 0 ||
    Boolean(opts.textOverlay?.text.trim());

  // Fast path: untrimmed, unedited, <= 12MB -> upload original directly
  if (!hasEdits && opts.file.size <= 12 * 1024 * 1024) {
    return {
      blob: opts.file,
      contentType: opts.file.type || 'video/mp4',
      durationSeconds: Math.round(trimmedDuration),
    };
  }

  const canRecord =
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'captureStream' in HTMLCanvasElement.prototype &&
    opts.videoEl !== null;

  if (!canRecord || !opts.videoEl) {
    return {
      blob: opts.file,
      contentType: opts.file.type || 'video/mp4',
      durationSeconds: Math.round(trimmedDuration),
    };
  }

  try {
    const srcVideo = document.createElement('video');
    srcVideo.src = opts.videoEl.src;
    srcVideo.muted = opts.muted;
    srcVideo.playsInline = true;
    await new Promise<void>((resolve, reject) => {
      srcVideo.onloadedmetadata = () => resolve();
      srcVideo.onerror = () => reject(new Error('Video load failed'));
    });

    const maxW = 720;
    const ratio = srcVideo.videoWidth > 0 ? srcVideo.videoHeight / srcVideo.videoWidth : 16 / 9;
    const W = Math.min(maxW, srcVideo.videoWidth || 720);
    const H = Math.round(W * ratio);

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    const stream = canvas.captureStream(30);
    // Attach audio track if browser supports video.captureStream() and user didn't mute
    const vidWithStream = srcVideo as HTMLVideoElement & { captureStream?: () => MediaStream };
    if (!opts.muted && typeof vidWithStream.captureStream === 'function') {
      const audioTracks = vidWithStream.captureStream().getAudioTracks();
      audioTracks.forEach((t) => stream.addTrack(t));
    }

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : '';

    const recorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: 1_400_000, // ~1.4 Mbps keeps 30s reel ~5MB
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    srcVideo.currentTime = opts.trimStart;
    await new Promise<void>((resolve) => {
      srcVideo.onseeked = () => resolve();
    });

    const donePromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
    });

    recorder.start(250);
    await srcVideo.play();

    let rafId = 0;
    const renderLoop = () => {
      ctx.save();
      ctx.filter = opts.filterCss || 'none';
      ctx.drawImage(srcVideo, 0, 0, W, H);
      ctx.restore();
      drawStrokesAndText(ctx, W, H, opts.strokes, opts.textOverlay);

      if (srcVideo.currentTime >= opts.trimEnd || srcVideo.ended) {
        srcVideo.pause();
        if (recorder.state === 'recording') recorder.stop();
        cancelAnimationFrame(rafId);
        return;
      }
      rafId = requestAnimationFrame(renderLoop);
    };
    rafId = requestAnimationFrame(renderLoop);

    const outBlob = await donePromise;
    return {
      blob: outBlob,
      contentType: mimeType ? 'video/webm' : opts.file.type || 'video/mp4',
      durationSeconds: Math.round(trimmedDuration),
    };
  } catch {
    return {
      blob: opts.file,
      contentType: opts.file.type || 'video/mp4',
      durationSeconds: Math.round(trimmedDuration),
    };
  }
}
