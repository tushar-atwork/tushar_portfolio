import "server-only";
import type { Collection, Db } from "mongodb";
import { getDb } from "./client.ts";
import type {
  AdminSessionDoc, AiExperimentDoc, AiNoteDoc, AuditLogDoc, ContactMessageDoc,
  ExperienceDoc, ProfileDoc, ProjectDoc, SettingsDoc, SkillDoc, UsageCounterDoc,
} from "./schemas.ts";

/** The 11 collections. Names are fixed here and used by the index script. */
export const COLLECTION_NAMES = {
  profile: "profile",
  projects: "projects",
  skills: "skills",
  experience: "experience",
  aiExperiments: "aiExperiments",
  settings: "settings",
  aiNotes: "aiNotes",
  adminSessions: "adminSessions",
  auditLogs: "auditLogs",
  contactMessages: "contactMessages",
  usageCounters: "usageCounters",
} as const;

export type Collections = {
  profile: Collection<ProfileDoc>;
  projects: Collection<ProjectDoc>;
  skills: Collection<SkillDoc>;
  experience: Collection<ExperienceDoc>;
  aiExperiments: Collection<AiExperimentDoc>;
  settings: Collection<SettingsDoc>;
  aiNotes: Collection<AiNoteDoc>;
  adminSessions: Collection<AdminSessionDoc>;
  auditLogs: Collection<AuditLogDoc>;
  contactMessages: Collection<ContactMessageDoc>;
  usageCounters: Collection<UsageCounterDoc>;
};

export function collectionsFor(db: Db): Collections {
  const n = COLLECTION_NAMES;
  return {
    profile: db.collection(n.profile),
    projects: db.collection(n.projects),
    skills: db.collection(n.skills),
    experience: db.collection(n.experience),
    aiExperiments: db.collection(n.aiExperiments),
    settings: db.collection(n.settings),
    aiNotes: db.collection(n.aiNotes),
    adminSessions: db.collection(n.adminSessions),
    auditLogs: db.collection(n.auditLogs),
    contactMessages: db.collection(n.contactMessages),
    usageCounters: db.collection(n.usageCounters),
  };
}

export async function getCollections(): Promise<Collections> {
  return collectionsFor(await getDb());
}
