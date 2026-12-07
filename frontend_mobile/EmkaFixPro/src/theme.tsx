import { ReactNode, createContext, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import storage from "./storage";

// The same tokens as the web app (globals.css).
const light = {
  bg: "#f2f5f8", surface: "#ffffff", surface2: "#edf1f5", border: "#d5dee6", borderStrong: "#8b9bab",
  text: "#14202b", muted: "#52626f",
  accent: "#1f6899", onAccent: "#ffffff", accentSoft: "#e1eef7", accentText: "#1a5a86",
  danger: "#b3261e", dangerSoft: "#fbe9e7", warn: "#855300", warnSoft: "#fdf0d5",
  ok: "#1b6b3a", okSoft: "#e2f3e8", neutralSoft: "#e6ebf0", chart: "#2a78b0",
};
const dark: typeof light = {
  bg: "#0e1318", surface: "#161d24", surface2: "#1f2831", border: "#2c3742", borderStrong: "#64748a",
  text: "#e9eef3", muted: "#a3b1be",
  accent: "#5cb1ea", onAccent: "#06151f", accentSoft: "#16303f", accentText: "#86c6f0",
  danger: "#ff8f86", dangerSoft: "#3c1b1a", warn: "#f3bd5c", warnSoft: "#38290f",
  ok: "#6fd196", okSoft: "#14321f", neutralSoft: "#25303a", chart: "#5aa7dc",
};

export type Colors = typeof light;
export type ThemeChoice = "light" | "dark" | "system";

const ThemeContext = createContext<{ colors: Colors; isDark: boolean; choice: ThemeChoice; setChoice: (c: ThemeChoice) => void }>({
  colors: light, isDark: false, choice: "system", setChoice: () => {},
});
export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [choice, setState] = useState<ThemeChoice>("system");

  useEffect(() => {
    storage.get("theme").then((saved) => { if (saved) setState(saved as ThemeChoice); });
  }, []);

  const value = useMemo(() => {
    const isDark = choice === "dark" || (choice === "system" && system === "dark");
    return {
      colors: isDark ? dark : light, isDark, choice,
      setChoice: (c: ThemeChoice) => {
        setState(c);
        storage.set("theme", c);
      },
    };
  }, [choice, system]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
