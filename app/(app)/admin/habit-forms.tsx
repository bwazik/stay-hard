"use client";

// Admin bad-habit catalog manager — manage-barbers pattern: header row with
// a circular add button, dense liquid-glass rows with an icon action cluster
// (edit pencil + deactivate/activate), and ONE bottom sheet for both create
// and edit. Deactivations still confirm via ios-alert. Catalog rows only —
// participant selections and ledger rows are never read here.

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import type { AdminHabitRow } from "@/lib/admin";
import { Badge } from "@/components/ui/badge";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { CircleAddButton } from "@/components/ui/circle-add-button";
import { IosButton } from "@/components/ui/ios-button";
import { IosInput } from "@/components/ui/ios-input";
import { IosTextarea } from "@/components/ui/ios-textarea";
import { useIosAlert } from "@/components/ui/ios-alert";
import { useToast } from "@/components/ui/toast";
import {
  createHabit,
  updateHabit,
  deleteHabit,
  createViolation,
  updateViolation,
  getHabitViolations,
  type ViolationRow,
} from "./habit-actions";

const pencilIcon = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth="2"
    stroke="currentColor"
    className="w-4 h-4"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125"
    />
  </svg>
);

const trashIcon = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth="2"
    stroke="currentColor"
    className="w-4 h-4"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0"
    />
  </svg>
);

const restoreIcon = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth="2"
    stroke="currentColor"
    className="w-4 h-4"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3"
    />
  </svg>
);

const pauseIcon = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth="2"
    stroke="currentColor"
    className="w-4 h-4"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M15.75 5.25v13.5m-7.5-13.5v13.5"
    />
  </svg>
);

