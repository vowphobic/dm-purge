const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const statusEl = document.getElementById("status");
const deletedEl = document.getElementById("deleted");
const failedEl = document.getElementById("failed");
const delaySelect = document.getElementById("delay");

function updateUI(data) {
  deletedEl.textContent = data.deleted || 0;
  failedEl.textContent = data.failed || 0;
  if (data.status) {
    statusEl.textContent = data.status;
  }
  if (data.running) {
    startBtn.style.display = "none";
    stopBtn.style.display = "block";
    statusEl.className = "status active";
  } else {
    startBtn.style.display = "block";
    stopBtn.style.display = "none";
    if (data.deleted > 0 && !data.running) {
      statusEl.className = "status done";
    }
  }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "purgeStatus") {
    updateUI(msg);
  }
});

startBtn.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.url || !tab.url.includes("discord.com/channels/@me/")) {
    statusEl.textContent = "Open a Discord DM first!";
    statusEl.className = "status active";
    return;
  }

  const delay = parseInt(delaySelect.value);

  chrome.tabs.sendMessage(tab.id, { type: "startPurge", delay }, (res) => {
    if (chrome.runtime.lastError) {
      statusEl.textContent = "Reload the Discord page and try again.";
      statusEl.className = "status active";
      return;
    }
    startBtn.style.display = "none";
    stopBtn.style.display = "block";
    statusEl.textContent = "Starting...";
    statusEl.className = "status active";
  });
});

stopBtn.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    chrome.tabs.sendMessage(tab.id, { type: "stopPurge" });
  }
  startBtn.style.display = "block";
  stopBtn.style.display = "none";
});

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.url && tab.url.includes("discord.com/channels/@me/")) {
    try {
      chrome.tabs.sendMessage(tab.id, { type: "getStatus" }, (res) => {
        if (res) updateUI(res);
      });
    } catch (_) {}
  }
})();
