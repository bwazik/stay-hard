import { getCurrentParticipant } from "@/lib/auth/actions";
import { getNotifications } from "@/lib/notifications";
import { formatCairoRelative } from "@/lib/dates";
import { IosInputGroup } from "@/components/ui/ios-input-group";
import {
  markAllNotificationsRead,
  openNotification,
} from "./actions";

// Heroicons outline paths per notification type (Fadebook data['icon']
// equivalent — one tile icon per row, accent when unread, gray when read).
const BELL_ICON =
  "M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0";
const CLOCK_ICON =
  "M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z";
const FIRE_ICON =
  "M12.963 2.286a.75.75 0 0 0-1.071-.136 9.742 9.742 0 0 0-3.539 6.177A7.547 7.547 0 0 1 6.648 6.61a.75.75 0 0 0-1.152-.082A9 9 0 1 0 15.68 4.534a7.46 7.46 0 0 1-2.717-2.248zM15.75 14.25a3.75 3.75 0 1 1-7.313-1.172c.628.465 1.35.81 2.133 1a5.99 5.99 0 0 1 1.925-3.545 3.75 3.75 0 0 1 3.255 3.717z";
const TROPHY_ICON =
  "M16.5 18.75h-9m9 0a3 3 0 0 1 3 3h-15a3 3 0 0 1 3-3m9 0v-3.375c0-.621-.503-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.007 0H9.497m5.007 0a7.454 7.454 0 0 1-.982-3.172M9.497 14.25a7.454 7.454 0 0 0 .981-3.172M5.25 4.236c-.982.143-1.954.317-2.916.52A6.003 6.003 0 0 0 7.73 9.728M5.25 4.236V4.5c0 2.108.966 3.99 2.48 5.228M5.25 4.236V2.721C7.456 2.41 9.71 2.25 12 2.25c2.291 0 4.545.16 6.75.47v1.516M7.73 9.728a6.003 6.003 0 0 0 2.748 1.35m8.272-6.842V4.5c0 2.108-.966 3.99-2.48 5.228m2.48-5.228a48.32 48.32 0 0 1-3.478 1.192m8.272-6.842V2.721c-2.205-.31-4.459-.47-6.75-.47-2.29 0-4.545.16-6.75.47";
const SHIELD_ICON =
  "M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z";

const TYPE_ICONS: Record<string, string> = {
  reminder: CLOCK_ICON,
  streak: FIRE_ICON,
  leaderboard: TROPHY_ICON,
  admin: SHIELD_ICON,
  general: BELL_ICON,
  test: BELL_ICON,
};

// Form actions must return void — this wrapper drops the result object.
async function markAll() {
  "use server";
  await markAllNotificationsRead();
}

