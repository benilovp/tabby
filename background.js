// A tab is "fresh" from when it is created until its first real page loads.
// Only fresh tabs are closed as duplicates, so normal browsing inside an
// existing tab is never interrupted.

const FRESH_KEY = "freshTabs";

async function getFresh() {
  const data = await chrome.storage.session.get(FRESH_KEY);
  return new Set(data[FRESH_KEY] || []);
}

async function setFresh(set) {
  await chrome.storage.session.set({ [FRESH_KEY]: [...set] });
}

function isBlankPage(url) {
  return (
    !url ||
    url === "about:blank" ||
    url.startsWith("chrome://newtab") ||
    url.startsWith("chrome-search://")
  );
}

// Compare pages without the #fragment and without a trailing slash.
function normalize(url) {
  try {
    const u = new URL(url);
    if (!["http:", "https:", "file:"].includes(u.protocol)) return null;
    u.hash = "";
    let s = u.toString();
    if (s.endsWith("/")) s = s.slice(0, -1);
    return s;
  } catch {
    return null;
  }
}

chrome.tabs.onCreated.addListener(async (tab) => {
  const fresh = await getFresh();
  fresh.add(tab.id);
  await setFresh(fresh);
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const fresh = await getFresh();
  if (fresh.delete(tabId)) await setFresh(fresh);
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (!changeInfo.url || isBlankPage(changeInfo.url)) return;

  const fresh = await getFresh();
  if (!fresh.has(tabId)) return;

  // First real page for this tab: it is no longer fresh.
  fresh.delete(tabId);
  await setFresh(fresh);

  const target = normalize(changeInfo.url);
  if (!target) return;

  const tabs = await chrome.tabs.query({});
  const existing = tabs.find(
    (t) => t.id !== tabId && normalize(t.url || t.pendingUrl || "") === target
  );
  if (!existing) return;

  await chrome.tabs.update(existing.id, { active: true });
  await chrome.windows.update(existing.windowId, { focused: true });
  await chrome.tabs.remove(tabId);
});
