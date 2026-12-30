import { useSyncExternalStore } from "react";
import icons from "./tosk-icons.json";

// The SVG catalogue is bundled locally. Never interpret a show value as a URL or markup.
const catalogue = new Map(Object.entries(icons).map(([id, svg]) =>
  [id, "data:image/svg+xml," + encodeURIComponent(svg)] as const));
export function cueArtwork(icon?: string | null, image?: string | null) {
  const symbol = icon?.trim();
  if (symbol && catalogue.has(symbol)) return { glyph: catalogue.get(symbol) };
  if (symbol && !symbol.startsWith("icon:")) return { text: symbol };
  if (image && /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+=*$/i.test(image)) return { image };
  return {};
}

const key = "tosklight.cueBackgrounds";
let fallback = true;
function current() {
  try { return localStorage.getItem(key) !== "off"; }
  catch { return fallback; }
}
function subscribe(update: () => void) {
  window.addEventListener(key, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(key, update);
    window.removeEventListener("storage", update);
  };
}
export function useCueBackgrounds() {
  return useSyncExternalStore(subscribe, current, () => true);
}
export function setCueBackgrounds(show: boolean) {
  fallback = show;
  try { localStorage.setItem(key, show ? "on" : "off"); }
  catch { /* The display can still toggle artwork in a read-only browser. */ }
  window.dispatchEvent(new Event(key));
}
