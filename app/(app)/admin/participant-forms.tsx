"use client";

// Admin participant manager — manage-barbers pattern: header row with a
// circular add button, dense liquid-glass rows with an icon action cluster
// (edit pencil + disable/enable), and ONE bottom sheet for both create and
// edit. Disables still confirm via ios-alert. Thin shells over
// createParticipant / resetParticipantPin / updateParticipant — the PIN
// itself is never displayed, only reset to a new value.

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { createParticipant, resetParticipantPin } from "@/lib/auth/actions";
import type { AdminParticipantRow } from "@/lib/admin";
import {
  AVATAR_ACCEPTED_TYPES,
  AVATAR_MAX_BYTES,
  avatarPublicUrl,
  newAvatarPath,
  prepareAvatar,
} from "@/lib/avatars";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Chip } from "@/components/ui/chip";
import { CircleAddButton } from "@/components/ui/circle-add-button";
import { IosButton } from "@/components/ui/ios-button";
import { IosInput } from "@/components/ui/ios-input";
import { useIosAlert } from "@/components/ui/ios-alert";
import { useToast } from "@/components/ui/toast";
import { updateParticipant } from "./actions";

function formatDay(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("ar-EG", {
    timeZone: "Africa/Cairo",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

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

export function CreateParticipantForm({ onDone }: { onDone?: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createParticipant({
        username,
        pin,
        name,
        role: "participant",
      });
      if (result.ok) {
        setUsername("");
        setName("");
        setPin("");
        toast({ type: "success", message: "تم إنشاء الحساب بنجاح" });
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
        label="اليوزرنيم"
        id="new-username"
        type="text"
        dir="ltr"
        placeholder="ex: bazoka"
        value={username}
        onChange={setUsername}
        autoComplete="off"
        disabled={isPending}
        required
      />
      <IosInput
        label="الاسم المعروض (عربي)"
        id="new-name"
        type="text"
        placeholder="مثال: عبدالله بازوكا"
        value={name}
        onChange={setName}
        autoComplete="off"
        disabled={isPending}
        required
      />
      <IosInput
        label="الرقم السري (6 أرقام)"
        id="new-pin"
        type="password"
        dir="ltr"
        inputMode="numeric"
        placeholder="••••••"
        value={pin}
        onChange={setPin}
        autoComplete="new-password"
        disabled={isPending}
        required
      />
      <IosButton loading={isPending}>إضافة</IosButton>
    </form>
  );
}

function EditParticipantForm({
  participant,
  onDone,
}: {
  participant: AdminParticipantRow;
  onDone: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(participant.name);
  const [status, setStatus] = useState<"active" | "disabled">(
    participant.status,
  );
  const [avatarPath, setAvatarPath] = useState<string | null>(
    participant.avatar_path,
  );
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [newPin, setNewPin] = useState("");

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const profileDirty =
    name.trim() !== participant.name ||
    status !== participant.status ||
    avatarPath !== participant.avatar_path ||
    pendingFile !== null;
  const pinDirty = newPin.length > 0;
  const pinValid = !pinDirty || /^[0-9]{6}$/.test(newPin);
  const dirty = profileDirty || pinDirty;

  function handleFile(file: File | undefined) {
    if (!file) return;
    if (!AVATAR_ACCEPTED_TYPES.includes(file.type)) {
      toast({
        type: "error",
        message: "نوع الملف غير مدعوم (jpeg/png/webp فقط).",
      });
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      toast({ type: "error", message: "حجم الصورة يتجاوز 2MB." });
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    setPendingFile(file);
  }

  function handleRemovePhoto() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setPendingFile(null);
    setAvatarPath(null);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pinValid) {
      toast({ type: "error", message: "الرقم السري يجب أن يتكون من ٦ أرقام." });
      return;
    }
    startTransition(async () => {
      if (profileDirty) {
        // Deferred upload: nothing touches Storage until save, so cancelling
        // the sheet never leaves orphan files behind.
        let finalPath: string | null = avatarPath;
        let uploadedPath: string | null = null;
        if (pendingFile) {
          let blob: Blob;
          try {
            blob = await prepareAvatar(pendingFile);
          } catch {
            toast({ type: "error", message: "تعذر معالجة الصورة في المتصفح." });
            return;
          }
          const path = newAvatarPath(participant.id);
          const supabase = createBrowserClient();
          const { error: uploadError } = await supabase.storage
            .from("avatars")
            .upload(path, blob, { contentType: "image/jpeg", upsert: false });
          if (uploadError) {
            toast({ type: "error", message: "تعذر رفع الصورة. حاول مرة أخرى." });
            return;
          }
          uploadedPath = path;
          finalPath = path;
        }
        const result = await updateParticipant({
          id: participant.id,
          name: name.trim(),
          status,
          avatarPath: finalPath,
        });
        if (!result.ok) {
          if (uploadedPath) {
            const supabase = createBrowserClient();
            await supabase.storage.from("avatars").remove([uploadedPath]);
          }
          toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
          return;
        }
        // Best-effort cleanup of the replaced/removed file (orphans are
        // harmless — unguessable names, tiny size — but avoid them anyway).
        const oldPath = participant.avatar_path;
        if (oldPath && oldPath !== finalPath) {
          const supabase = createBrowserClient();
          await supabase.storage.from("avatars").remove([oldPath]);
        }
      }
      if (pinDirty) {
        const pinResult = await resetParticipantPin({
          id: participant.id,
          pin: newPin,
        });
        if (!pinResult.ok) {
          toast({ type: "error", message: pinResult.error ?? "حدث خطأ غير متوقع" });
          return;
        }
        setNewPin("");
      }
      toast({ type: "success", message: "تم الحفظ بنجاح" });
      router.refresh();
      onDone();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center gap-4">
        <Avatar
          name={name.trim() || participant.name}
          size="lg"
          src={previewUrl ?? avatarPublicUrl(avatarPath)}
        />
        <div className="flex flex-col gap-2">
          <label
            htmlFor={`avatar-${participant.id}`}
            className="liquid-button inline-flex items-center justify-center px-3.5 py-1.5 rounded-xl text-xs font-black bg-black/5 dark:bg-white/10 text-gray-700 dark:text-white/70 cursor-pointer"
          >
            اختيار صورة
          </label>
          <input
            id={`avatar-${participant.id}`}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            disabled={isPending}
            onChange={(event) => {
              handleFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          {avatarPath || previewUrl ? (
            <button
              type="button"
              disabled={isPending}
              onClick={handleRemovePhoto}
              className="text-[11px] font-bold text-red-500 disabled:opacity-50 cursor-pointer"
            >
              إزالة الصورة
            </button>
          ) : null}
        </div>
      </div>
      <IosInput
        label="الاسم المعروض"
        id={`name-${participant.id}`}
        type="text"
        value={name}
        onChange={setName}
        disabled={isPending}
        required
      />
      <div>
        <span className="block text-xs font-medium text-gray-600 dark:text-white/60 mb-1.5">
          الحالة
        </span>
        <div className="flex gap-2">
          <Chip
            active={status === "active"}
            onClick={() => setStatus("active")}
            disabled={isPending}
          >
            نشط
          </Chip>
          <Chip
            active={status === "disabled"}
            onClick={() => setStatus("disabled")}
            disabled={isPending}
          >
            موقوف
          </Chip>
        </div>
      </div>
      <div>
        <IosInput
          label="رقم سري جديد (اتركه فارغاً للإبقاء على الحالي)"
          id={`pin-${participant.id}`}
          type="password"
          dir="ltr"
          inputMode="numeric"
          placeholder="••••••"
          value={newPin}
          onChange={setNewPin}
          autoComplete="new-password"
          disabled={isPending}
        />
        {pinDirty && !pinValid ? (
          <p className="text-[11px] font-bold text-red-500 mt-1">
            الرقم السري يجب أن يتكون من ٦ أرقام.
          </p>
        ) : null}
      </div>
      <IosButton
        loading={isPending}
        disabled={!dirty || !pinValid || name.trim().length === 0}
      >
        حفظ
      </IosButton>
    </form>
  );
}

function ParticipantRow({
  participant,
  onEdit,
}: {
  participant: AdminParticipantRow;
  onEdit: (p: AdminParticipantRow) => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const confirm = useIosAlert();
  const [isPending, startTransition] = useTransition();
  const isActive = participant.status === "active";

  function setStatus(nextStatus: "active" | "disabled") {
    startTransition(async () => {
      const result = await updateParticipant({
        id: participant.id,
        name: participant.name,
        status: nextStatus,
      });
      if (result.ok) {
        toast({ type: "success", message: "تم الحفظ بنجاح" });
        router.refresh();
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  async function handleToggleStatus() {
    if (!isActive) {
      setStatus("active");
      return;
    }
    const ok = await confirm({
      title: "تأكيد التعطيل؟",
      message: participant.name,
      confirmText: "تعطيل",
      cancelText: "إلغاء",
    });
    if (ok) setStatus("disabled");
  }

  return (
    <div
      className={`liquid-glass rounded-[1.5rem] p-4 border border-white/20 shadow-sm flex items-center gap-3 ${
        !isActive ? "opacity-60 grayscale" : ""
      }`}
    >
      <Avatar
        name={participant.name}
        size="md"
        src={avatarPublicUrl(participant.avatar_path)}
      />
      <div className="flex-1 min-w-0">
        <p className="truncate text-sm font-black text-gray-900 dark:text-white">
          {participant.name}
        </p>
        <p
          dir="ltr"
          className="truncate text-left text-[10px] text-gray-500 dark:text-gray-400 font-bold mt-0.5"
        >
          {participant.username}
        </p>
        <p className="truncate text-[10px] text-gray-500 dark:text-gray-400 font-bold mt-0.5">
          {participant.role === "admin" ? "مشرف" : "مشارك"}
          {formatDay(participant.created_at)
            ? ` · منذ ${formatDay(participant.created_at)}`
            : ""}
        </p>
      </div>
      <div className="shrink-0 hidden min-[380px]:block">
        <Badge color={isActive ? "success" : "gray"}>
          {isActive ? "نشط" : "موقوف"}
        </Badge>
      </div>
      <div className="shrink-0 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onEdit(participant)}
          aria-label={`تعديل ${participant.name}`}
          className="p-2 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 active:scale-95 transition-transform cursor-pointer"
        >
          {pencilIcon}
        </button>
        <button
          type="button"
          onClick={handleToggleStatus}
          disabled={isPending}
          aria-label={
            isActive ? `تعطيل ${participant.name}` : `تفعيل ${participant.name}`
          }
          className={`p-2 rounded-full active:scale-95 transition-transform cursor-pointer disabled:opacity-50 ${
            isActive
              ? "bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400"
              : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300"
          }`}
        >
          {isActive ? trashIcon : restoreIcon}
        </button>
      </div>
    </div>
  );
}

type SheetState =
  | { mode: "create" }
  | { mode: "edit"; participant: AdminParticipantRow }
  | null;

export function ParticipantsManager({
  initial,
}: {
  initial: AdminParticipantRow[];
}) {
  const [sheet, setSheet] = useState<SheetState>(null);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1 mb-4">
        <h3 className="text-sm font-black text-gray-900 dark:text-white">
          المشاركون <span dir="ltr">({initial.length})</span>
        </h3>
        <CircleAddButton
          onAdd={() => setSheet({ mode: "create" })}
          label="إضافة مشارك جديد"
        />
      </div>
      {initial.map((p) => (
        <ParticipantRow
          key={p.id}
          participant={p}
          onEdit={(row) => setSheet({ mode: "edit", participant: row })}
        />
      ))}
      <BottomSheet
        open={sheet !== null}
        onClose={() => setSheet(null)}
        title={sheet?.mode === "edit" ? "تعديل مشارك" : "إضافة مشارك جديد"}
      >
        {sheet?.mode === "edit" ? (
          <EditParticipantForm
            key={sheet.participant.id}
            participant={sheet.participant}
            onDone={() => setSheet(null)}
          />
        ) : (
          <CreateParticipantForm onDone={() => setSheet(null)} />
        )}
      </BottomSheet>
    </div>
  );
}
