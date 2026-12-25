/**
 * A11Y-02: Sync <html lang> with the active language setting.
 * WCAG SC 3.1.1 (Language of Page).
 *
 * When the user switches to PT, this updates <html lang="pt-BR"> so screen
 * readers use Brazilian Portuguese pronunciation rules.
 */
import { useEffect } from "react";
import { useLanguage, type Language } from "./settings";

const LANG_MAP: Record<Language, string> = {
  en: "en",
  pt: "pt-BR",
};

/** Side-effect component: syncs <html lang> with user language. Mount once in App. */
export function HtmlLangSync(): null {
  const { language } = useLanguage();

  useEffect(() => {
    const tag = LANG_MAP[language] ?? "en";
    if (document.documentElement.lang !== tag) {
      document.documentElement.lang = tag;
    }
  }, [language]);

  return null;
}
