import { useCallback, useEffect, useState } from "react";

const KEY = "dentiva-console-theme";
type Theme = "light" | "dark";

function current(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => (typeof document === "undefined" ? "light" : current()));

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* mode privat: abaikan */
    }
  }, [theme]);

  const toggle = useCallback(() => setTheme((t) => (t === "dark" ? "light" : "dark")), []);
  return { theme, toggle };
}

/** Sakelar tampilan halus (ui-halus.css), tersimpan di perangkat operator. KEEP IN SYNC: public/theme-init.js */
export function useTampilanHalus() {
  const [halus, setHalus] = useState(() => typeof document !== "undefined" && document.documentElement.classList.contains("ui-halus"));
  const ganti = useCallback(() => {
    const baru = !document.documentElement.classList.contains("ui-halus");
    document.documentElement.classList.toggle("ui-halus", baru);
    setHalus(baru);
    try {
      localStorage.setItem("dentiva-console-ui", baru ? "halus" : "lama");
    } catch {
      /* mode privat: abaikan */
    }
  }, []);
  return { halus, ganti };
}
