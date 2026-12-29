// Runs in MAIN world at document_start — has access to the real window.fetch and XHR.
// Intercepts Twitter's GraphQL responses to extract t.co -> expanded_url mappings.

window.__urlCleanerMap = window.__urlCleanerMap || {};

// Intercept fetch
const originalFetch = window.fetch;
window.fetch = async function (...args) {
  const response = await originalFetch.apply(this, args);
  const url = typeof args[0] === "string" ? args[0] : (args[0]?.url || "");

  if (url.includes("/graphql/") || url.includes("/api/")) {
    try {
      const clone = response.clone();
      clone.json().then(walkAndExtract).catch(() => {});
    } catch {}
  }
  return response;
};

// Intercept XHR (Twitter SPA navigation may use XHR)
const OriginalXHR = window.XMLHttpRequest;
function InterceptedXHR() {
  const xhr = new OriginalXHR();
  const originalOpen = xhr.open.bind(xhr);
  let _url = "";
  xhr.open = function (method, url, ...rest) {
    _url = url;
    return originalOpen(method, url, ...rest);
  };
  xhr.addEventListener("load", function () {
    if (_url.includes("/graphql/") || _url.includes("/api/")) {
      try {
        walkAndExtract(JSON.parse(xhr.responseText));
      } catch {}
    }
  });
  return xhr;
}
InterceptedXHR.prototype = OriginalXHR.prototype;
window.XMLHttpRequest = InterceptedXHR;

// content.js starts at document_idle, so it misses events fired before then.
// When it signals that it is listening, send every mapping found so far.
window.addEventListener("__urlCleanerReady", () => {
  for (const [tco, expanded] of Object.entries(window.__urlCleanerMap)) {
    window.dispatchEvent(new CustomEvent("__urlCleanerUpdate", {
      detail: { tco, expanded }
    }));
  }
});

function addMapping(tco, expanded) {
  window.__urlCleanerMap[tco] = expanded;
  // Notify the content script world
  window.dispatchEvent(new CustomEvent("__urlCleanerUpdate", {
    detail: { tco, expanded }
  }));
}

// Community Notes have no expanded_url. Their entities point a t.co at a range of
// the note's text, and the full note text spells the whole URL out in that range.
function urlFromRichText(text, entity) {
  const from = entity?.from_index ?? entity?.fromIndex;
  const to = entity?.to_index ?? entity?.toIndex;
  if (!Number.isInteger(from) || !Number.isInteger(to)) return null;
  // Emoji shift the range depending on whether X counts code points or UTF-16
  // units, so try both. Text shortened for display never matches.
  const candidates = [Array.from(text).slice(from, to).join(""), text.slice(from, to)];
  return candidates.find((url) => /^https?:\/\/[^\s\u2026]+$/.test(url)) ?? null;
}

function walkAndExtract(obj) {
  if (!obj || typeof obj !== "object") return;
  if (Array.isArray(obj)) {
    for (const item of obj) walkAndExtract(item);
    return;
  }
  if (
    typeof obj.url === "string" &&
    obj.url.startsWith("https://t.co/") &&
    typeof obj.expanded_url === "string"
  ) {
    addMapping(obj.url, obj.expanded_url);
    return;
  }
  if (typeof obj.text === "string" && Array.isArray(obj.entities)) {
    for (const entity of obj.entities) {
      const tco = entity?.ref?.url;
      if (typeof tco !== "string" || !tco.startsWith("https://t.co/")) continue;
      const expanded = urlFromRichText(obj.text, entity);
      if (expanded) addMapping(tco, expanded);
    }
  }
  for (const val of Object.values(obj)) walkAndExtract(val);
}