// Notifications inbox — React port of Fadebook
// resources/views/livewire/notifications.blade.php (see Section 1 index).
// Kept: hero header + قراءة الكل pill, ios-input-group feed, icon tile
// (accent unread / gray read), title/body/relative-time stack, unread dot,
// chevron, custom circular empty state, نهاية القائمة end marker.
// Dropped: infinite scroll (50-row cap instead — group scale never needs
// paging), per-row icon_bg override (icon is derived from type).
export default async function NotificationsPage() {
  const participant = await getCurrentParticipant();
  if (!participant) return null;

  let items: Awaited<ReturnType<typeof getNotifications>> | null = null;
  try {
    items = await getNotifications(participant.id);
  } catch {
    items = null;
  }

  const unread = (items ?? []).filter((n) => n.read_at === null).length;

  return (
    <div className="w-full">
      {/* 1. Header */}
      <div className="flex items-center justify-between mb-6 mt-4">
        <h1 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-tighter">
          الإشعارات
        </h1>
        {unread > 0 ? (
          <form action={markAll}>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-banhafade-accent/10 border border-banhafade-accent/20 text-banhafade-accent text-xs font-bold active:scale-95 transition-all liquid-button"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="2.5"
                stroke="currentColor"
                className="size-3.5"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m4.5 12.75 6 6 9-13.5"
                />
              </svg>
              <span>قراءة الكل</span>
            </button>
          </form>
        ) : null}
      </div>

      {/* 2. Feed */}
      <IosInputGroup className="mt-4">
        {items === null ? (
          <div className="p-12 text-center">
            <p className="text-sm font-black text-gray-900 dark:text-white">
              تعذر تحميل الإشعارات
            </p>
            <p className="text-[11px] font-bold text-gray-400 mt-2">
              حاول مرة أخرى لاحقاً
            </p>
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-20 h-20 bg-gray-50 dark:bg-white/5 rounded-full flex items-center justify-center mx-auto mb-4 border border-black/5 dark:border-white/10">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="1.5"
                stroke="currentColor"
                className="w-8 h-8 opacity-40"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d={BELL_ICON}
                />
              </svg>
            </div>
            <h3 className="text-sm font-black text-gray-900 dark:text-white uppercase tracking-tighter">
              لا يوجد إشعارات
            </h3>
            <p className="text-[11px] font-bold text-gray-400 mt-2">
              سوف تظهر هنا التذكيرات وأخبار الترتيب ورسائل المشرف.
            </p>
          </div>
        ) : (
          items.map((n) => {
            const isUnread = n.read_at === null;
            return (
              <form
                key={n.id}
                action={openNotification.bind(null, n.id, n.action_url)}
                className="border-b border-black/5 dark:border-white/10 last:border-0"
              >
                <button
                  type="submit"
                  className={`flex gap-4 p-4 transition-colors cursor-pointer w-full liquid-button ${
                    isUnread
                      ? "bg-banhafade-accent/[0.03] dark:bg-banhafade-accent/[0.05]"
                      : "hover:bg-black/5 dark:hover:bg-white/5"
                  }`}
                >
                  {/* Icon tile */}
                  <span className="relative shrink-0 pt-0.5">
                    <span
                      className={`w-10 h-10 rounded-xl flex items-center justify-center relative z-10 ${
                        isUnread
                          ? "bg-banhafade-accent text-white shadow-sm"
                          : "bg-gray-100 dark:bg-white/5 text-gray-400"
                      }`}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth="1.5"
                        stroke="currentColor"
                        className="size-5"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d={TYPE_ICONS[n.type] ?? BELL_ICON}
                        />
                      </svg>
                    </span>
                  </span>

                  {/* Text content */}
                  <span className="flex-1 min-w-0 pt-0.5">
                    <span className="flex justify-between items-start gap-2">
                      <span
                        className={`text-sm leading-tight transition-colors ${
                          isUnread
                            ? "font-black text-gray-900 dark:text-white"
                            : "font-bold text-gray-500 dark:text-gray-400"
                        }`}
                      >
                        {n.title}
                      </span>
                      {isUnread ? (
                        <span className="flex h-2 w-2 rounded-full bg-banhafade-accent mt-1.5 shrink-0" />
                      ) : null}
                    </span>
                    {n.body ? (
                      <span
                        className={`block text-xs mt-1.5 line-clamp-2 leading-relaxed tracking-tight ${
                          isUnread
                            ? "font-bold text-gray-700 dark:text-gray-300"
                            : "font-medium text-gray-400 dark:text-gray-500"
                        }`}
                      >
                        {n.body}
                      </span>
                    ) : null}
                    <span className="block mt-2.5">
                      <time className="text-[9px] text-gray-400 dark:text-gray-500 font-black uppercase tracking-widest">
                        {formatCairoRelative(n.created_at)}
                      </time>
                    </span>
                  </span>

                  {/* Arrow */}
                  <span className="flex items-center">
                    <svg
                      className="w-3.5 h-3.5 text-gray-300 dark:text-gray-600 rtl:rotate-180 transition-transform"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="3"
                        d="M15 19l-7-7 7-7"
                      />
                    </svg>
                  </span>
                </button>
              </form>
            );
          })
        )}
      </IosInputGroup>

      {/* 3. End of list */}
      {(items ?? []).length > 0 ? (
        <div className="mt-6 px-4">
          <div className="flex justify-center py-8">
            <div className="flex flex-col items-center gap-2">
              <div className="h-px w-8 bg-gray-200 dark:bg-gray-800" />
              <p className="text-[9px] text-gray-400 font-black uppercase tracking-[0.2em]">
                نهاية القائمة
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
