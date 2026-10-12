"use server";

import { setLeaderboardHidden } from "@/lib/settings";

export async function toggleLeaderboardVisibility(
  hidden: boolean,
): Promise<{ ok: boolean; error?: string }> {
  return setLeaderboardHidden(hidden);
}
