import { redirect } from "next/navigation";

import { getCurrentParticipant } from "@/lib/auth/actions";

// Landing route: sends authenticated users to the app, everyone else to login.
export default async function RootPage() {
  const participant = await getCurrentParticipant();
  redirect(participant ? "/home" : "/login");
}
