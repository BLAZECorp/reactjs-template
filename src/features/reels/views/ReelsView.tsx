import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Film,
  Heart,
  MessageCircle,
  Play,
  Plus,
  Send,
  Share2,
  Store,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui';
import { cn } from '@/lib/utils';
import { useAppSelector } from '@/store/hooks';
import {
  fetchMySuperPoints,
  fetchReelComments,
  fetchReelsFeed,
  fetchUploadQuota,
  postReelComment,
  sendWatchHeartbeat,
  toggleReelLike,
  toggleReelSave,
  type ReelCommentItem,
  type ReelItem,
} from '../api/reels.api';
import { SuperPointsCoinWidget } from '../components/SuperPointsCoinWidget';
import { ReelUploadModal } from '../components/ReelUploadModal';

export const ReelsView: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const currentUser = useAppSelector((s) => s.auth.user);

  const [filter, setFilter] = useState<'all' | 'community' | 'stores'>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [mobileCommentsOpen, setMobileCommentsOpen] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [awardBurstKey, setAwardBurstKey] = useState(0);
  const [lastAwarded, setLastAwarded] = useState(1);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mobileScrollRef = useRef<HTMLDivElement | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  const { data: feedData, isLoading } = useQuery({
    queryKey: ['reels', 'feed', filter],
    queryFn: () => fetchReelsFeed({ limit: 20, filter }),
  });

  const { data: quota, refetch: refetchQuota } = useQuery({
    queryKey: ['reels', 'quota'],
    queryFn: fetchUploadQuota,
    enabled: isAuthenticated,
  });

  const { data: superPoints, refetch: refetchSuperPoints } = useQuery({
    queryKey: ['reels', 'super-points'],
    queryFn: fetchMySuperPoints,
    enabled: isAuthenticated,
  });

  const reels = useMemo(() => feedData?.reels ?? [], [feedData?.reels]);
  const currentReel: ReelItem | null = reels[activeIndex] ?? reels[0] ?? null;

  const { data: comments = [], isLoading: loadingComments } = useQuery({
    queryKey: ['reels', 'comments', currentReel?.id],
    queryFn: () => fetchReelComments(currentReel!.id),
    enabled: Boolean(currentReel?.id),
  });

  useEffect(() => {
    const markActive = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('pointerdown', markActive);
    window.addEventListener('wheel', markActive, { passive: true });
    window.addEventListener('keydown', markActive);
    return () => {
      window.removeEventListener('pointerdown', markActive);
      window.removeEventListener('wheel', markActive);
      window.removeEventListener('keydown', markActive);
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !currentReel?.id) return;
    const timer = setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastActivityRef.current > 90_000) return;
      try {
        const res = await sendWatchHeartbeat(currentReel.id, 15);
        queryClient.setQueryData(['reels', 'super-points'], (prev: any) => ({
          ...(prev || {}),
          superPointsBalance: res.superPointsBalance,
          cycleSeconds: res.cycleSeconds,
          dailyEarned: res.dailyEarned,
          dailyLimit: res.dailyLimit,
        }));
        if (res.awardedPoints > 0) {
          setLastAwarded(res.awardedPoints);
          setAwardBurstKey((k) => k + 1);
          toast.success(`+${res.awardedPoints} Super Point earned!`);
        }
      } catch {
        // Non-fatal
      }
    }, 15_000);
    return () => clearInterval(timer);
  }, [isAuthenticated, currentReel?.id, queryClient]);

  const goNext = useCallback(() => {
    lastActivityRef.current = Date.now();
    setActiveIndex((idx) => Math.min(reels.length - 1, idx + 1));
    setIsPaused(false);
  }, [reels.length]);

  const goPrev = useCallback(() => {
    lastActivityRef.current = Date.now();
    setActiveIndex((idx) => Math.max(0, idx - 1));
    setIsPaused(false);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'm') {
        setIsMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev]);

  // Optimistic Heart (Like) Mutation
  const likeMutation = useMutation({
    mutationFn: (reelId: string) => toggleReelLike(reelId),
    onMutate: async (reelId) => {
      if (!isAuthenticated) {
        toast.error('Sign in to like reels');
        navigate({ to: '/login' });
        throw new Error('UNAUTHENTICATED');
      }
      await queryClient.cancelQueries({ queryKey: ['reels', 'feed', filter] });
      const prevFeed = queryClient.getQueryData(['reels', 'feed', filter]);
      queryClient.setQueryData(['reels', 'feed', filter], (prev: any) => {
        if (!prev?.reels) return prev;
        return {
          ...prev,
          reels: prev.reels.map((r: ReelItem) => {
            if (r.id !== reelId) return r;
            const nextLiked = !r.isLiked;
            return {
              ...r,
              isLiked: nextLiked,
              likesCount: Math.max(0, r.likesCount + (nextLiked ? 1 : -1)),
            };
          }),
        };
      });
      return { prevFeed };
    },
    onSuccess: (res, reelId) => {
      queryClient.setQueryData(['reels', 'feed', filter], (prev: any) => {
        if (!prev?.reels) return prev;
        return {
          ...prev,
          reels: prev.reels.map((r: ReelItem) =>
            r.id === reelId ? { ...r, isLiked: res.isLiked, likesCount: res.likesCount } : r
          ),
        };
      });
    },
    onError: (_err, _reelId, ctx) => {
      if (ctx?.prevFeed) {
        queryClient.setQueryData(['reels', 'feed', filter], ctx.prevFeed);
      }
    },
  });

  // Optimistic Bookmark (Save) Mutation
  const saveMutation = useMutation({
    mutationFn: (reelId: string) => toggleReelSave(reelId),
    onMutate: async (reelId) => {
      if (!isAuthenticated) {
        toast.error('Sign in to bookmark reels');
        navigate({ to: '/login' });
        throw new Error('UNAUTHENTICATED');
      }
      await queryClient.cancelQueries({ queryKey: ['reels', 'feed', filter] });
      const prevFeed = queryClient.getQueryData(['reels', 'feed', filter]);
      queryClient.setQueryData(['reels', 'feed', filter], (prev: any) => {
        if (!prev?.reels) return prev;
        return {
          ...prev,
          reels: prev.reels.map((r: ReelItem) => {
            if (r.id !== reelId) return r;
            const nextSaved = !r.isSaved;
            return {
              ...r,
              isSaved: nextSaved,
              savesCount: Math.max(0, r.savesCount + (nextSaved ? 1 : -1)),
            };
          }),
        };
      });
      return { prevFeed };
    },
    onSuccess: (res, reelId) => {
      queryClient.setQueryData(['reels', 'feed', filter], (prev: any) => {
        if (!prev?.reels) return prev;
        return {
          ...prev,
          reels: prev.reels.map((r: ReelItem) =>
            r.id === reelId ? { ...r, isSaved: res.isSaved, savesCount: res.savesCount } : r
          ),
        };
      });
    },
    onError: (_err, _reelId, ctx) => {
      if (ctx?.prevFeed) {
        queryClient.setQueryData(['reels', 'feed', filter], ctx.prevFeed);
      }
    },
  });

  // Optimistic Comment Mutation
  const commentMutation = useMutation({
    mutationFn: ({ reelId, body }: { reelId: string; body: string }) =>
      postReelComment(reelId, body),
    onMutate: async ({ reelId, body }) => {
      if (!isAuthenticated) {
        toast.error('Sign in to reply');
        navigate({ to: '/login' });
        throw new Error('UNAUTHENTICATED');
      }
      setCommentInput('');
      await queryClient.cancelQueries({ queryKey: ['reels', 'comments', reelId] });
      const prevComments = queryClient.getQueryData<ReelCommentItem[]>(['reels', 'comments', reelId]);
      const prevFeed = queryClient.getQueryData(['reels', 'feed', filter]);

      const optimistic: ReelCommentItem = {
        id: `temp-${Date.now()}`,
        reelId,
        userId: currentUser?.id || 'me',
        body,
        likesCount: 0,
        createdAt: new Date().toISOString(),
        user: {
          id: currentUser?.id || 'me',
          firstName: currentUser?.firstName || 'You',
          lastName: currentUser?.lastName || '',
          role: 'CUSTOMER',
        },
      };

      queryClient.setQueryData<ReelCommentItem[]>(['reels', 'comments', reelId], (old = []) => [
        optimistic,
        ...old,
      ]);
      queryClient.setQueryData(['reels', 'feed', filter], (prev: any) => {
        if (!prev?.reels) return prev;
        return {
          ...prev,
          reels: prev.reels.map((r: ReelItem) =>
            r.id === reelId ? { ...r, commentsCount: r.commentsCount + 1 } : r
          ),
        };
      });

      return { prevComments, prevFeed, reelId };
    },
    onSuccess: (created, { reelId }) => {
      queryClient.setQueryData<ReelCommentItem[]>(['reels', 'comments', reelId], (old = []) => [
        created,
        ...old.filter((c) => !c.id.startsWith('temp-')),
      ]);
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prevComments) {
        queryClient.setQueryData(['reels', 'comments', ctx.reelId], ctx.prevComments);
      }
      if (ctx?.prevFeed) {
        queryClient.setQueryData(['reels', 'feed', filter], ctx.prevFeed);
      }
      toast.error('Could not post reply');
    },
  });

  const handleOpenUpload = () => {
    if (!isAuthenticated) {
      toast.error('Please sign in to upload a reel');
      navigate({ to: '/login' });
      return;
    }
    setUploadOpen(true);
  };

  const handleShare = async (reel: ReelItem) => {
    const shareUrl = `${window.location.origin}/reels?id=${reel.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: reel.caption || 'LetsGrex Reel', url: shareUrl });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        toast.success('Reel link copied!');
      }
    } catch {
      // Cancelled
    }
  };

  const renderCreatorName = (r: ReelItem) => {
    if (r.store?.name) return r.store.name;
    if (r.uploader) return `${r.uploader.firstName ?? ''} ${r.uploader.lastName ?? ''}`.trim() || 'Community Creator';
    return 'LetsGrex Creator';
  };

  const togglePlayPause = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      void videoRef.current.play();
      setIsPaused(false);
    } else {
      videoRef.current.pause();
      setIsPaused(true);
    }
  };

  const handleSendComment = () => {
    if (!currentReel || !commentInput.trim() || commentMutation.isPending) return;
    commentMutation.mutate({ reelId: currentReel.id, body: commentInput.trim() });
  };

  return (
    <div className="h-[calc(100dvh-64px)] md:h-[calc(100vh-72px)] overflow-hidden bg-[#f8fafc] md:py-4">
      {/* =====================================================
          DESKTOP & TABLET LAYOUT (Facebook Reels + Twitter/X)
      ===================================================== */}
      <div className="hidden md:grid h-full max-w-7xl mx-auto px-4 lg:px-6 grid-cols-12 gap-5 items-stretch">
        {/* Left Rail */}
        <aside className="col-span-3 space-y-4 overflow-y-auto no-scrollbar">
          <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-1.5 shadow-2xs">
            <div className="px-2.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Reels Feed
            </div>
            {(
              [
                { id: 'all', label: 'For You' },
                { id: 'community', label: 'Community' },
                { id: 'stores', label: 'Food & Stores' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilter(tab.id);
                  setActiveIndex(0);
                }}
                className={cn(
                  'w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-bold transition-colors',
                  filter === tab.id
                    ? 'bg-blue-50 text-[#0066ff]'
                    : 'text-slate-700 hover:bg-slate-100'
                )}
              >
                {tab.label}
              </button>
            ))}

            <div className="pt-2">
              <button
                type="button"
                onClick={handleOpenUpload}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0066ff] hover:bg-[#0052cc] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs transition-colors"
              >
                <Plus size={15} />
                <span>Upload Reel</span>
                {quota && (
                  <span className="ml-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px]">
                    {quota.remainingToday}/{quota.limit}
                  </span>
                )}
              </button>
            </div>
          </div>

          {isAuthenticated ? (
            <SuperPointsCoinWidget
              balance={superPoints?.superPointsBalance ?? 0}
              cycleSeconds={superPoints?.cycleSeconds ?? 0}
              dailyEarned={superPoints?.dailyEarned ?? 0}
              dailyLimit={superPoints?.dailyLimit ?? 60}
              awardBurstKey={awardBurstKey}
              lastAwarded={lastAwarded}
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
              <div className="text-xs font-extrabold text-slate-900">Earn Super Points</div>
              <p className="text-xs text-slate-500">
                Sign in to earn +1 Super Point coin every minute you watch &amp; scroll Reels.
              </p>
              <Link
                to="/login"
                className="inline-block text-xs font-extrabold text-[#0066ff] hover:underline"
              >
                Sign In to Earn &rarr;
              </Link>
            </div>
          )}
        </aside>

        {/* Center Stage: Facebook Reels 9:16 Theater */}
        <main className="col-span-5 h-full flex items-center justify-center gap-3 overflow-hidden">
          {isLoading ? (
            <div className="w-full max-w-[380px] h-full max-h-[680px] rounded-3xl bg-slate-900/90 animate-pulse" />
          ) : !currentReel ? (
            <div className="w-full max-w-[380px] h-full max-h-[680px] rounded-3xl bg-slate-900 text-white flex flex-col items-center justify-center p-6 text-center space-y-3">
              <Film size={32} className="text-slate-400" />
              <div className="text-base font-extrabold">No Reels Yet</div>
              <p className="text-xs text-slate-400">Be the first to share a vertical video or photo reel today!</p>
              <Button size="sm" onClick={handleOpenUpload}>
                Upload Reel
              </Button>
            </div>
          ) : (
            <>
              <div className="relative w-full max-w-[380px] h-full max-h-[680px] rounded-3xl overflow-hidden bg-slate-950 shadow-xl border border-slate-800 select-none">
                {currentReel.mediaType === 'VIDEO' && currentReel.videoUrl ? (
                  <video
                    ref={videoRef}
                    key={currentReel.id}
                    src={currentReel.videoUrl}
                    poster={currentReel.imageUrl}
                    autoPlay
                    loop
                    playsInline
                    muted={isMuted}
                    onClick={togglePlayPause}
                    className="w-full h-full object-cover cursor-pointer"
                  />
                ) : (
                  <img
                    src={currentReel.imageUrl}
                    alt={currentReel.caption || 'Reel'}
                    className="w-full h-full object-cover"
                  />
                )}

                {isPaused && currentReel.mediaType === 'VIDEO' && (
                  <div
                    onClick={togglePlayPause}
                    className="absolute inset-0 flex items-center justify-center bg-black/25 cursor-pointer"
                  >
                    <div className="w-14 h-14 rounded-full bg-black/60 text-white flex items-center justify-center">
                      <Play size={26} />
                    </div>
                  </div>
                )}

                {currentReel.mediaType === 'VIDEO' && (
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70"
                  >
                    {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                  </button>
                )}

                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/70 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 text-white text-xs font-bold flex items-center justify-between">
                  <span>@{renderCreatorName(currentReel).toLowerCase().replace(/\s+/g, '')}</span>
                  <span className="text-[11px] text-white/75">
                    {activeIndex + 1} / {reels.length}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={activeIndex === 0}
                  onClick={goPrev}
                  className="w-10 h-10 rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center shadow-xs"
                  aria-label="Previous reel"
                >
                  <ChevronUp size={18} />
                </button>
                <button
                  type="button"
                  disabled={activeIndex >= reels.length - 1}
                  onClick={goNext}
                  className="w-10 h-10 rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center shadow-xs"
                  aria-label="Next reel"
                >
                  <ChevronDown size={18} />
                </button>
              </div>
            </>
          )}
        </main>

        {/* Right Panel: Skeleton Loading OR Twitter/X Post + Comments */}
        <aside className="col-span-4 h-full overflow-hidden">
          {isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 animate-pulse h-full max-h-[680px]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-slate-200" />
                <div className="space-y-2 flex-1">
                  <div className="h-3.5 w-36 rounded bg-slate-200" />
                  <div className="h-2.5 w-24 rounded bg-slate-100" />
                </div>
              </div>
              <div className="space-y-2">
                <div className="h-4 w-3/4 rounded bg-slate-200" />
                <div className="h-3 w-full rounded bg-slate-100" />
                <div className="h-3 w-5/6 rounded bg-slate-100" />
              </div>
              <div className="flex gap-2">
                <div className="h-5 w-16 rounded-full bg-slate-100" />
                <div className="h-5 w-20 rounded-full bg-slate-100" />
              </div>
              <div className="border-t border-slate-100 pt-3 flex justify-between">
                <div className="h-7 w-14 rounded-xl bg-slate-100" />
                <div className="h-7 w-14 rounded-xl bg-slate-100" />
                <div className="h-7 w-14 rounded-xl bg-slate-100" />
                <div className="h-7 w-10 rounded-xl bg-slate-100" />
              </div>
              <div className="space-y-3 pt-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-slate-200 shrink-0" />
                    <div className="h-12 flex-1 rounded-2xl bg-slate-100" />
                  </div>
                ))}
              </div>
            </div>
          ) : currentReel ? (
            <div className="rounded-2xl border border-slate-200 bg-white flex flex-col h-full max-h-[680px] shadow-2xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-full bg-[#0066ff] text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                      {renderCreatorName(currentReel).slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-slate-950">
                        {renderCreatorName(currentReel)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {new Date(currentReel.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                  {currentReel.store && (
                    <Link
                      to="/food"
                      className="inline-flex items-center gap-1 rounded-full bg-blue-50 text-[#0066ff] px-3 py-1 text-[11px] font-bold"
                    >
                      <Store size={12} /> Visit Store
                    </Link>
                  )}
                </div>

                {currentReel.caption && (
                  <p className="text-sm font-bold text-slate-900">{currentReel.caption}</p>
                )}
                {currentReel.description && (
                  <p className="text-xs text-slate-600 leading-relaxed">{currentReel.description}</p>
                )}
                {currentReel.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {currentReel.tags.map((tag, i) => (
                      <span key={i} className="text-xs font-bold text-[#0066ff]">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs font-bold text-slate-600">
                  <button
                    type="button"
                    onClick={() => likeMutation.mutate(currentReel.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-slate-100 active:scale-95 transition-all',
                      currentReel.isLiked && 'text-rose-600'
                    )}
                  >
                    <Heart size={16} className={currentReel.isLiked ? 'fill-rose-600' : ''} />
                    <span>{currentReel.likesCount}</span>
                  </button>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5">
                    <MessageCircle size={16} />
                    <span>{currentReel.commentsCount}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => saveMutation.mutate(currentReel.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-slate-100 active:scale-95 transition-all',
                      currentReel.isSaved && 'text-[#0066ff]'
                    )}
                  >
                    <Bookmark size={16} className={currentReel.isSaved ? 'fill-[#0066ff]' : ''} />
                    <span>{currentReel.savesCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShare(currentReel)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-slate-100"
                  >
                    <Share2 size={16} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {loadingComments ? (
                  <div className="space-y-3 animate-pulse">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="flex gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-slate-200 shrink-0" />
                        <div className="h-11 flex-1 rounded-2xl bg-slate-100" />
                      </div>
                    ))}
                  </div>
                ) : comments.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    No replies yet. Start the conversation!
                  </p>
                ) : (
                  comments.map((c) => (
                    <div key={c.id} className="flex gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 font-bold text-[11px] flex items-center justify-center shrink-0">
                        {(c.user.firstName || 'U').slice(0, 1)}
                      </div>
                      <div className="flex-1 rounded-2xl bg-slate-50 px-3 py-2">
                        <div className="text-[11px] font-extrabold text-slate-900">
                          {`${c.user.firstName ?? ''} ${c.user.lastName ?? ''}`.trim() || 'User'}
                        </div>
                        <p className="text-xs text-slate-700 mt-0.5">{c.body}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-3 border-t border-slate-100 flex gap-2">
                <input
                  type="text"
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSendComment();
                  }}
                  placeholder="Post your reply..."
                  className="flex-1 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs focus:bg-white focus:border-[#0066ff] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!commentInput.trim() || commentMutation.isPending}
                  onClick={handleSendComment}
                  className="w-9 h-9 rounded-full bg-[#0066ff] text-white flex items-center justify-center disabled:opacity-40"
                >
                  <Send size={14} />
                </button>
              </div>
            </div>
          ) : null}
        </aside>
      </div>

      {/* =====================================================
          SMALL SCREEN LAYOUT (Fixed frame, only reels scroll)
      ===================================================== */}
      <div className="md:hidden relative h-full bg-slate-950 overflow-hidden">
        <div className="absolute top-3 inset-x-3 z-30 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-full bg-black/55 backdrop-blur px-1.5 py-1">
            {(
              [
                { id: 'all', label: 'For You' },
                { id: 'community', label: 'Community' },
                { id: 'stores', label: 'Stores' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilter(tab.id);
                  setActiveIndex(0);
                }}
                className={cn(
                  'px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors',
                  filter === tab.id ? 'bg-white text-slate-950' : 'text-white/80'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {isAuthenticated && (
              <SuperPointsCoinWidget
                compact
                balance={superPoints?.superPointsBalance ?? 0}
                cycleSeconds={superPoints?.cycleSeconds ?? 0}
                dailyEarned={superPoints?.dailyEarned ?? 0}
                dailyLimit={superPoints?.dailyLimit ?? 60}
                awardBurstKey={awardBurstKey}
                lastAwarded={lastAwarded}
              />
            )}
            <button
              type="button"
              onClick={handleOpenUpload}
              className="w-8 h-8 rounded-full bg-[#0066ff] text-white flex items-center justify-center shadow-md"
              aria-label="Upload Reel"
            >
              <Plus size={16} />
            </button>
          </div>
        </div>

        <div
          ref={mobileScrollRef}
          onScroll={(e) => {
            lastActivityRef.current = Date.now();
            const el = e.currentTarget;
            const idx = Math.round(el.scrollTop / Math.max(1, el.clientHeight));
            if (idx !== activeIndex && idx >= 0 && idx < reels.length) {
              setActiveIndex(idx);
            }
          }}
          className="h-full overflow-y-auto snap-y snap-mandatory no-scrollbar"
        >
          {reels.length === 0 && !isLoading ? (
            <div className="h-full flex flex-col items-center justify-center text-white p-6 text-center space-y-3">
              <Film size={32} className="text-slate-400" />
              <div className="text-base font-extrabold">No Reels Yet</div>
              <Button size="sm" onClick={handleOpenUpload}>
                Upload First Reel
              </Button>
            </div>
          ) : (
            reels.map((r, idx) => (
              <div key={r.id} className="relative h-full w-full snap-start shrink-0 bg-slate-950">
                {r.mediaType === 'VIDEO' && r.videoUrl ? (
                  <video
                    src={r.videoUrl}
                    poster={r.imageUrl}
                    autoPlay={idx === activeIndex}
                    loop
                    playsInline
                    muted={isMuted}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={r.imageUrl}
                    alt={r.caption || 'Reel'}
                    className="w-full h-full object-cover"
                  />
                )}

                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />

                <div className="absolute right-3 bottom-6 z-20 flex flex-col items-center gap-4 text-white">
                  <button
                    type="button"
                    onClick={() => likeMutation.mutate(r.id)}
                    className="flex flex-col items-center gap-0.5 active:scale-90 transition-transform"
                  >
                    <Heart size={24} className={r.isLiked ? 'fill-rose-500 text-rose-500' : ''} />
                    <span className="text-[11px] font-bold">{r.likesCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileCommentsOpen(true)}
                    className="flex flex-col items-center gap-0.5"
                  >
                    <MessageCircle size={24} />
                    <span className="text-[11px] font-bold">{r.commentsCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => saveMutation.mutate(r.id)}
                    className="flex flex-col items-center gap-0.5 active:scale-90 transition-transform"
                  >
                    <Bookmark size={24} className={r.isSaved ? 'fill-[#0066ff] text-[#0066ff]' : ''} />
                    <span className="text-[11px] font-bold">{r.savesCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShare(r)}
                    className="flex flex-col items-center gap-0.5"
                  >
                    <Share2 size={22} />
                  </button>
                  {r.mediaType === 'VIDEO' && (
                    <button
                      type="button"
                      onClick={() => setIsMuted((m) => !m)}
                      className="w-9 h-9 rounded-full bg-black/50 flex items-center justify-center"
                    >
                      {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                    </button>
                  )}
                </div>

                <div className="absolute left-4 right-16 bottom-6 z-20 text-white space-y-1">
                  <div className="text-sm font-extrabold">{renderCreatorName(r)}</div>
                  {r.caption && <div className="text-xs font-semibold line-clamp-2">{r.caption}</div>}
                  {r.tags.length > 0 && (
                    <div className="text-[11px] text-blue-300 font-bold truncate">
                      {r.tags.join(' ')}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <AnimatePresence>
          {mobileCommentsOpen && currentReel && (
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="absolute inset-x-0 bottom-0 z-40 h-[65%] rounded-t-3xl bg-white flex flex-col shadow-2xl"
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <span className="text-sm font-extrabold text-slate-900">
                  Comments ({currentReel.commentsCount})
                </span>
                <button type="button" onClick={() => setMobileCommentsOpen(false)}>
                  <X size={20} className="text-slate-500" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {comments.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">No comments yet.</p>
                ) : (
                  comments.map((c) => (
                    <div key={c.id} className="rounded-2xl bg-slate-50 px-3 py-2">
                      <div className="text-[11px] font-extrabold text-slate-900">
                        {`${c.user.firstName ?? ''} ${c.user.lastName ?? ''}`.trim() || 'User'}
                      </div>
                      <p className="text-xs text-slate-700 mt-0.5">{c.body}</p>
                    </div>
                  ))
                )}
              </div>
              <div className="p-3 border-t border-slate-100 flex gap-2">
                <input
                  type="text"
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSendComment();
                  }}
                  placeholder="Write a comment..."
                  className="flex-1 rounded-full border border-slate-200 px-4 py-2 text-xs focus:border-[#0066ff] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!commentInput.trim() || commentMutation.isPending}
                  onClick={handleSendComment}
                  className="w-9 h-9 rounded-full bg-[#0066ff] text-white flex items-center justify-center"
                >
                  <Send size={14} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <ReelUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        quota={quota}
        onCreated={() => {
          void queryClient.invalidateQueries({ queryKey: ['reels', 'feed'] });
          void refetchQuota();
          void refetchSuperPoints();
          setActiveIndex(0);
        }}
      />
    </div>
  );
};
