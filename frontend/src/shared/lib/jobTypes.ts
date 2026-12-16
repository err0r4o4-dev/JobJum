import type { Schemas } from "@/shared/api/client";

export type JobType = Schemas["JobType"];
export const JOB_TYPES: JobType[] = ["internship", "full_time", "part_time", "contract"];
