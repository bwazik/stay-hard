// Avatar helpers — client-safe pure module (no "server-only"), importable
// from Server Components, Client Components and lib/. Raw storage paths
// live in the DB; public URLs are derived here. Upload + resize run in the
// browser (admin participant manager); the server action re-validates the
// resulting path, so a forged path can never be saved.

export const AVATAR_BUCKET = "avatars";
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const AVATAR_MAX_DIM = 256;

/** Public CDN URL for a stored path, or null when there is no photo. */
export function avatarPublicUrl(
  path: string | null | undefined,
): string | null {
  if (!path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return `${base}/storage/v1/object/public/${AVATAR_BUCKET}/${path}`;
}

/** New storage path for a participant's photo (uuid filename, always jpeg). */
export function newAvatarPath(participantId: string): string {
  return `${participantId}/${crypto.randomUUID()}.jpg`;
}

/** Server-side shape check: only paths our own uploader could produce
 *  (uuid-ish folder + uuid filename + .jpg — no traversal, no extensions). */
export function isValidAvatarPath(path: string): boolean {
  return /^[0-9a-f-]+\/[0-9a-f-]+\.jpg$/i.test(path);
}

/**
 * Downscale any accepted image to a small jpeg Blob (max 256px side).
 * Browser-only (canvas); call from client event handlers.
 */
export async function prepareAvatar(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, AVATAR_MAX_DIM / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("تعذر معالجة الصورة في المتصفح.");
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!blob) {
      throw new Error("تعذر معالجة الصورة في المتصفح.");
    }
    return blob;
  } finally {
    bitmap.close();
  }
}
