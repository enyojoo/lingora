import { z } from "zod";
import { lessonSteps, reviewSteps } from "./activities.ts";

const row = z
  .strictObject({
    unit_id: z.string(),
    activity_id: z.string(),
    completed_at: z.iso.datetime({ offset: true }).nullable(),
  })
  .refine(
    ({ unit_id, activity_id }) =>
      (/^(ru-en|en-ru)-(00[1-9]|0[1-6][0-9]|07[0-2])$/.test(unit_id) &&
        lessonSteps.some((s) => s === activity_id)) ||
      (/^review-0[1-6]$/.test(unit_id) &&
        reviewSteps.some((s) => s === activity_id))
  );
export const backup = z.strictObject({
  format: z.literal("lingora.progress.v1"),
  owner: z.uuid(),
  journey: z.uuid(),
  progress: z
    .array(row)
    .max(78)
    .refine((rows) => new Set(rows.map((r) => r.unit_id)).size === rows.length),
});
export type ProgressBackup = z.infer<typeof backup>;
