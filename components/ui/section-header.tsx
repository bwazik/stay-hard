// Small section divider — React port of Fadebook
// resources/views/components/section-header.blade.php. Accent kicker +
// hairline rule at 10% opacity.

interface SectionHeaderProps {
  title: string;
  color?: string;
}

export function SectionHeader({
  title,
  color = "text-banhafade-accent",
}: SectionHeaderProps) {
  return (
    <div className="flex items-center gap-3 px-1 mb-5">
      <h2
        className={`text-[11px] font-black ${color} uppercase tracking-[0.2em] whitespace-nowrap`}
      >
        {title}
      </h2>
      <div
        className={`flex-1 h-px ${color.replace("text-", "bg-")}/10`}
      />
    </div>
  );
}
