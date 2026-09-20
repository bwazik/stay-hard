import "server-only";

// Round stats and badges reader — server-side only. Calls public.get_round_stats(p_round_id).
import { createClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/avatars";

export interface StatWinner {
  participantId: string;
  name: string;
  avatarUrl: string | null;
  score: number;
}

export type StatCategoryKey = "prayers" | "sunnah" | "productivity" | "records";

export interface StatBadge {
  key: string;
  category: StatCategoryKey;
  title: string;
  description: string;
  unit: string;
  maxScore: number;
  winners: StatWinner[];
  runnerUp: StatWinner | null;
}

export interface StatCategorySection {
  key: StatCategoryKey;
  title: string;
  icon: string;
  badges: StatBadge[];
}

interface RawWinner {
  participantId: string;
  name: string;
  avatarPath: string | null;
  score: number;
}

interface RawBadge {
  key: string;
  category: StatCategoryKey;
  title: string;
  description: string;
  unit: string;
  maxScore: number;
  winners: RawWinner[];
  runnerUp: RawWinner | null;
}

export async function getRoundStats(roundId: string): Promise<StatBadge[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_round_stats", {
    p_round_id: roundId,
  });

  if (error || !Array.isArray(data)) {
    return [];
  }

  const rawBadges = data as RawBadge[];

  return rawBadges.map((b) => ({
    key: b.key,
    category: b.category,
    title: b.title,
    description: b.description,
    unit: b.unit,
    maxScore: b.maxScore,
    winners: (b.winners || []).map((w) => ({
      participantId: w.participantId,
      name: w.name,
      avatarUrl: avatarPublicUrl(w.avatarPath),
      score: w.score,
    })),
    runnerUp: b.runnerUp
      ? {
          participantId: b.runnerUp.participantId,
          name: b.runnerUp.name,
          avatarUrl: avatarPublicUrl(b.runnerUp.avatarPath),
          score: b.runnerUp.score,
        }
      : null,
  }));
}
