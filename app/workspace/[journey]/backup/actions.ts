"use server";
import { backup } from "../../../../lib/backup";
import { journeyContext } from "../../../../lib/db/server";
import { revalidatePath } from "next/cache";
export async function restore(journey: string, input: unknown) {
  const ctx = await journeyContext(journey);
  const file = backup.parse(input);
  if (
    !ctx ||
    ctx.teacher ||
    ctx.user.id !== file.owner ||
    file.journey !== journey
  )
    throw Error("Invalid backup");
  const { data, error } = await ctx.db.rpc("restore_progress", {
    journey,
    checkpoints: file.progress,
  });
  if (error || typeof data !== "number") throw Error("Restore failed");
  revalidatePath("/workspace", "layout");
  return data;
}
