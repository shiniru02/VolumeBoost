const $ = (id) => document.getElementById(id);
const slider = $("slider");
const MIN = 100;
const MAX = 350;
const clamp = (v) => Math.min(MAX, Math.max(MIN, v));

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
try {
  $("site").textContent = new URL(tab.url).hostname;
} catch {}

const saved = await chrome.runtime.sendMessage({ type: "getVolume", tabId: tab.id });
const { autoFullscreen = true } = await chrome.storage.local.get("autoFullscreen");
$("auto").checked = autoFullscreen;

let active = saved.volume !== null;
let volume = clamp(saved.volume ?? saved.last ?? MIN);

render();

function render() {
  const v = active ? volume : 100;
  document.body.classList.toggle("off", !active);
  slider.value = v;
  slider.style.setProperty("--fill", (v - MIN) / (MAX - MIN));
  $("value").textContent = v;
  $("reset").disabled = !active;
  $("power").checked = active;
}

function showError(message) {
  document.body.classList.add("error");
  $("main").hidden = true;
  $("footer").hidden = true;
  $("error").hidden = false;
  $("errorCode").textContent = message;
}

function hideError() {
  document.body.classList.remove("error");
  $("main").hidden = false;
  $("footer").hidden = false;
  $("error").hidden = true;
}

let busy = false;
let pending = null;

async function apply(v) {
  pending = v;
  if (busy) return;
  busy = true;
  while (pending !== null) {
    const next = pending;
    pending = null;
    const res = await chrome.runtime.sendMessage({ type: "setVolume", tabId: tab.id, volume: next });
    if (res?.error) {
      pending = null;
      active = false;
      render();
      showError(res.error);
      break;
    }
  }
  busy = false;
}

function setVolume(v) {
  volume = clamp(v);
  active = true;
  render();
  apply(volume);
}

slider.addEventListener("input", () => setVolume(Number(slider.value)));

slider.addEventListener("wheel", (e) => {
  e.preventDefault();
  setVolume((active ? volume : 100) + (e.deltaY < 0 ? 5 : -5));
});

$("scale").addEventListener("click", (e) => {
  const button = e.target.closest("button");
  if (button) setVolume(Number(button.value));
});

$("reset").addEventListener("click", () => setVolume(100));

$("power").addEventListener("change", async (e) => {
  if (e.target.checked) {
    hideError();
    setVolume(volume);
  } else {
    active = false;
    render();
    await chrome.runtime.sendMessage({ type: "stopVolume", tabId: tab.id, last: volume });
  }
});

$("auto").addEventListener("change", (e) => {
  chrome.storage.local.set({ autoFullscreen: e.target.checked });
});

$("retry").addEventListener("click", () => {
  hideError();
  setVolume(volume);
});
