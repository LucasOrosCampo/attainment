import { createContext, use, useEffect, useLayoutEffect, useState, type ReactNode } from "react";

type Theme = "light" | "dark" | "system";
type Preferences = {
  theme: Theme;
  dark: boolean;
  setTheme: (theme: Theme) => void;
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
};

const PreferencesContext = createContext<Preferences | null>(null);
const darkMode = window.matchMedia("(prefers-color-scheme: dark)");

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

  return (
    <PreferencesContext value={{ theme, dark, setTheme, collapsed, setCollapsed }}>
      {children}
    </PreferencesContext>
  );
}

export function usePreferences() {
  const preferences = use(PreferencesContext);
  if (!preferences) throw new Error("Missing PreferencesProvider");
  return preferences;
}