export function CreateHabitForm({ onDone }: { onDone?: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [points, setPoints] = useState("");
  const [description, setDescription] = useState("");

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = Number(points);
    if (!Number.isInteger(parsed) || parsed < 1) {
      toast({
        type: "error",
        message: "النقاط يجب أن تكون رقماً صحيحاً موجباً.",
      });
      return;
    }
    startTransition(async () => {
      const result = await createHabit({ name, points: parsed, description });
      if (result.ok) {
        setName("");
        setPoints("");
        setDescription("");
        toast({ type: "success", message: "تمت إضافة العادة بنجاح" });
        router.refresh();
        onDone?.();
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <IosInput
        label="اسم العادة"
        id="new-habit-name"
        type="text"
        placeholder="مثال: ضرب العشرة"
        value={name}
        onChange={setName}
        autoComplete="off"
        disabled={isPending}
        required
      />
      <IosInput
        label="النقاط / يوم"
        id="new-habit-points"
        type="tel"
        dir="ltr"
        inputMode="numeric"
        placeholder="مثال: 5"
        value={points}
        onChange={setPoints}
        autoComplete="off"
        disabled={isPending}
        required
      />
      <IosTextarea
        label="الوصف (اختياري — يظهر للمشاركين)"
        id="new-habit-description"
        rows={3}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        disabled={isPending}
      />
      <IosButton loading={isPending}>إضافة</IosButton>
    </form>
  );
}

function EditHabitForm({
  habit,
  onDone,
}: {
  habit: AdminHabitRow;
  onDone: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const confirm = useIosAlert();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(habit.name);
  const [points, setPoints] = useState(String(habit.points_per_day));
  const [description, setDescription] = useState(habit.description ?? "");

  async function handleDelete() {
    const ok = await confirm({
      title: "حذف العادة نهائياً؟",
      message: `هل أنت متأكد من حذف «${habit.name}» نهائياً؟ سيتم مسح العادة وجميع كلماتها وسجلاتها للمشاركين تماماً وإعادة احتساب النقاط.`,
      confirmText: "حذف نهائياً",
      cancelText: "إلغاء",
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await deleteHabit(habit.id);
      if (result.ok) {
        toast({ type: "success", message: "تم حذف العادة نهائياً" });
        router.refresh();
        onDone();
      } else {
        toast({ type: "error", message: result.error ?? "تعذر حذف العادة" });
      }
    });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = Number(points);
    if (name.trim().length === 0) {
      toast({ type: "error", message: "اسم العادة مطلوب." });
      return;
    }
    if (!Number.isInteger(parsed) || parsed < 1) {
      toast({
        type: "error",
        message: "النقاط يجب أن تكون رقماً صحيحاً موجباً.",
      });
      return;
    }
    startTransition(async () => {
      const result = await updateHabit({
        id: habit.id,
        name: name.trim(),
        points: parsed,
        active: habit.active,
        description,
      });
      if (result.ok) {
        toast({ type: "success", message: "تم الحفظ بنجاح" });
        router.refresh();
        onDone();
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <IosInput
        label="اسم العادة"
        id={`habit-name-${habit.id}`}
        type="text"
        value={name}
        onChange={setName}
        disabled={isPending}
        required
      />
      <IosInput
        label="النقاط / يوم"
        id={`habit-points-${habit.id}`}
        type="tel"
        dir="ltr"
        inputMode="numeric"
        value={points}
        onChange={setPoints}
        disabled={isPending}
        required
      />
      <IosTextarea
        label="الوصف (اختياري — يظهر للمشاركين)"
        id={`habit-description-${habit.id}`}
        rows={3}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        disabled={isPending}
      />
      <div className="pt-2 space-y-2">
        <IosButton loading={isPending}>حفظ التعديلات</IosButton>
        <IosButton
          type="button"
          variant="danger"
          size="md"
          disabled={isPending}
          onClick={handleDelete}
        >
          حذف العادة نهائياً
        </IosButton>
      </div>
    </form>
  );
}

function ViolationsEditor({ habitId }: { habitId: string }) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [items, setItems] = useState<ViolationRow[] | null>(null);
  const [phrase, setPhrase] = useState("");
  const [breaks, setBreaks] = useState(true);

  function load() {
    startTransition(async () => {
      const result = await getHabitViolations(habitId);
      if (result.ok) {
        setItems(result.violations ?? []);
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  // Lazy load on mount (editor mounts only when expanded).
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phrase.trim().length === 0) {
      toast({ type: "error", message: "نص المخالفة مطلوب." });
      return;
    }
    startTransition(async () => {
      const result = await createViolation({
        habitId,
        phrase: phrase.trim(),
        breaksStreak: breaks,
      });
      if (result.ok) {
        setPhrase("");
        toast({ type: "success", message: "تمت الإضافة" });
        load();
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  function toggleActive(v: ViolationRow) {
    startTransition(async () => {
      const result = await updateViolation({
        id: v.id,
        phrase: v.phrase,
        breaksStreak: v.breaks_streak,
        active: !v.active,
      });
      if (result.ok) {
        toast({ type: "success", message: "تم الحفظ بنجاح" });
        load();
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  function toggleBreaks(v: ViolationRow) {
    startTransition(async () => {
      const result = await updateViolation({
        id: v.id,
        phrase: v.phrase,
        breaksStreak: !v.breaks_streak,
        active: v.active,
      });
      if (result.ok) {
        toast({ type: "success", message: "تم الحفظ بنجاح" });
        load();
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  return (
    <div className="mt-3 border-t border-black/5 dark:border-white/10 pt-3 space-y-2">
      <p className="text-[11px] font-black text-gray-500 dark:text-gray-400">
        كلمات التعثر (يختار منها المشارك عند «كسكست»)
      </p>
      {items === null ? (
        <p className="text-[11px] text-gray-400">جارٍ التحميل…</p>
      ) : items.length === 0 ? (
        <p className="text-[11px] text-gray-400">
          لا توجد كلمات بعد — التعثر يُسجَّل بدون تفاصيل.
        </p>
      ) : (
        items.map((v) => (
          <div
            key={v.id}
            className={`flex items-center gap-2 py-1.5 px-2.5 rounded-xl bg-black/5 dark:bg-white/5 ${!v.active ? "opacity-50" : ""}`}
          >
            <span className="flex-1 min-w-0 truncate text-xs font-bold text-gray-900 dark:text-white">
              {v.phrase}
            </span>
            <button
              type="button"
              onClick={() => toggleBreaks(v)}
              disabled={isPending}
              title={
                v.breaks_streak
                  ? "تكسكسة السلسلة — اضغط للتخفيف"
                  : "خفيفة — اضغط للتشديد"
              }
              className="cursor-pointer disabled:opacity-50"
            >
              <Badge color={v.breaks_streak ? "danger" : "gray"}>
                {v.breaks_streak ? "تكسكس" : "خفيفة"}
              </Badge>
            </button>
            <button
              type="button"
              onClick={() => toggleActive(v)}
              disabled={isPending}
              className="cursor-pointer disabled:opacity-50"
            >
              <Badge color={v.active ? "success" : "gray"}>
                {v.active ? "مفعّلة" : "موقوفة"}
              </Badge>
            </button>
          </div>
        ))
      )}
      <form onSubmit={handleAdd} className="flex items-center gap-2 pt-2">
        <input
          type="text"
          value={phrase}
          onChange={(e) => setPhrase(e.target.value)}
          placeholder="كلمة أو وصف جديد..."
          disabled={isPending}
          className="flex-1 min-w-0 rounded-2xl bg-black/5 dark:bg-white/10 border-0 text-xs px-3.5 py-2.5 focus:bg-white dark:focus:bg-black focus:ring-2 focus:ring-banhafade-accent/50 outline-none"
        />
        <button
          type="button"
          onClick={() => setBreaks(!breaks)}
          disabled={isPending}
          title="هل تكسكس السلسلة؟"
          className="cursor-pointer disabled:opacity-50"
        >
          <Badge color={breaks ? "danger" : "gray"}>
            {breaks ? "تكسكس" : "خفيفة"}
          </Badge>
        </button>
        <div className="shrink-0">
          <IosButton
            type="submit"
            size="sm"
            className="w-auto px-4"
            loading={isPending}
          >
            إضافة
          </IosButton>
        </div>
      </form>
    </div>
  );
}

function HabitRow({
  habit,
  onEdit,
}: {
  habit: AdminHabitRow;
  onEdit: (h: AdminHabitRow) => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const confirm = useIosAlert();
  const [isPending, startTransition] = useTransition();
  const [expanded, setExpanded] = useState(false);

  function setActive(nextActive: boolean) {
    startTransition(async () => {
      const result = await updateHabit({
        id: habit.id,
        name: habit.name,
        points: habit.points_per_day,
        active: nextActive,
      });
      if (result.ok) {
        toast({ type: "success", message: "تم الحفظ بنجاح" });
        router.refresh();
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  async function handleDelete() {
    const ok = await confirm({
      title: "حذف العادة نهائياً؟",
      message: `هل أنت متأكد من حذف «${habit.name}» نهائياً؟ سيتم مسح العادة وجميع كلماتها وسجلاتها للمشاركين تماماً وإعادة احتساب النقاط.`,
      confirmText: "حذف نهائياً",
      cancelText: "إلغاء",
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await deleteHabit(habit.id);
      if (result.ok) {
        toast({ type: "success", message: "تم حذف العادة نهائياً" });
        router.refresh();
      } else {
        toast({ type: "error", message: result.error ?? "تعذر حذف العادة" });
      }
    });
  }

  async function handleToggleActive() {
    if (!habit.active) {
      setActive(true);
      return;
    }
    const ok = await confirm({
      title: "إيقاف مؤقت للعادة؟",
      message: `إيقاف «${habit.name}» سيخفيها من لوحة تسجيل المشتركين الجدد دون حذف بياناتها المسجلة سابقاً.`,
      confirmText: "إيقاف مؤقت",
      cancelText: "إلغاء",
    });
    if (ok) setActive(false);
  }

  return (
    <div
      className={`liquid-glass rounded-[1.5rem] p-4 border border-white/20 shadow-sm ${
        !habit.active ? "opacity-60 grayscale" : ""
      }`}
    >
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="truncate text-sm font-black text-gray-900 dark:text-white">
            {habit.name}
          </p>
          <p className="truncate text-[10px] text-gray-500 dark:text-gray-400 font-bold mt-0.5">
            <span dir="ltr">+{habit.points_per_day}</span> / يوم
            {habit.description ? ` · ${habit.description}` : ""}
          </p>
        </div>
        <div className="shrink-0 hidden min-[380px]:block">
          <Badge color={habit.active ? "success" : "gray"}>
            {habit.active ? "مفعّلة" : "موقوفة"}
          </Badge>
        </div>
        <div className="shrink-0 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onEdit(habit)}
            aria-label={`تعديل ${habit.name}`}
            title="تعديل"
            className="p-2 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 active:scale-95 transition-transform cursor-pointer"
          >
            {pencilIcon}
          </button>
          <button
            type="button"
            onClick={handleToggleActive}
            disabled={isPending}
            aria-label={
              habit.active ? `إيقاف مؤقت ${habit.name}` : `تفعيل ${habit.name}`
            }
            title={habit.active ? "إيقاف مؤقت (تعطيل)" : "إعادة تفعيل"}
            className={`p-2 rounded-full active:scale-95 transition-transform cursor-pointer disabled:opacity-50 ${
              habit.active
                ? "bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400"
                : "bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400"
            }`}
          >
            {habit.active ? pauseIcon : restoreIcon}
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isPending}
            aria-label={`حذف ${habit.name} نهائياً`}
            title="حذف نهائياً"
            className="p-2 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 active:scale-95 transition-transform cursor-pointer disabled:opacity-50"
          >
            {trashIcon}
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label="كلمات التعثر"
            title="كلمات التعثر"
            className="p-2 rounded-full bg-black/5 dark:bg-white/10 text-gray-600 dark:text-gray-300 active:scale-95 transition-transform cursor-pointer text-[10px] font-black"
          >
            كلمات
          </button>
        </div>
      </div>
      {expanded ? <ViolationsEditor habitId={habit.id} /> : null}
    </div>
  );
}

type SheetState =
  | { mode: "create" }
  | { mode: "edit"; habit: AdminHabitRow }
  | null;

export function HabitsManager({ initial }: { initial: AdminHabitRow[] }) {
  const [sheet, setSheet] = useState<SheetState>(null);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1 mb-4">
        <h3 className="text-sm font-black text-gray-900 dark:text-white">
          العادات <span dir="ltr">({initial.length})</span>
        </h3>
        <CircleAddButton
          onAdd={() => setSheet({ mode: "create" })}
          label="إضافة عادة جديدة"
        />
      </div>
      {initial.map((h) => (
        <HabitRow
          key={h.id}
          habit={h}
          onEdit={(row) => setSheet({ mode: "edit", habit: row })}
        />
      ))}
      <BottomSheet
        open={sheet !== null}
        onClose={() => setSheet(null)}
        title={sheet?.mode === "edit" ? "تعديل عادة" : "إضافة عادة جديدة"}
      >
        {sheet?.mode === "edit" ? (
          <EditHabitForm
            key={sheet.habit.id}
            habit={sheet.habit}
            onDone={() => setSheet(null)}
          />
        ) : (
          <CreateHabitForm onDone={() => setSheet(null)} />
        )}
      </BottomSheet>
    </div>
  );
}
