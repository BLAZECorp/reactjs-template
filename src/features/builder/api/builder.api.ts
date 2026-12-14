import axios from 'axios';
import { storage } from '@/lib/storage/storage';
import type {
  BlockTuple,
  BuilderMode,
  BuilderPricingConfig,
  BuilderProject,
  LabelData,
} from '../types/builder.types';

function getBuilderApiBaseUrl(): string {
  const raw = import.meta.env.VITE_BUILDER_API_URL as string | undefined;
  if (raw && raw.trim()) {
    const clean = raw.trim().replace(/\/+$/, '');
    return /\/api\/v\d+$/i.test(clean) ? clean : `${clean}/api/v1`;
  }
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'https:' : 'http:';
    return `${proto}//${window.location.hostname}:3005/api/v1`;
  }
  return 'http://127.0.0.1:3005/api/v1';
}

const builderClient = axios.create({
  baseURL: getBuilderApiBaseUrl(),
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

builderClient.interceptors.request.use((config) => {
  const token = storage.getAccessToken();
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export async function fetchBuilderPricing(): Promise<BuilderPricingConfig> {
  const res = await builderClient.get<{ success: boolean; data: BuilderPricingConfig }>(
    '/builder/pricing'
  );
  return res.data.data;
}

export async function listBuilderProjects(): Promise<BuilderProject[]> {
  const res = await builderClient.get<{ success: boolean; data: BuilderProject[] }>(
    '/builder/projects'
  );
  return res.data.data;
}

export async function createBuilderProject(payload: {
  title?: string;
  templateId: 'blank' | 'starter-house' | 'cafe' | 'garage';
  mode: BuilderMode;
  targetBudgetPhp?: number | null;
}): Promise<BuilderProject> {
  const res = await builderClient.post<{ success: boolean; data: BuilderProject }>(
    '/builder/projects',
    payload
  );
  return res.data.data;
}

export async function getBuilderProject(id: string): Promise<BuilderProject> {
  const res = await builderClient.get<{ success: boolean; data: BuilderProject }>(
    `/builder/projects/${id}`
  );
  return res.data.data;
}

export async function updateBuilderProject(
  id: string,
  payload: {
    title?: string;
    mode?: BuilderMode;
    targetBudgetPhp?: number | null;
    blocks?: BlockTuple[];
    labels?: LabelData[];
    thumbnailUrl?: string | null;
  }
): Promise<BuilderProject> {
  const res = await builderClient.patch<{ success: boolean; data: BuilderProject }>(
    `/builder/projects/${id}`,
    payload
  );
  return res.data.data;
}

export async function deleteBuilderProject(id: string): Promise<void> {
  await builderClient.delete(`/builder/projects/${id}`);
}

export async function uploadBuilderThumbnail(blob: Blob): Promise<string | null> {
  try {
    const res = await builderClient.post<{
      success: boolean;
      data: { uploadUrl: string; publicUrl: string };
    }>('/builder/thumbnail/presign', { contentType: 'image/webp' });
    const { uploadUrl, publicUrl } = res.data.data;
    const put = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/webp' },
      body: blob,
    });
    return put.ok ? publicUrl : null;
  } catch {
    return null;
  }
}
