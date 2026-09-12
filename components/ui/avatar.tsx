// Avatar with initials fallback — React port of Fadebook
// resources/views/components/avatar.blade.php. Same sizes; fallback is the
// first letter of the first two words on an accent wash. (Source used an
// invalid bg-[--color-...] token — ported as bg-banhafade-accent/10.)

interface AvatarProps {
  src?: string | null;
  name?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

const SIZES: Record<NonNullable<AvatarProps["size"]>, string> = {
  xs: "w-8 h-8 text-xs",
  sm: "w-10 h-10 text-sm",
  md: "w-12 h-12 text-base",
  lg: "w-16 h-16 text-lg",
  xl: "w-20 h-20 text-xl",
};

function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? "")
    .join("");
}

export function Avatar({
  src,
  name = "",
  size = "md",
  className = "",
}: AvatarProps) {
  const initials = initialsOf(name);
  return (
    <div
      className={`relative rounded-full overflow-hidden shrink-0 ${SIZES[size]} ${className}`}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={name}
          className="w-full h-full object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div className="w-full h-full bg-banhafade-accent/10 flex items-center justify-center">
          <span className="font-bold text-banhafade-accent">
            {initials || "؟"}
          </span>
        </div>
      )}
    </div>
  );
}
