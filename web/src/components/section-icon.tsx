import type { Section } from "@/navigation";
import { cn } from "@/lib/utils";

const tones = {
  teal: "bg-accent text-primary",
  violet: "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
  amber: "bg-orange-100 text-orange-800 dark:bg-orange-400/15 dark:text-orange-300",
  blue: "bg-blue-100 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300",
};

export function SectionIcon({ section, className }: { section: Section; className?: string }) {
  const Icon = section.icon;
  return (
    <span className={cn("inline-grid size-12 shrink-0 place-items-center rounded-lg", tones[section.tone], className)}>
      <Icon aria-hidden="true" size={24} strokeWidth={1.8} />
    </span>
  );
}
