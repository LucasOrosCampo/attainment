import { createContext, use, useEffect, useLayoutEffect, useState, type ReactNode } from "react";

type Theme = "light" | "dark" | "system";
type Preferences = {
  theme: Theme;
  dark: boolean;
  setTheme: (theme: Theme) => void;
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  preferredModel: string | null;
  setPreferredModel: (model: string) => void;
};

const PreferencesContext = createContext<Preferences | null>(null);
const darkMode = window.matchMedia("(prefers-color-scheme: dark)");
const modelKey = "attainment:ai:model";

function readPreference(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = readPreference("attainment.theme");
    return saved === "light" || saved === "dark" ? saved : "system";
  });
  const [collapsed, setCollapsed] = useState(() => readPreference("attainment.collapsed") === "true");
  const [preferredModel, setPreferredModel] = useState(() => readPreference(modelKey));
  const [systemDark, setSystemDark] = useState(darkMode.matches);
  const dark = theme === "system" ? systemDark : theme === "dark";

  useEffect(() => {
    const sync = () => setSystemDark(darkMode.matches);
    darkMode.addEventListener("change", sync);
    return () => darkMode.removeEventListener("change", sync);
  }, []);

  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  useEffect(() => {
    try {
      localStorage.setItem("attainment.theme", theme);
      localStorage.setItem("attainment.collapsed", String(collapsed));
    } catch {
      // Preferences remain available in memory when storage is disabled.
    }
  }, [theme, collapsed]);

  useEffect(() => {
    if (preferredModel === null) return;
    try {
      localStorage.setItem(modelKey, preferredModel);
    } catch {
      // Preferences remain available in memory when storage is disabled.
    }
  }, [preferredModel]);

  return (
    <PreferencesContext value={{ theme, dark, setTheme, collapsed, setCollapsed, preferredModel, setPreferredModel }}>
      {children}
    </PreferencesContext>
  );
}

export function usePreferences() {
  const preferences = use(PreferencesContext);
  if (!preferences) throw new Error("Missing PreferencesProvider");
  return preferences;
}
