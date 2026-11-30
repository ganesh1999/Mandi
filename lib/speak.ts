import { SPEECH_LOCALE } from "./i18n";
import type { LanguageCode } from "./types";

export function speakText(text: string, lang: LanguageCode = "en") {
  if (typeof window === "undefined" || !text || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = SPEECH_LOCALE[lang] || "en-IN";
  u.rate = 1;
  window.speechSynthesis.speak(u);
}
