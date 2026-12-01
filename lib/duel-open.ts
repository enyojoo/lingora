import "server-only";
import type { GameKind } from "./word-game";

export type OpenDuel = { id: string; game: GameKind; lesson: string; mine: boolean };

type Db = {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        neq: (column: string, value: string) => {
          gt: (column: string, value: string) => {
            order: (column: string, options: { ascending: boolean }) => {
              limit: (n: number) => PromiseLike<{ data: unknown; error: unknown }>;
            };
          };
        };
      };
    };
  };
};

/**
 * The latest word game of this pair that is still open and was touched in the last half hour, if any.
 * Quiet on failure: a database without the word duel tables simply has none.
 */
export async function loadOpenDuel(db: unknown, journeyId: string, userId: string): Promise<OpenDuel | null> {
  const since = new Date(Date.now() - 30 * 60000).toISOString();
  const { data, error } = await (db as Db)
    .from("word_duels")
    .select("id,host_id,game,lesson_id")
    .eq("journey_id", journeyId)
    .neq("phase", "done")
    .gt("updated_at", since)
    .order("updated_at", { ascending: false })
    .limit(1);
  const row = Array.isArray(data) ? (data[0] as { id: string; host_id: string; game: string; lesson_id: string } | undefined) : undefined;
  if (error || !row || !["dash", "find", "listen"].includes(row.game)) return null;
  return { id: row.id, game: row.game as GameKind, lesson: row.lesson_id, mine: row.host_id === userId };
}
