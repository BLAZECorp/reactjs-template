import { httpClient, type ApiResponse } from '@/lib/http';

export interface ReelItem {
  id: string;
  mediaType: 'IMAGE' | 'VIDEO';
  imageUrl: string;
  videoUrl: string | null;
  durationSeconds: number | null;
  blurHash: string | null;
  caption: string | null;
  description: string | null;
  tags: string[];
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  savesCount: number;
  isLiked?: boolean;
  isSaved?: boolean;
  createdAt: string;
  storeId: string | null;
  uploaderId: string;
  uploader?: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    role: string;
  } | null;
  store?: {
    id: string;
    name: string;
    imageUrl: string | null;
    cuisineType: string | null;
  } | null;
}

export interface ReelCommentItem {
  id: string;
  reelId: string;
  userId: string;
  body: string;
  likesCount: number;
  createdAt: string;
  user: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    role: string;
  };
}

export interface UploadQuotaInfo {
  usedToday: number;
  limit: number;
  remainingToday: number;
  resetsAt: string;
}

export interface SuperPointsSummary {
  superPointsBalance: number;
  pointsPerMinute: number;
  dailyEarned: number;
  dailyLimit: number;
  cycleSeconds: number;
}

export async function fetchReelsFeed(params?: {
  cursor?: string;
  limit?: number;
  filter?: 'all' | 'community' | 'stores';
}): Promise<{ reels: ReelItem[]; nextCursor: string | null; hasNextPage: boolean }> {
  const res = await httpClient.get<
    ApiResponse<{ reels: ReelItem[]; nextCursor: string | null; hasNextPage: boolean }>
  >('/reels', { params });
  return res.data.data;
}

export async function fetchUploadQuota(): Promise<UploadQuotaInfo> {
  const res = await httpClient.get<ApiResponse<UploadQuotaInfo>>('/reels/upload-quota');
  return res.data.data;
}

export async function uploadReelMedia(
  mediaType: 'IMAGE' | 'VIDEO',
  dataUri: string
): Promise<{ id: string; mediaType: 'IMAGE' | 'VIDEO'; url: string }> {
  const res = await httpClient.post<
    ApiResponse<{ id: string; mediaType: 'IMAGE' | 'VIDEO'; url: string }>
  >('/reels/upload-media', { mediaType, dataUri });
  return res.data.data;
}

export async function presignMediaUpload(
  folder: 'reels' | 'food' | 'supermall' | 'general',
  contentType: string
): Promise<{ uploadUrl: string; publicUrl: string; key: string; expiresInSeconds: number }> {
  const res = await httpClient.post<
    ApiResponse<{ uploadUrl: string; publicUrl: string; key: string; expiresInSeconds: number }>
  >('/storage/presign', { folder, contentType });
  return res.data.data;
}

export async function createReel(payload: {
  mediaType: 'IMAGE' | 'VIDEO';
  imageUrl?: string;
  videoUrl?: string;
  durationSeconds?: number;
  caption?: string;
  description?: string;
  tags?: string[];
  storeId?: string | null;
}) {
  const res = await httpClient.post<ApiResponse<{ reel: ReelItem; quota: UploadQuotaInfo }>>(
    '/reels',
    payload
  );
  return res.data.data;
}

export async function fetchReelComments(reelId: string): Promise<ReelCommentItem[]> {
  const res = await httpClient.get<ApiResponse<ReelCommentItem[]>>(`/reels/${reelId}/comments`);
  return res.data.data;
}

export async function postReelComment(reelId: string, body: string): Promise<ReelCommentItem> {
  const res = await httpClient.post<ApiResponse<ReelCommentItem>>(`/reels/${reelId}/comments`, {
    body,
  });
  return res.data.data;
}

export async function toggleReelLike(reelId: string) {
  const res = await httpClient.post<ApiResponse<{ isLiked: boolean; likesCount: number }>>(
    `/reels/${reelId}/like`
  );
  return res.data.data;
}

export async function toggleReelSave(reelId: string) {
  const res = await httpClient.post<ApiResponse<{ isSaved: boolean; savesCount: number }>>(
    `/reels/${reelId}/save`
  );
  return res.data.data;
}

export async function fetchMySuperPoints(): Promise<SuperPointsSummary> {
  const res = await httpClient.get<ApiResponse<SuperPointsSummary>>('/reels/super-points/me');
  return res.data.data;
}

export async function sendWatchHeartbeat(
  reelId: string,
  watchedDeltaSec = 15
): Promise<{
  awardedPoints: number;
  superPointsBalance: number;
  cycleSeconds: number;
  dailyEarned: number;
  dailyLimit: number;
  throttled: boolean;
}> {
  const res = await httpClient.post<
    ApiResponse<{
      awardedPoints: number;
      superPointsBalance: number;
      cycleSeconds: number;
      dailyEarned: number;
      dailyLimit: number;
      throttled: boolean;
    }>
  >('/reels/watch-heartbeat', { reelId, watchedDeltaSec });
  return res.data.data;
}

export async function fetchMyReels(): Promise<ReelItem[]> {
  const res = await httpClient.get<ApiResponse<ReelItem[]>>('/reels/mine');
  return res.data.data;
}

export async function updateMyReel(
  reelId: string,
  payload: { caption?: string | null; description?: string | null; tags?: string[] }
): Promise<ReelItem> {
  const res = await httpClient.patch<ApiResponse<ReelItem>>(`/reels/${reelId}`, payload);
  return res.data.data;
}

export async function deleteMyReel(reelId: string): Promise<{ deleted: boolean; id: string }> {
  const res = await httpClient.delete<ApiResponse<{ deleted: boolean; id: string }>>(
    `/reels/${reelId}`
  );
  return res.data.data;
}
