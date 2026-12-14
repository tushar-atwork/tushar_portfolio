import "server-only";
/**
 * The saved Gemini key and the uploaded resume. Each is its own document in the
 * settings collection, so neither is ever part of the settings the site reads.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Binary } from "mongodb";
import { getDb } from "../db/client.ts";
import { parseEnvSubset } from "../env.ts";
import { open, seal, type Sealed } from "../security/secrets.ts";

type SecretsDoc = { _id: "secrets"; geminiApiKey?: Sealed & { last4: string; updatedAt: Date } };
type ResumeDoc = { _id: "resume"; data: Binary; size: number; updatedAt: Date };

const secrets = async () => (await getDb()).collection<SecretsDoc>("settings");
const resumes = async () => (await getDb()).collection<ResumeDoc>("settings");
const sessionSecret = () => parseEnvSubset(["SESSION_SECRET"], process.env).SESSION_SECRET;

export async function readGeminiKey(): Promise<string | null> {
  const doc = await (await secrets()).findOne({ _id: "secrets" });
  return doc?.geminiApiKey ? open(doc.geminiApiKey, sessionSecret()) : null;
}

/** What the admin screen may know: never the key itself. */
export type GeminiKeyStatus = { source: "saved" | "environment" | "none" | "unreadable"; last4: string | null; updatedAt: string | null };

export async function geminiKeyStatus(): Promise<GeminiKeyStatus> {
  const saved = (await (await secrets()).findOne({ _id: "secrets" }))?.geminiApiKey;
  if (saved) {
    const readable = open(saved, sessionSecret()) !== null;
    return { source: readable ? "saved" : "unreadable", last4: saved.last4, updatedAt: saved.updatedAt.toISOString() };
  }
  return { source: process.env.GOOGLE_GENERATIVE_AI_API_KEY ? "environment" : "none", last4: null, updatedAt: null };
}

export async function saveGeminiKey(key: string): Promise<void> {
  const value = { ...seal(key, sessionSecret()), last4: key.slice(-4), updatedAt: new Date() };
  await (await secrets()).updateOne({ _id: "secrets" }, { $set: { geminiApiKey: value } }, { upsert: true });
}

export async function removeGeminiKey(): Promise<void> {
  await (await secrets()).updateOne({ _id: "secrets" }, { $unset: { geminiApiKey: "" } });
}

export async function getResumeInfo(): Promise<{ size: number; updatedAt: string } | null> {
  const doc = await (await resumes()).findOne({ _id: "resume" }, { projection: { size: 1, updatedAt: 1 } });
  return doc ? { size: doc.size, updatedAt: doc.updatedAt.toISOString() } : null;
}

export async function getResumeFile(): Promise<Buffer | null> {
  const doc = await (await resumes()).findOne({ _id: "resume" });
  return doc ? Buffer.from(doc.data.buffer) : null;
}

export async function saveResume(bytes: Buffer): Promise<void> {
  await (await resumes()).replaceOne({ _id: "resume" }, { data: new Binary(bytes), size: bytes.length, updatedAt: new Date() }, { upsert: true });
}

export async function removeResume(): Promise<void> {
  await (await resumes()).deleteOne({ _id: "resume" });
}

/** Where "Download resume" points: the upload, else a public/resume.pdf shipped with the site, else nowhere. */
export async function resumeHref(): Promise<string | null> {
  try {
    if (await getResumeInfo()) return "/resume";
  } catch {
    // The database being unavailable must not take the page down.
  }
  return existsSync(join(process.cwd(), "public", "resume.pdf")) ? "/resume.pdf" : null;
}
