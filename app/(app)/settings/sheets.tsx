"use client";

// Settings sheet row — GroupRow that opens a Fadebook-style policy sheet
// (profile/index.blade.php terms/privacy pattern): icon-tile header, liquid
// prose content, secondary close button. Content arrives as server-rendered
// children; only the open state is client.

import { useState, type ReactNode } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { GroupRow } from "@/components/ui/group-row";
import { IosButton } from "@/components/ui/ios-button";

export function SheetRow({
  label,
  sheetTitle,
  icon,
  children,
}: {
  label: string;
  sheetTitle: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <GroupRow label={label} onClick={() => setOpen(true)} />
      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title={sheetTitle}
        icon={icon}
      >
        {children}
        <div className="mt-6">
          <IosButton
            type="button"
            variant="secondary"
            onClick={() => setOpen(false)}
          >
            إغلاق
          </IosButton>
        </div>
      </BottomSheet>
    </>
  );
}
