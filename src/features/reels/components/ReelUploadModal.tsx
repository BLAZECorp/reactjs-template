import React, { useState } from 'react';
import { Film, Image as ImageIcon, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Modal } from '@/components/ui';
import {
  createReel,
  presignMediaUpload,
  uploadReelMedia,
  type ReelItem,
  type UploadQuotaInfo,
} from '../api/reels.api';

interface ReelUploadModalProps {
  open: boolean;
  onClose: () => void;
  quota?: UploadQuotaInfo;
  onCreated: (reel: ReelItem, nextQuota: UploadQuotaInfo) => void;
}

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

async function compressImageFile(file: File): Promise<{ blob: Blob; dataUri: string; contentType: string }> {
  const bitmap = await createImageBitmap(file);
  const maxWidth = 1080;
  const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
  const targetW = Math.round(bitmap.width * scale);
  const targetH = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(bitmap, 0, 0, targetW, targetH);

  const contentType = 'image/webp';
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image compression failed'))),
      contentType,
      0.78
    );
  });

  const dataUri = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read compressed image'));
    reader.readAsDataURL(blob);
  });

  return { blob, dataUri, contentType };
}

export const ReelUploadModal: React.FC<ReelUploadModalProps> = ({
  open,
  onClose,
  quota,
  onCreated,
}) => {
  const [mediaType, setMediaType] = useState<'VIDEO' | 'IMAGE'>('VIDEO');
  const [mediaUrl, setMediaUrl] = useState('');
  const [thumbUrl, setThumbUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [description, setDescription] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error('Please pick a file under 20 MB (or paste a video/image URL below).');
      return;
    }

    const detectedType: 'VIDEO' | 'IMAGE' = file.type.startsWith('video/') ? 'VIDEO' : 'IMAGE';
    setMediaType(detectedType);
    setUploadingFile(true);

    try {
      let uploadBlob: Blob = file;
      let contentType = file.type || (detectedType === 'VIDEO' ? 'video/mp4' : 'image/jpeg');
      let fallbackDataUri: string | null = null;

      if (detectedType === 'IMAGE') {
        const compressed = await compressImageFile(file);
        uploadBlob = compressed.blob;
        contentType = compressed.contentType;
        fallbackDataUri = compressed.dataUri;
      }

      // Try fast direct GCS signed PUT first; fall back cleanly to backend upload
      let finalUrl = '';
      try {
        const signed = await presignMediaUpload('reels', contentType);
        const putRes = await fetch(signed.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': contentType },
          body: uploadBlob,
        });
        if (putRes.ok) {
          finalUrl = signed.publicUrl;
        }
      } catch {
        // Fallback to backend upload below
      }

      if (!finalUrl) {
        if (!fallbackDataUri) {
          fallbackDataUri = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('Failed to read file'));
            reader.readAsDataURL(uploadBlob);
          });
        }
        const uploaded = await uploadReelMedia(detectedType, fallbackDataUri);
        finalUrl = uploaded.url;
      }

      if (detectedType === 'VIDEO') {
        setMediaUrl(finalUrl);
      } else {
        setThumbUrl(finalUrl);
      }
      toast.success(`${detectedType === 'VIDEO' ? 'Video' : 'Optimized WebP image'} ready to publish`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Media upload failed');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quota && quota.remainingToday <= 0) {
      toast.error(`Daily upload limit (${quota.limit}/day) reached.`);
      return;
    }

    const finalVideoUrl = mediaType === 'VIDEO' ? mediaUrl.trim() : undefined;
    const finalImageUrl =
      thumbUrl.trim() ||
      (mediaType === 'IMAGE' ? mediaUrl.trim() : '') ||
      'https://placehold.co/720x1280/0f172a/ffffff?text=LetsGrex+Reel';

    if (mediaType === 'VIDEO' && !finalVideoUrl) {
      toast.error('Upload a video file or paste a video URL (MP4/WebM).');
      return;
    }
    if (mediaType === 'IMAGE' && !finalImageUrl) {
      toast.error('Upload an image or paste an image URL.');
      return;
    }

    setSubmitting(true);
    try {
      const tags = tagsRaw
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await createReel({
        mediaType,
        videoUrl: finalVideoUrl,
        imageUrl: finalImageUrl,
        caption: caption.trim() || undefined,
        description: description.trim() || undefined,
        tags,
      });

      toast.success('Reel published!');
      setMediaUrl('');
      setThumbUrl('');
      setCaption('');
      setDescription('');
      setTagsRaw('');
      onCreated(res.reel, res.quota);
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to publish reel');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Upload a Reel">
      <form onSubmit={handleSubmit} className="space-y-4">
        {quota && (
          <div className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700">Daily Upload Quota</span>
            <span className="font-extrabold text-[#0066ff]">
              {quota.remainingToday} of {quota.limit} left today
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMediaType('VIDEO')}
            className={`py-2.5 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 ${
              mediaType === 'VIDEO'
                ? 'border-[#0066ff] bg-blue-50 text-[#0066ff]'
                : 'border-slate-200 text-slate-600'
            }`}
          >
            <Film size={15} /> Video Reel
          </button>
          <button
            type="button"
            onClick={() => setMediaType('IMAGE')}
            className={`py-2.5 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 ${
              mediaType === 'IMAGE'
                ? 'border-[#0066ff] bg-blue-50 text-[#0066ff]'
                : 'border-slate-200 text-slate-600'
            }`}
          >
            <ImageIcon size={15} /> Photo Reel
          </button>
        </div>

        <label className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 cursor-pointer hover:border-[#0066ff]">
          <Upload size={20} className="text-[#0066ff]" />
          <span className="text-xs font-bold text-slate-700">
            {uploadingFile
              ? 'Optimizing & uploading media...'
              : `Select ${mediaType === 'VIDEO' ? 'MP4/WebM Video' : 'Photo'} (<= 20 MB)`}
          </span>
          <input
            type="file"
            accept={mediaType === 'VIDEO' ? 'video/mp4,video/webm,video/quicktime' : 'image/jpeg,image/png,image/webp'}
            onChange={handleFileSelect}
            className="hidden"
          />
        </label>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            {mediaType === 'VIDEO' ? 'Or Paste Video URL (MP4 / WebM)' : 'Or Paste Image URL'}
          </label>
          <input
            type="url"
            value={mediaType === 'VIDEO' ? mediaUrl : thumbUrl}
            onChange={(e) => (mediaType === 'VIDEO' ? setMediaUrl(e.target.value) : setThumbUrl(e.target.value))}
            placeholder={mediaType === 'VIDEO' ? 'https://cdn.example.com/reel.mp4' : 'https://cdn.example.com/photo.jpg'}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#0066ff] focus:outline-none"
          />
        </div>

        <input
          type="text"
          maxLength={300}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Catchy headline or caption..."
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#0066ff] focus:outline-none"
        />

        <textarea
          rows={2}
          maxLength={1000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Write a Twitter-style post note or story..."
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#0066ff] focus:outline-none"
        />

        <input
          type="text"
          value={tagsRaw}
          onChange={(e) => setTagsRaw(e.target.value)}
          placeholder="#food #manila #trending"
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#0066ff] focus:outline-none"
        />

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            isLoading={submitting}
            disabled={uploadingFile || (quota ? quota.remainingToday <= 0 : false)}
          >
            Publish Reel
          </Button>
        </div>
      </form>
    </Modal>
  );
};
