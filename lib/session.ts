import type { LanguageCode } from "./types";
import { isLanguageCode } from "./i18n";

const KEY = "mandi_username";
const LANG_KEY = "mandi_language";

export function getUsername(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(KEY);
}

export function setUsername(username: string) {
  localStorage.setItem(KEY, username.trim().toLowerCase());
}

export function clearUsername() {
  localStorage.removeItem(KEY);
}

export function getLanguage(): LanguageCode {
  if (typeof window === "undefined") return "en";
  const raw = localStorage.getItem(LANG_KEY);
  return isLanguageCode(raw) ? raw : "en";
}

export function setLanguage(lang: LanguageCode) {
  if (typeof window === "undefined") return;
  localStorage.setItem(LANG_KEY, lang);
}

export function clearLanguage() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(LANG_KEY);
}
