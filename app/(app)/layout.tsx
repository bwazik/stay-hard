import { redirect } from "next/navigation";

import { getCurrentParticipant } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";
import { BottomNav, type NavItem } from "@/components/ui/bottom-nav";
import { NavVisibilityProvider } from "@/components/ui/nav-visibility";
import { PushInit } from "@/components/push";

// Frequency-ordered for an RTL habit tracker (rightmost = home). Labels
// kept short for 360px screens; bad-habits label is explicit on purpose.

const BASE_ITEMS: NavItem[] = [
  {
    href: "/home",
    label: "الرئيسية",
    icon: "M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75",
  },
  {
    href: "/challenge",
    label: "التحدي",
    icon: "M11.35 3.836c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m8.9-4.414c.376.023.75.05 1.124.08 1.131.094 1.976 1.057 1.976 2.192V16.5A2.25 2.25 0 0 1 18 18.75h-2.25m-7.5-10.5H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V18.75m-7.5-10.5h6.375c.621 0 1.125.504 1.125 1.125v9.375m-8.25-3 1.5 1.5 3-3.75",
  },
  {
    href: "/bad-habits",
    label: "العادات السيئة",
    icon: "M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L3 3",
  },
  {
    href: "/leaderboard",
    label: "الترتيب",
    icon: "M16.5 18.75h-9m9 0a3 3 0 013 3h-15a3 3 0 013-3m9 0v-3.375c0-.621-.503-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.007 0H9.497m5.007 0a7.454 7.454 0 01-.982-3.172M9.497 14.25a7.454 7.454 0 00.981-3.172M5.25 4.236c-.982.143-1.954.317-2.916.52A6.003 6.003 0 007.73 9.728M5.25 4.236V4.5c0 2.108.966 3.99 2.48 5.228M5.25 4.236V2.721C7.456 2.41 9.71 2.25 12 2.25c2.291 0 4.545.16 6.75.47v1.516M7.73 9.728a6.003 6.003 0 002.748 1.35m8.272-6.842V4.5c0 2.108-.966 3.99-2.48 5.228m2.48-5.228a48.32 48.32 0 01-3.478 1.192m8.272-6.842V2.721c-2.205-.31-4.459-.47-6.75-.47-2.29 0-4.545.16-6.75.47",
  },
  {
    href: "/settings",
    label: "الإعدادات",
    icon: "M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.28Z M15 12a3 3 0 11-6 0 3 3 0 016 0Z",
  },
];

import { isLeaderboardHidden } from "@/lib/settings";

// Central protection for the whole authenticated area: no session → login.
// /admin and /help stay reachable (via settings) but off the nav; the
// /admin page itself re-checks the admin role server-side.
export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const participant = await getCurrentParticipant();
  if (!participant) {
    redirect("/login");
  }
  // Bell badge count. Zero on any failure (e.g. migrations not pushed yet) —
  // the inbox page itself reports load errors.
  let unread = 0;
  let hidden = false;
  try {
    const supabase = await createClient();
    const [{ count }, isHidden] = await Promise.all([
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("participant_id", participant.id)
        .is("read_at", null),
      isLeaderboardHidden(),
    ]);
    unread = count ?? 0;
    hidden = isHidden;
  } catch {
    unread = 0;
  }

  const navItems = hidden
    ? BASE_ITEMS.filter((item) => item.href !== "/leaderboard")
    : BASE_ITEMS;

  return (
    <NavVisibilityProvider>
      {children}
      <PushInit />
      <BottomNav items={navItems} bell={{ href: "/notifications", unread }} />
    </NavVisibilityProvider>
  );
}
