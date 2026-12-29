// Pure logic extracted from intercept.js for testability

// Community Notes have no expanded_url. Their entities point a t.co at a range of
// the note's text, and the full note text spells the whole URL out in that range.
export function urlFromRichText(text, entity) {
  const from = entity?.from_index ?? entity?.fromIndex;
  const to = entity?.to_index ?? entity?.toIndex;
  if (!Number.isInteger(from) || !Number.isInteger(to)) return null;
  // Emoji shift the range depending on whether X counts code points or UTF-16
  // units, so try both. Text shortened for display never matches.
  const candidates = [Array.from(text).slice(from, to).join(""), text.slice(from, to)];
  return candidates.find((url) => /^https?:\/\/[^\s\u2026]+$/.test(url)) ?? null;
}

export function walkAndExtract(obj, onFound) {
  if (!obj || typeof obj !== "object") return;
  if (Array.isArray(obj)) {
    for (const item of obj) walkAndExtract(item, onFound);
    return;
  }
  if (
    typeof obj.url === "string" &&
    obj.url.startsWith("https://t.co/") &&
    typeof obj.expanded_url === "string"
  ) {
    onFound(obj.url, obj.expanded_url);
    return;
  }
  if (typeof obj.text === "string" && Array.isArray(obj.entities)) {
    for (const entity of obj.entities) {
      const tco = entity?.ref?.url;
      if (typeof tco !== "string" || !tco.startsWith("https://t.co/")) continue;
      const expanded = urlFromRichText(obj.text, entity);
      if (expanded) onFound(tco, expanded);
    }
  }
  for (const val of Object.values(obj)) walkAndExtract(val, onFound);
}
