document.addEventListener("fullscreenchange", () => {
  chrome.runtime.sendMessage({ fullscreen: !!document.fullscreenElement }).catch(() => {});
});

const darkScheme = matchMedia("(prefers-color-scheme: dark)");
const sendTheme = () => chrome.runtime.sendMessage({ theme: darkScheme.matches ? "dark" : "light" }).catch(() => {});
sendTheme();
darkScheme.addEventListener("change", sendTheme);
