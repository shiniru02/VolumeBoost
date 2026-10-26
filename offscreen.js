const tabs = new Map();

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.target !== "offscreen") return;

  if (msg.type === "start") {
    start(msg).then(
      () => sendResponse({ ok: true }),
      (e) => sendResponse({ error: e.message })
    );
    return true;
  }

  if (msg.type === "gain") {
    const t = tabs.get(msg.tabId);
    if (t) t.gain.gain.value = msg.gain;
    sendResponse({ ok: !!t });
    return;
  }

  if (msg.type === "stop") {
    stop(msg.tabId);
    sendResponse({ ok: true });
  }
});

async function start({ tabId, streamId, gain }) {
  stop(tabId);
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
  });
  const ctx = new AudioContext();
  const node = ctx.createGain();
  node.gain.value = gain;
  ctx.createMediaStreamSource(stream).connect(node).connect(ctx.destination);
  stream.getAudioTracks()[0].addEventListener("ended", () => {
    stop(tabId);
    chrome.runtime.sendMessage({ type: "captureEnded", tabId });
  });
  tabs.set(tabId, { stream, ctx, gain: node });
}

function stop(tabId) {
  const t = tabs.get(tabId);
  if (!t) return;
  t.stream.getTracks().forEach((track) => track.stop());
  t.ctx.close();
  tabs.delete(tabId);
}
