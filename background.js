// When a tab goes to a page that another tab already shows, Tabby closes the
// tab that navigated and switches to the other one. This applies to new tabs
// and to navigation inside an existing tab (links, back/forward, in-page
// navigation on sites such as GitHub).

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

async function handleNavigation(tabId, url) {
  const target = normalize(url);
  if (!target) return;

  const tabs = await chrome.tabs.query({});
  const self = tabs.find((t) => t.id === tabId);
  // The tab closed or moved on to another page while earlier events ran.
  if (!self || normalize(self.url || self.pendingUrl || "") !== target) return;

  const existing = tabs.find(
    (t) => t.id !== tabId && normalize(t.url || t.pendingUrl || "") === target
  );
  if (!existing) return;

  await chrome.tabs.update(existing.id, { active: true });
  await chrome.windows.update(existing.windowId, { focused: true });
  await chrome.tabs.remove(tabId);
}

// Handle one event at a time. Otherwise two tabs that load the same page
// together (for example at session restore) can each close the other.
let queue = Promise.resolve();

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (!changeInfo.url) return;
  queue = queue
    .then(() => handleNavigation(tabId, changeInfo.url))
    .catch((err) => console.warn("Tabby:", err));
});
