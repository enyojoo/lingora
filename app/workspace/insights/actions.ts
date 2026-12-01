"use server";
import { revalidatePath } from "next/cache";
import { account } from "../../../lib/db/server";
import { loveKeys, loveQuiz, personalityItems, scoreLove, scorePersonality, type LoveKey } from "../../../lib/insights";

const validOrder = (items: unknown): items is LoveKey[] =>
  Array.isArray(items) && items.length === 5 && new Set(items).size === 5 && items.every((x) => loveKeys.includes(x as LoveKey));

/** Saves a ranking the person made themselves (or adjusted after the quiz). */
export async function saveLove(receive: string[], give: string[] | null, note: string, method: "quiz" | "ranked") {
  const { db } = await account();
  if (!validOrder(receive) || (give !== null && !validOrder(give))) throw Error("Invalid ranking");
  const { error } = await db.rpc("save_love_languages", { receive, give, note: note.trim().slice(0, 200), method });
  if (error) throw Error("Could not save");
  revalidatePath("/workspace/insights");
}

/** Scores the quiz on the server so the ranking always matches the answers. */
export async function submitLoveQuiz(answers: number[]) {
  const quiz = loveQuiz();
  if (answers.length !== quiz.length || answers.some((a) => a !== 0 && a !== 1)) throw Error("Invalid answers");
  return scoreLove(answers, quiz);
}

export async function submitPersonality(answers: number[]) {
  const { db } = await account();
  if (answers.length !== personalityItems.length || answers.some((a) => !Number.isInteger(a) || a < 1 || a > 5))
    throw Error("Invalid answers");
  const { error } = await db.rpc("save_personality", { scores: scorePersonality(answers) });
  if (error) throw Error("Could not save");
  revalidatePath("/workspace/insights");
}

export async function setSharing(love: boolean, personality: boolean) {
  const { db } = await account();
  const { error } = await db.rpc("set_insight_sharing", { love, personality });
  if (error) throw Error("Could not change sharing");
  revalidatePath("/workspace/insights");
}

export async function markIdea(idea: string, status: "done" | "skip" | "clear") {
  const { db } = await account();
  const { error } = await db.rpc("mark_care_idea", { idea, status });
  if (error) throw Error("Could not save");
  revalidatePath("/workspace/insights");
}

export async function deleteInsights() {
  const { db } = await account();
  const { error } = await db.rpc("delete_my_insights");
  if (error) throw Error("Could not delete");
  revalidatePath("/workspace/insights");
}
