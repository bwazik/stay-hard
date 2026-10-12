import { getCurrentParticipant } from "@/lib/auth/actions";
import { avatarPublicUrl } from "@/lib/avatars";
import {
  getHomeDashboard,
  getLeaderboard,
  type HomeDashboard,
} from "@/lib/dashboard";
import { AccentPicker } from "@/components/ui/accent-picker";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { GroupRow } from "@/components/ui/group-row";
import { IosInputGroup } from "@/components/ui/ios-input-group";
import { SectionHeader } from "@/components/ui/section-header";
import { ScoringGuide, UsageGuide } from "../help/content";
import { DarkModeToggle } from "./appearance";
import { LogoutButton } from "./logout-button";
import { SheetRow } from "./sheets";
import { PushToggle } from "@/components/push";

const helpIcon = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth="1.5"
    stroke="currentColor"
    className="w-8 h-8"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 5.25h.008v.008H12v-.008Z"
    />
  </svg>
);

const scoringIcon = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth="1.5"
    stroke="currentColor"
    className="w-8 h-8"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 0 0 2.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 0 0-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25ZM6.75 12h.008v.008H6.75V12Zm0 3h.008v.008H6.75V15Zm0 3h.008v.008H6.75V18Z"
    />
  </svg>
);

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="bg-black/5 dark:bg-white/5 rounded-3xl p-4 text-center group border border-transparent">
      <p
        dir="ltr"
        className="text-xl font-black text-gray-900 dark:text-white group-hover:scale-110 transition-transform"
      >
        {value}
      </p>
      <span className="text-[8px] font-black text-gray-400 uppercase tracking-widest mt-1 block">
        {label}
      </span>
    </div>
  );
}

import { isLeaderboardHidden } from "@/lib/settings";

// Settings (profile pattern): identity card + account + appearance +
// policy-style help sheets + logout. Guard lives in the (app) layout.
export default async function SettingsPage() {
  const participant = await getCurrentParticipant();
  if (!participant) return null;

  let dash: HomeDashboard | null = null;
  let rank: { rank: number; participants: number } | null = null;
  try {
    const [d, hidden] = await Promise.all([
      getHomeDashboard(participant.id),
      isLeaderboardHidden(),
    ]);
    dash = d;
    if (!hidden && dash.round && dash.roundStarted) {
      const board = await getLeaderboard(dash.round.id);
      const me = board.find((e) => e.participantId === participant.id);
      if (me) rank = { rank: me.rank, participants: board.length };
    }
  } catch {
    dash = null;
  }

  const isAdmin =
    participant.role === "admin" && participant.status === "active";

  return (
    <div className="w-full">
      <div className="mb-6 mt-4">
        <h1 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-tighter">
          الإعدادات
        </h1>
      </div>

      <div className="pb-8 px-2 w-full space-y-10">
        {/* Identity card */}
        <section>
          <div className="liquid-glass rounded-[2.5rem] p-7 border border-white/40 dark:border-white/5 shadow-2xl relative overflow-hidden">
            <div className="absolute -top-10 -right-10 w-32 h-32 bg-banhafade-accent/10 rounded-full blur-2xl" />
            <div className="flex items-center gap-5 mb-6 relative z-10">
              <Avatar
                name={participant.name}
                size="xl"
                src={avatarPublicUrl(participant.avatar_path)}
              />
              <div className="min-w-0">
                <h3 className="text-xl font-black text-gray-900 dark:text-white tracking-tight truncate">
                  {participant.name}
                </h3>
                <p
                  dir="ltr"
                  className="text-left text-[11px] text-gray-500 font-bold uppercase tracking-wider truncate mt-0.5"
                >
                  {participant.username}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 mb-8 relative z-10">
              <Badge color={isAdmin ? "accent" : "gray"}>
                {isAdmin ? "مشرف" : "مشارك"}
              </Badge>
              {dash && dash.challengeDay !== null ? (
                <Badge color="info">اليوم {dash.challengeDay} من التحدي</Badge>
              ) : null}
            </div>
            <div className="grid grid-cols-3 gap-3 relative z-10">
              <Stat value={dash ? String(dash.total) : "—"} label="مجموع النقاط" />
              <Stat
                value={rank ? `${rank.rank}/${rank.participants}` : "—"}
                label="الترتيب"
              />
              <Stat
                value={dash ? String(dash.daysSubmitted) : "—"}
                label="أيام مسجلة"
              />
            </div>
          </div>
        </section>

        {/* Account */}
        {isAdmin ? (
          <section className="px-1">
            <SectionHeader title="الحساب" />
            <IosInputGroup className="mt-4">
              <GroupRow label="الإدارة" href="/admin" />
            </IosInputGroup>
          </section>
        ) : null}

        {/* Notifications */}
        <section className="px-1">
          <SectionHeader title="الإشعارات" />
          <div className="mt-4">
            <PushToggle />
          </div>
        </section>

        {/* Appearance */}
        <section className="px-1">
          <SectionHeader title="المظهر" />
          <div className="mt-4 space-y-6 px-2">
            <div className="px-0">
              <DarkModeToggle />
            </div>
            <div className="space-y-4 pt-2 px-2">
              <div className="space-y-1">
                <span className="text-base font-black text-gray-900 dark:text-white tracking-tight">
                  لون التمييز
                </span>
                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                  ينعكس على الأزرار والأرقام فوراً
                </p>
              </div>
              <AccentPicker />
            </div>
          </div>
        </section>

        {/* Help */}
        <section className="px-1">
          <SectionHeader title="المساعدة" />
          <IosInputGroup className="mt-4">
            <SheetRow label="مساعدة" sheetTitle="مساعدة" icon={helpIcon}>
              <UsageGuide />
            </SheetRow>
            <SheetRow
              label="كيف تُحسب النقاط؟"
              sheetTitle="كيف تُحسب النقاط؟"
              icon={scoringIcon}
            >
              <ScoringGuide />
            </SheetRow>
          </IosInputGroup>
        </section>

        {/* Logout */}
        <div className="mt-12 px-1">
          <LogoutButton />
        </div>

        <div className="text-center py-6">
          <span className="text-[10px] font-black text-gray-300 dark:text-gray-700 uppercase tracking-[0.5em]">
            STAY HARD v0.2.0
          </span>
        </div>
      </div>
    </div>
  );
}
