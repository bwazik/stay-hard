"use client";

// Admin bad-habit catalog manager — manage-barbers pattern: header row with
// a circular add button, dense liquid-glass rows with an icon action cluster
// (edit pencil + deactivate/activate), and ONE bottom sheet for both create
// and edit. Deactivations still confirm via ios-alert. Catalog rows only —
// participant selections and ledger rows are never read here.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { AdminHabitRow } from "@/lib/admin";
import { Badge } from "@/components/ui/badge";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { CircleAddButton } from "@/components/ui/circle-add-button";
import { IosButton } from "@/components/ui/ios-button";
import { IosInput } from "@/components/ui/ios-input";
import { IosTextarea } from "@/components/ui/ios-textarea";
import { useIosAlert } from "@/components/ui/ios-alert";
import { useToast } from "@/components/ui/toast";
import { createHabit, updateHabit } from "./habit-actions";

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
      toast({ type: "error", message: "النقاط يجب أن تكون رقماً صحيحاً موجباً." });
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
        label="اسم العادة (داخلي، بالإنجليزية)"
        id="new-habit-name"
        type="text"
        dir="ltr"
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
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(habit.name);
  const [points, setPoints] = useState(String(habit.points_per_day));
  const [description, setDescription] = useState(habit.description ?? "");

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = Number(points);
    if (name.trim().length === 0) {
      toast({ type: "error", message: "اسم العادة مطلوب." });
      return;
    }
    if (!Number.isInteger(parsed) || parsed < 1) {
      toast({ type: "error", message: "النقاط يجب أن تكون رقماً صحيحاً موجباً." });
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
        label="الاسم"
        id={`habit-name-${habit.id}`}
        type="text"
        dir="ltr"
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
      <IosButton loading={isPending}>حفظ</IosButton>
    </form>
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

  async function handleToggleActive() {
    if (!habit.active) {
      setActive(true);
      return;
    }
    const ok = await confirm({
      title: "تأكيد التعطيل؟",
      message: habit.name,
      confirmText: "تعطيل",
      cancelText: "إلغاء",
    });
    if (ok) setActive(false);
  }

  return (
    <div
      className={`liquid-glass rounded-[1.5rem] p-4 border border-white/20 shadow-sm flex items-center gap-3 ${
        !habit.active ? "opacity-60 grayscale" : ""
      }`}
    >
      <div className="flex-1 min-w-0">
        <p
          dir="ltr"
          className="truncate text-left text-sm font-black text-gray-900 dark:text-white"
        >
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
      <div className="shrink-0 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onEdit(habit)}
          aria-label={`تعديل ${habit.name}`}
          className="p-2 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 active:scale-95 transition-transform cursor-pointer"
        >
          {pencilIcon}
        </button>
        <button
          type="button"
          onClick={handleToggleActive}
          disabled={isPending}
          aria-label={habit.active ? `تعطيل ${habit.name}` : `تفعيل ${habit.name}`}
          className={`p-2 rounded-full active:scale-95 transition-transform cursor-pointer disabled:opacity-50 ${
            habit.active
              ? "bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400"
              : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300"
          }`}
        >
          {habit.active ? trashIcon : restoreIcon}
        </button>
      </div>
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
