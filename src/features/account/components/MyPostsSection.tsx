import React, { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Film,
  Heart,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, Modal } from '@/components/ui';
import { normalizeHttpError } from '@/lib/http';
import {
  deleteMyReel,
  fetchMyReels,
  updateMyReel,
  type ReelItem,
} from '@/features/reels/api/reels.api';

export const MyPostsSection: React.FC = () => {
  const queryClient = useQueryClient();
  const [editingReel, setEditingReel] = useState<ReelItem | null>(null);
  const [editCaption, setEditCaption] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editTags, setEditTags] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const { data: posts = [], isLoading } = useQuery({
    queryKey: ['reels', 'mine'],
    queryFn: fetchMyReels,
  });

  const updateMutation = useMutation({
    mutationFn: (vars: {
      id: string;
      caption?: string | null;
      description?: string | null;
      tags?: string[];
    }) =>
      updateMyReel(vars.id, {
        caption: vars.caption,
        description: vars.description,
        tags: vars.tags,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData<ReelItem[]>(['reels', 'mine'], (prev = []) =>
        prev.map((p) => (p.id === updated.id ? updated : p))
      );
      void queryClient.invalidateQueries({ queryKey: ['reels', 'feed'] });
      setEditingReel(null);
      toast.success('Post updated');
    },
    onError: (err) => {
      toast.error(normalizeHttpError(err).message || 'Could not update post');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteMyReel,
    onSuccess: ({ id }) => {
      queryClient.setQueryData<ReelItem[]>(['reels', 'mine'], (prev = []) =>
        prev.filter((p) => p.id !== id)
      );
      void queryClient.invalidateQueries({ queryKey: ['reels', 'feed'] });
      setConfirmDeleteId(null);
      toast.success('Post deleted');
    },
    onError: (err) => {
      toast.error(normalizeHttpError(err).message || 'Could not delete post');
    },
  });

  const openEditModal = (reel: ReelItem) => {
    setEditingReel(reel);
    setEditCaption(reel.caption ?? '');
    setEditDescription(reel.description ?? '');
    setEditTags((reel.tags ?? []).join(' '));
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReel) return;
    const tags = editTags
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    updateMutation.mutate({
      id: editingReel.id,
      caption: editCaption.trim() || null,
      description: editDescription.trim() || null,
      tags,
    });
  };

  return (
    <section className="bg-white rounded-3xl border border-slate-200 p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-extrabold text-slate-950">My Posts</h2>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-extrabold">
              {posts.length}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage, edit, or delete reels you have shared.
          </p>
        </div>

        <Link
          to="/reels"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0066ff] text-white text-xs font-extrabold hover:bg-[#0052cc] transition"
        >
          <Plus size={14} />
          New Reel
        </Link>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <div className="aspect-[9/14] rounded-2xl bg-slate-100 animate-pulse" />
              <div className="h-3.5 w-3/4 rounded bg-slate-100 animate-pulse" />
            </div>
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl bg-slate-50 border border-slate-100 p-8 text-center">
          <Film size={28} className="mx-auto text-slate-400 mb-2" />
          <p className="text-sm font-bold text-slate-800">No posts yet</p>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Share your first photo or video reel to see it here.
          </p>
          <Link
            to="/reels"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0066ff] text-white text-xs font-extrabold"
          >
            <Plus size={14} />
            Create Reel
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {posts.map((post) => (
            <div
              key={post.id}
              className="group rounded-2xl border border-slate-200 overflow-hidden bg-white flex flex-col"
            >
              <div className="relative aspect-[9/14] bg-slate-950 overflow-hidden">
                {post.mediaType === 'VIDEO' && post.videoUrl ? (
                  <video
                    src={post.videoUrl}
                    muted
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={post.imageUrl}
                    alt={post.caption || 'Reel'}
                    className="w-full h-full object-cover"
                  />
                )}

                <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/75 via-black/30 to-transparent flex items-center justify-between text-[11px] font-bold text-white">
                  <span className="inline-flex items-center gap-1">
                    <Heart size={12} className="fill-white" /> {post.likesCount}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageCircle size={12} /> {post.commentsCount}
                  </span>
                </div>
              </div>

              <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                <div>
                  <p className="text-xs font-bold text-slate-900 line-clamp-2">
                    {post.caption || 'Untitled reel'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {new Date(post.createdAt).toLocaleDateString()}
                  </p>
                </div>

                {confirmDeleteId === post.id ? (
                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(post.id)}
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
                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(post)}
                      className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition"
                    >
                      <Pencil size={12} />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(post.id)}
                      className="inline-flex items-center justify-center p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                      aria-label="Delete post"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Post Modal */}
      <Modal
        open={Boolean(editingReel)}
        onClose={() => setEditingReel(null)}
        title="Edit Post"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Caption</label>
            <input
              type="text"
              maxLength={300}
              value={editCaption}
              onChange={(e) => setEditCaption(e.target.value)}
              placeholder="Write a caption..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0066ff] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
            <textarea
              rows={3}
              maxLength={1000}
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              placeholder="Share more details..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs focus:border-[#0066ff] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Hashtags</label>
            <input
              type="text"
              value={editTags}
              onChange={(e) => setEditTags(e.target.value)}
              placeholder="#food #manila #trending"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs focus:border-[#0066ff] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setEditingReel(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={updateMutation.isPending}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>
    </section>
  );
};
