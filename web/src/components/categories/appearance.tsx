import type { CategoryDto } from "@attainment/contracts/categories";
import {
  Atom, BookOpen, Brain, Calculator, CodeXml, Earth, FlaskConical, HeartPulse,
  Landmark, Languages, Music, Palette, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const icons = {
  book: [BookOpen, "Libro"],
  heart: [HeartPulse, "Corazón"],
  atom: [Atom, "Átomo"],
  calculator: [Calculator, "Calculadora"],
  globe: [Earth, "Planeta"],
  flask: [FlaskConical, "Matraz"],
  brain: [Brain, "Cerebro"],
  code: [CodeXml, "Código"],
  landmark: [Landmark, "Monumento"],
  languages: [Languages, "Idiomas"],
  music: [Music, "Música"],
  palette: [Palette, "Paleta"],
} satisfies Record<CategoryDto["icon"], [LucideIcon, string]>;

export const colors = {
  teal: ["Verde azulado", "text-teal-700 dark:text-teal-300"],
  blue: ["Azul", "text-blue-700 dark:text-blue-300"],
  violet: ["Violeta", "text-violet-700 dark:text-violet-300"],
  rose: ["Rosa", "text-rose-700 dark:text-rose-300"],
  orange: ["Naranja", "text-orange-700 dark:text-orange-300"],
  green: ["Verde", "text-green-700 dark:text-green-300"],
} satisfies Record<CategoryDto["color"], [string, string]>;

export function CategoryCover({ icon, color }: Pick<CategoryDto, "icon" | "color">) {
  const [Icon] = icons[icon];
  return (
    <div aria-hidden="true" className={cn("relative flex h-28 items-center overflow-hidden px-5", colors[color][1])}>
      <div className="absolute inset-0 bg-current/10" />
      <CoverLines />
      <span className="relative grid size-15 place-items-center rounded-xl bg-card shadow-sm">
        <Icon size={32} strokeWidth={1.7} />
      </span>
    </div>
  );
}

export function CoverLines() {
  return (
    <svg aria-hidden="true" viewBox="0 0 320 112" preserveAspectRatio="none" fill="none"
      className="absolute inset-0 size-full stroke-current opacity-25">
      {Array.from({ length: 20 }, (_, i) => (
        <path key={i} d={`M${35 + i * 10} 120 C${155 + i * 7} ${40 + i * 4}, ${155 + i * 7} ${140 - i * 7}, ${230 + i * 10} -10`} />
      ))}
    </svg>
  );
}
