import type { ExportFormat, FontRecipe, GlyphPath } from "@vect3d/shared";

/** Typed fetch client for the Vect3D API (Phase 5). */

const BASE = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export interface ApiExportJob {
  id: string;
  recipeId: string;
  formats: ExportFormat[];
  status: "queued" | "running" | "succeeded" | "failed";
  artifacts?: Array<{ format: ExportFormat; file: string; sizeBytes: number; sha256: string }>;
  error?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ApiUpload {
  id: string;
  fileName: string;
  sizeBytes: number;
  glyphCount: number;
  glyphs: GlyphPath[];
  createdAt: number;
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, init);
  } catch {
    throw new ApiError("API not reachable — start it with bun run dev:api", 0);
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(body.error ?? `API error ${res.status}`, res.status);
  }
  return (await res.json()) as T;
}

function json(init: RequestInit, body: unknown): RequestInit {
  return { ...init, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

export type CreateProjectInput = Omit<FontRecipe, "id" | "createdAt" | "updatedAt">;

export async function getProjects(): Promise<FontRecipe[]> {
  return req<FontRecipe[]>("/projects");
}

export async function createProject(input: CreateProjectInput): Promise<FontRecipe> {
  return req<FontRecipe>("/projects", json({ method: "POST" }, input));
}

export async function getProject(id: string): Promise<FontRecipe> {
  return req<FontRecipe>(`/projects/${id}`);
}

export async function updateProject(
  id: string,
  patch: Partial<CreateProjectInput>,
): Promise<FontRecipe> {
  return req<FontRecipe>(`/projects/${id}`, json({ method: "PATCH" }, patch));
}

export async function deleteProject(id: string): Promise<{ deleted: boolean; id: string }> {
  return req<{ deleted: boolean; id: string }>(`/projects/${id}`, { method: "DELETE" });
}

export async function createExport(
  projectId: string,
  formats: ExportFormat[],
): Promise<ApiExportJob> {
  return req<ApiExportJob>(`/projects/${projectId}/exports`, json({ method: "POST" }, { formats }));
}

export async function listExports(projectId: string): Promise<ApiExportJob[]> {
  return req<ApiExportJob[]>(`/projects/${projectId}/exports`);
}

export async function getExport(id: string): Promise<ApiExportJob> {
  return req<ApiExportJob>(`/exports/${id}`);
}

export function artifactUrl(exportId: string, file: string): string {
  return `${BASE}/exports/${exportId}/artifacts/${file}`;
}

export async function uploadFont(file: File): Promise<ApiUpload> {
  const fd = new FormData();
  fd.append("file", file);
  return req<ApiUpload>("/uploads", { method: "POST", body: fd });
}
