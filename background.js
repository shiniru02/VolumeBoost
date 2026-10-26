chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.target === "offscreen") return;

  if ("theme" in msg) {
    setTheme(msg.theme);
    return;
  }

  if ("fullscreen" in msg) {
    const windowId = sender.tab?.windowId;
    if (windowId !== undefined) handleFullscreen(windowId, msg.fullscreen);
    return;
  }

  if (msg.type === "getVolume") {
    const keys = ["v" + msg.tabId, "l" + msg.tabId];
    chrome.storage.session.get(keys).then((s) => sendResponse({ volume: s[keys[0]] ?? null, last: s[keys[1]] ?? null }));
    return true;
  }

  if (msg.type === "setVolume") {
    setVolume(msg.tabId, msg.volume).then(sendResponse, (e) => sendResponse({ error: e.message }));
    return true;
  }

  if (msg.type === "stopVolume") {
    stopVolume(msg.tabId, msg.last).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg.type === "captureEnded") {
    clearVolume(msg.tabId);
  }
});

async function handleFullscreen(windowId, fullscreen) {
  const key = "w" + windowId;
  const win = await chrome.windows.get(windowId);

  if (fullscreen) {
    if (win.state === "fullscreen") return;
    const { autoFullscreen = true } = await chrome.storage.local.get("autoFullscreen");
    if (!autoFullscreen) return;
    await chrome.storage.session.set({ [key]: win.state });
    await chrome.windows.update(windowId, { state: "fullscreen" });
    return;
  }

  const saved = (await chrome.storage.session.get(key))[key];
  if (!saved) return;
  await chrome.storage.session.remove(key);
  if (win.state === "fullscreen") {
    await chrome.windows.update(windowId, { state: saved });
  }
}

let offscreenReady = null;

function ensureOffscreen() {
  offscreenReady ??= (async () => {
    if (await chrome.offscreen.hasDocument()) return;
    await chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: ["USER_MEDIA"],
      justification: "Усиление звука вкладки",
    });
  })().catch((e) => {
    offscreenReady = null;
    throw e;
  });
  return offscreenReady;
}

async function getVolume(tabId) {
  const key = "v" + tabId;
  return (await chrome.storage.session.get(key))[key] ?? null;
}

async function setVolume(tabId, volume) {
  await ensureOffscreen();
  const gain = volume / 100;
  const res = await chrome.runtime.sendMessage({ target: "offscreen", type: "gain", tabId, gain });

  if (!res?.ok) {
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
    const started = await chrome.runtime.sendMessage({ target: "offscreen", type: "start", tabId, streamId, gain });
    if (started?.error) throw new Error(started.error);
  }

  await chrome.storage.session.set({ ["v" + tabId]: volume });
  await showBadge(tabId, volume);
  return { ok: true };
}

async function stopVolume(tabId, last) {
  if (await chrome.offscreen.hasDocument()) {
    await chrome.runtime.sendMessage({ target: "offscreen", type: "stop", tabId });
  }
  await clearVolume(tabId);
  if (last) await chrome.storage.session.set({ ["l" + tabId]: last });
}

let currentTheme = null;

function setTheme(theme) {
  if (theme === currentTheme) return;
  currentTheme = theme;
  const set = theme === "light" ? "dark" : "light";
  chrome.action.setIcon({
    path: { 16: `icons/${set}-16.png`, 32: `icons/${set}-32.png`, 48: `icons/${set}-48.png`, 128: `icons/${set}-128.png` },
  });
}

async function clearVolume(tabId) {
  await chrome.storage.session.remove("v" + tabId);
  await chrome.action.setBadgeText({ tabId, text: "" }).catch(() => {});
}

async function showBadge(tabId, volume) {
  await chrome.action.setBadgeBackgroundColor({ tabId, color: "#8AB4F8" });
  await chrome.action.setBadgeTextColor({ tabId, color: "#18191C" });
  await chrome.action.setBadgeText({ tabId, text: String(volume) });
}

chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (info.status !== "loading") return;
  const volume = await getVolume(tabId);
  if (volume !== null) showBadge(tabId, volume).catch(() => {});
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(["v" + tabId, "l" + tabId]);
});

chrome.windows.onRemoved.addListener((windowId) => {
  chrome.storage.session.remove("w" + windowId);
});
