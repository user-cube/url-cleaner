# URL Cleaner — t.co Resolver

A browser extension that transparently resolves `t.co` short links on Twitter/X to their real destination URL before you navigate.

Open source under the [Apache License 2.0](LICENSE). Available for [Chrome](https://chromewebstore.google.com/detail/url-cleaner-tco-resolver/anlndofbmkhpckmfbnebmboibmeiblcj) and [Firefox](https://addons.mozilla.org/en-US/firefox/addon/url-cleaner-t-co-resolver/).

## Problem

Twitter wraps every external link in tweets with a `t.co` redirect for analytics tracking. If you block `t.co` on your network (via DNS, firewall, Pi-hole, etc.), clicking any link on Twitter/X fails — you never reach the actual website.

## Solution

This extension intercepts Twitter's own API responses to extract the real destination URLs, then rewrites the links in the page before you ever click them. No network requests to `t.co` are made.

## Features

- Works on `twitter.com` and `x.com`, including incognito mode
- Handles inline tweet links, card preview links and links in Community Notes
- Updates dynamically as you scroll and new tweets load
- **Tooltip on hover** — shows the real destination URL when hovering over a resolved link
- **Visual indicator** — a subtle `✓` mark on resolved links so you know they're safe to click
- **Tracking removal** — strips `utm_*`, `fbclid` and similar parameters from resolved links
- **Unresolved link warning** — marks links still on `t.co` with `⚠` and asks before opening them
- **Popup** — lists resolved links on the current page, with buttons to copy one or all, in light or dark mode following the system theme
- **Options** — turn tracking removal, the warning, the `✓` mark and the tooltip on or off
- **Badge** — the extension icon shows a count of resolved links on the current page
- No data collection, no external requests

## How it works

Two content scripts work together:

- **`intercept.js`** — runs at `document_start` in the page's JS context (`MAIN` world), overrides `window.fetch` and `XMLHttpRequest` to intercept Twitter's GraphQL API responses and extract `t.co → expanded_url` mappings. Community Notes carry no `expanded_url`, so their URLs are read from the full note text in the same responses. Fires `CustomEvent`s to notify the isolated world.
- **`content.js`** — runs at `document_idle` in the isolated world, rewrites `t.co` hrefs in the DOM. For inline text links, the URL is recovered directly from the visible link text. For card preview links, it uses the mappings received from `intercept.js`. Uses a `MutationObserver` to handle tweets loaded dynamically as you scroll.

This approach works entirely offline with respect to `t.co` — no outbound requests are made to the blocked domain.

## Installation

### Chrome / Edge / Brave

Install from the [Chrome Web Store](https://chromewebstore.google.com/detail/url-cleaner-tco-resolver/anlndofbmkhpckmfbnebmboibmeiblcj), or load unpacked:

1. Go to `chrome://extensions/`
2. Enable **Developer mode** (top right toggle)
3. Click **Load unpacked** and select this repository folder
4. Go to **Details** and make sure site access is enabled for `twitter.com` and `x.com`

### Firefox

Install from [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/url-cleaner-t-co-resolver/), or load temporarily:

1. Go to `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on** and select the `manifest.json` file

## Permissions

| Permission | Reason |
|---|---|
| `storage` | Save your options |
| `host_permissions: https://t.co/*` | Resolve t.co URLs if needed |
| `host_permissions: https://twitter.com/*`, `https://x.com/*` | Inject content scripts into Twitter/X pages |

## Privacy

URL Cleaner does not collect, store or send any personal data. It reads link data on twitter.com and x.com pages inside your browser to show each link's real destination. Your options are saved with the browser's own `storage.sync`, and the extension makes no requests to any server of its own.

## Files

```
url-cleaner/
├── manifest.json     Extension manifest (MV3)
├── intercept.js      Fetch/XHR interceptor (MAIN world, document_start)
├── content.js        DOM rewriter (isolated world, document_idle)
├── lib/              Settings, tracking removal and unresolved link warning
├── background.js     Service worker — updates badge
├── popup.html        Popup UI
├── popup.js          Popup logic
├── options.html      Options page
├── options.js        Options logic
├── ui.css            Theme shared by the popup and options pages
└── icons/            Extension icons (16, 32, 48, 128px)
```

## Releasing

Merging to `main` lets [release-please](https://github.com/googleapis/release-please) open a release PR. Merging that PR creates the GitHub release, attaches `url-cleaner-chrome.zip` and `url-cleaner-firefox.zip`, and submits them to both stores. Each store reviews the version before users get it.

Store submission runs only when the repository variable `PUBLISH_TO_STORES` is `true`, and needs these repository secrets:

| Secret | Where to get it |
|---|---|
| `CWS_PUBLISHER_ID` | The segment after `devconsole/` in the Chrome Web Store developer dashboard URL (not the extension ID) |
| `AMO_JWT_ISSUER`, `AMO_JWT_SECRET` | [addons.mozilla.org API keys](https://addons.mozilla.org/en-US/developers/addon/api/key/) |

The Chrome job signs in to Google without a stored key or token: it exchanges the workflow's GitHub OIDC token for a short-lived token of the `url-cleaner-cws` service account (Workload Identity Federation). The Workload Identity pool and the service account are managed outside this repository, and the service account's email is added in the Chrome Web Store developer dashboard (Account > Service accounts). Only `release.yml` on `main` may use it.

It also needs these repository variables, from that stack's outputs:

| Variable | Output |
|---|---|
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | `workload_identity_provider` |
| `CWS_SERVICE_ACCOUNT` | `chrome_webstore_service_account` |
