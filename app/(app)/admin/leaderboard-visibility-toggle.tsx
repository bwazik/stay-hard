"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { GlassCard } from "@/components/ui/glass-card";
import { IosToggle } from "@/components/ui/ios-toggle";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { toggleLeaderboardVisibility } from "./settings-actions";

export function LeaderboardVisibilityToggle({
  initialHidden,
}: {
  initialHidden: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [hidden, setHidden] = useState(initialHidden);
  const [isPending, startTransition] = useTransition();

  async function handleToggle(nextChecked: boolean) {
    const prev = hidden;
    setHidden(nextChecked);

    startTransition(async () => {
      const result = await toggleLeaderboardVisibility(nextChecked);
      if (!result.ok) {
        setHidden(prev);
        toast({
          type: "error",
          message: result.error ?? "تعذر تغيير حالة الرؤية",
        });
      } else {
        toast({
          type: "success",
          message: nextChecked
            ? "تم إخفاء الترتيب والإحصائيات عن الجميع"
            : "تم إظهار الترتيب والإحصائيات للجميع",
        });
        router.refresh();
      }
    });
  }

  return (
    <GlassCard className="p-4 space-y-3">
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-banhafade-accent/10 flex items-center justify-center shrink-0 text-banhafade-accent">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="1.8"
              stroke="currentColor"
              className="w-4 h-4"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M16.5 18.75h-9m9 0a3 3 0 013 3h-15a3 3 0 013-3m9 0v-3.375c0-.621-.503-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.007 0H9.497m5.007 0a7.454 7.454 0 01-.982-3.172M9.497 14.25a7.454 7.454 0 00.981-3.172M5.25 4.236c-.982.143-1.954.317-2.916.52A6.003 6.003 0 007.73 9.728M5.25 4.236V4.5c0 2.108.966 3.99 2.48 5.228M5.25 4.236V2.721C7.456 2.41 9.71 2.25 12 2.25c2.291 0 4.545.16 6.75.47v1.516M7.73 9.728a6.003 6.003 0 002.748 1.35m8.272-6.842V4.5c0 2.108-.966 3.99-2.48 5.228m2.48-5.228a48.32 48.32 0 01-3.478 1.192m8.272-6.842V2.721c-2.205-.31-4.459-.47-6.75-.47-2.29 0-4.545.16-6.75.47"
              />
            </svg>
          </div>
          <div>
            <h2 className="text-sm font-black text-gray-900 dark:text-white">
              رؤية الترتيب والإحصائيات
            </h2>
            <p className="text-[11px] text-gray-400 font-bold">
              التحكم في إتاحة الترتيب للمشاركين
            </p>
          </div>
        </div>
        <Badge color={hidden ? "accent" : "success"}>
          {hidden ? "مخفي عن الجميع" : "ظاهر للجميع"}
        </Badge>
      </div>

      <div className="pt-2 border-t border-black/5 dark:border-white/5">
        <IosToggle
          checked={hidden}
          onChange={handleToggle}
          disabled={isPending}
          label="إخفاء الترتيب والإحصائيات"
          description="حجب صفحتي الترتيب والإحصائيات عن جميع المستخدمين والمشرفين"
        />
      </div>

      {hidden ? (
        <div className="p-2.5 rounded-xl bg-banhafade-accent/10 border border-banhafade-accent/20 text-banhafade-accent text-[11px] font-bold">
          ⚠️ الترتيب والإحصائيات محجوبان حالياً عن كافة المشاركين بما فيهم المشرف.
        </div>
      ) : null}
    </GlassCard>
  );
}
