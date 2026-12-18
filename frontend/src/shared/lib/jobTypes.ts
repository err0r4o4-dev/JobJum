import type { Schemas } from "@/shared/api/client";

export type JobType = Schemas["JobType"];
export const JOB_TYPES: JobType[] = ["internship", "full_time", "part_time", "contract"];
export const DEFAULT_JOB_TYPE: JobType = "full_time";

const LAST_JOB_TYPE_PREFIX = "jobjum.lastJobType";

function lastJobTypeKey(userId?: string): string {
  return userId ? `${LAST_JOB_TYPE_PREFIX}.${userId}` : LAST_JOB_TYPE_PREFIX;
}

export function isJobType(value: unknown): value is JobType {
  return typeof value === "string" && (JOB_TYPES as readonly string[]).includes(value);
}

export function loadLastJobType(userId?: string): JobType | null {
  try {
    const raw = localStorage.getItem(lastJobTypeKey(userId));
    return isJobType(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveLastJobType(jobType: JobType, userId?: string): void {
  if (!isJobType(jobType)) return;
  try {
    localStorage.setItem(lastJobTypeKey(userId), jobType);
  } catch {
    // Ignore storage failures so saving the application still succeeds.
  }
}

export function resolveDefaultJobType(options: {
  stored?: JobType | null;
  latestApplicationJobType?: JobType | null;
}): JobType {
  if (isJobType(options.stored)) return options.stored;
  if (isJobType(options.latestApplicationJobType)) return options.latestApplicationJobType;
  return DEFAULT_JOB_TYPE;
}
