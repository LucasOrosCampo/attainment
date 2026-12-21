import { Monitor, Moon, Sun } from "lucide-react";
import { Card } from "@/components/ui/card";
import { usePreferences } from "@/preferences";

const themes = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Oscuro", icon: Moon },
  { value: "system", label: "Sistema", icon: Monitor },
] as const;

export function Settings() {
  const { theme, setTheme, collapsed, setCollapsed } = usePreferences();

  return (
    <Card className="max-w-2xl space-y-6 p-6">
      <fieldset>
        <legend className="mb-4 text-lg font-semibold">Apariencia</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {themes.map(({ value, label, icon: Icon }) => (
            <label key={value} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm font-medium has-checked:border-primary has-checked:bg-accent has-checked:text-primary">
              <Icon size={18} aria-hidden="true" />
              {label}
              <input type="radio" name="theme" value={value} className="ms-auto size-4 accent-primary"
                checked={theme === value} onChange={() => setTheme(value)} />
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex cursor-pointer items-center justify-between gap-6 border-t pt-6">
        Barra lateral compacta en escritorio
        <input type="checkbox" className="size-5 shrink-0 accent-primary"
          checked={collapsed} onChange={event => setCollapsed(event.target.checked)} />
      </label>
    </Card>
  );
}
