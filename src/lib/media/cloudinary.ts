import "server-only";
import { createHash } from "node:crypto";
import { parseEnvSubset } from "../env.ts";
import { AUDIO_FORMATS } from "../sound/catalog.ts";
import { ALLOWED_FORMATS, MEDIA_ROOT, MEDIA_TARGETS, type MediaTarget } from "./targets.ts";

export type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string };

/** null when Cloudinary is not configured; the media features then return a controlled 503. */
export function getCloudinaryConfig(): CloudinaryConfig | null {
  try {
    const e = parseEnvSubset(["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"], process.env);
    if (!e.CLOUDINARY_CLOUD_NAME || !e.CLOUDINARY_API_KEY || !e.CLOUDINARY_API_SECRET) return null;
    return { cloudName: e.CLOUDINARY_CLOUD_NAME, apiKey: e.CLOUDINARY_API_KEY, apiSecret: e.CLOUDINARY_API_SECRET };
  } catch {
    return null;
  }
}

/** Cloudinary signature: SHA-1 of the sorted `k=v` pairs joined with `&`, plus the API secret. */
export function signParams(params: Record<string, string | number>, apiSecret: string): string {
  const toSign = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&");
  return createHash("sha1").update(toSign + apiSecret).digest("hex");
}

export type UploadTicket = {
  uploadUrl: string;
  fields: { api_key: string; timestamp: string; signature: string; folder: string; allowed_formats: string };
};

/**
 * Signed parameters for ONE direct browser upload. The folder and the allowed
 * formats are part of the signature, so the browser cannot change them. The
 * secret never leaves the server.
 */
export function createUploadTicket(target: MediaTarget, config: CloudinaryConfig, nowMs = Date.now()): UploadTicket {
  const params = {
    allowed_formats: ALLOWED_FORMATS.join(","),
    folder: `${MEDIA_ROOT}/${MEDIA_TARGETS[target].folder}`,
    timestamp: Math.floor(nowMs / 1000),
  };
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`,
    fields: {
      api_key: config.apiKey,
      timestamp: String(params.timestamp),
      signature: signParams(params, config.apiSecret),
      folder: params.folder,
      allowed_formats: params.allowed_formats,
    },
  };
}

export type CloudinaryResource = { publicId: string; format: string; bytes: number; width: number; height: number };

const TIMEOUT_MS = 8000;
const basicAuth = (c: CloudinaryConfig) => `Basic ${Buffer.from(`${c.apiKey}:${c.apiSecret}`).toString("base64")}`;

/** Looks an uploaded image up on Cloudinary (never trusts client-reported metadata). null = does not exist. */
export async function fetchResource(publicId: string, config = getCloudinaryConfig()): Promise<CloudinaryResource | null> {
  if (!config) throw new Error("cloudinary_not_configured");
  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${config.cloudName}/resources/image/upload/${publicId.split("/").map(encodeURIComponent).join("/")}`,
    { headers: { Authorization: basicAuth(config) }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`cloudinary_lookup_failed_${res.status}`);
  const body = (await res.json()) as Partial<{ public_id: string; format: string; bytes: number; width: number; height: number }>;
  if (!body.public_id || !body.format || !body.bytes || !body.width || !body.height) throw new Error("cloudinary_bad_response");
  return { publicId: body.public_id, format: body.format.toLowerCase(), bytes: body.bytes, width: body.width, height: body.height };
}

/** Best-effort removal of an asset we no longer reference. Returns whether it was deleted. */
export async function destroyAsset(publicId: string, config = getCloudinaryConfig(), nowMs = Date.now()): Promise<boolean> {
  if (!config) return false;
  const timestamp = Math.floor(nowMs / 1000);
  const form = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    api_key: config.apiKey,
    signature: signParams({ public_id: publicId, timestamp }, config.apiSecret),
  });
  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${config.cloudName}/image/destroy`, {
      method: "POST", body: form, signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return false;
    return ((await res.json()) as { result?: string }).result === "ok";
  } catch {
    return false;
  }
}

/** Cloud name only (public by nature; used to build delivery URLs). Never reads the secret. */
export function getCloudName(): string | null {
  try {
    return parseEnvSubset(["CLOUDINARY_CLOUD_NAME"], process.env).CLOUDINARY_CLOUD_NAME ?? null;
  } catch {
    return null;
  }
}

// ---------- audio (Cloudinary treats sound files as "video") ----------
export const AUDIO_FOLDER = `${MEDIA_ROOT}/audio`;

export function createAudioTicket(config: CloudinaryConfig, nowMs = Date.now()): UploadTicket {
  const params = { allowed_formats: AUDIO_FORMATS.join(","), folder: AUDIO_FOLDER, timestamp: Math.floor(nowMs / 1000) };
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudName}/video/upload`,
    fields: {
      api_key: config.apiKey,
      timestamp: String(params.timestamp),
      signature: signParams(params, config.apiSecret),
      folder: params.folder,
      allowed_formats: params.allowed_formats,
    },
  };
}

/** Looks an uploaded sound up on Cloudinary. null = does not exist. */
export async function fetchAudioResource(publicId: string, config: CloudinaryConfig): Promise<{ format: string; bytes: number } | null> {
  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${config.cloudName}/resources/video/upload/${publicId.split("/").map(encodeURIComponent).join("/")}`,
    { headers: { Authorization: basicAuth(config) }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`cloudinary_lookup_failed_${res.status}`);
  const body = (await res.json()) as Partial<{ format: string; bytes: number }>;
  if (!body.format || !body.bytes) throw new Error("cloudinary_bad_response");
  return { format: body.format.toLowerCase(), bytes: body.bytes };
}

/** Best-effort removal of a sound we no longer reference. */
export async function destroyAudio(publicId: string, config: CloudinaryConfig, nowMs = Date.now()): Promise<boolean> {
  const timestamp = Math.floor(nowMs / 1000);
  const form = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    api_key: config.apiKey,
    signature: signParams({ public_id: publicId, timestamp }, config.apiSecret),
  });
  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${config.cloudName}/video/destroy`, {
      method: "POST", body: form, signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return res.ok && ((await res.json()) as { result?: string }).result === "ok";
  } catch {
    return false;
  }
}
