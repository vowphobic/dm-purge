(function () {
  "use strict";

  let running = false;
  let deleted = 0;
  let failed = 0;
  let token = null;
  let userId = null;

  function getChannelId() {
    const match = window.location.pathname.match(/\/channels\/@me\/(\d+)/);
    return match ? match[1] : null;
  }

  function extractToken() {
    return new Promise((resolve) => {
      const script = document.createElement("script");
      script.textContent = `
        (function() {
          let token = null;
          try {
            const iframe = document.createElement("iframe");
            iframe.style.display = "none";
            document.body.appendChild(iframe);
            token = iframe.contentWindow.localStorage.getItem("token");
            iframe.remove();
            if (token) token = JSON.parse(token);
          } catch(e) {}
          if (!token) {
            try {
              const wreq = webpackChunkdiscord_app.push([[""],{},e=>{const m=[];for(let c in e.c)m.push(e.c[c]);return m}]);
              webpackChunkdiscord_app.pop();
              const mod = wreq.find(m=>m?.exports?.default?.getToken);
              if (mod) token = mod.exports.default.getToken();
            } catch(e) {}
          }
          window.postMessage({ type: "DM_PURGE_TOKEN", token: token }, "*");
        })();
      `;
      document.documentElement.appendChild(script);
      script.remove();

      function onMsg(e) {
        if (e.data?.type === "DM_PURGE_TOKEN") {
          window.removeEventListener("message", onMsg);
          resolve(e.data.token);
        }
      }
      window.addEventListener("message", onMsg);
      setTimeout(() => resolve(null), 3000);
    });
  }

  async function fetchUserId() {
    const res = await fetch("https://discord.com/api/v9/users/@me", {
      headers: { Authorization: token },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.id;
  }

  async function searchMessages(channelId, beforeId) {
    let url = `https://discord.com/api/v9/channels/${channelId}/messages/search?author_id=${userId}`;
    if (beforeId) url += `&max_id=${beforeId}`;

    const res = await fetch(url, {
      headers: { Authorization: token },
    });

    if (res.status === 429) {
      const retry = await res.json();
      const wait = (retry.retry_after || 2) * 1000;
      sendStatus(`Rate limited, waiting ${Math.ceil(wait / 1000)}s...`);
      await sleep(wait);
      return searchMessages(channelId, beforeId);
    }

    if (!res.ok) return null;
    return res.json();
  }

  async function deleteMessage(channelId, messageId) {
    const res = await fetch(
      `https://discord.com/api/v9/channels/${channelId}/messages/${messageId}`,
      {
        method: "DELETE",
        headers: { Authorization: token },
      }
    );

    if (res.status === 429) {
      const retry = await res.json();
      const wait = (retry.retry_after || 2) * 1000;
      sendStatus(`Rate limited, waiting ${Math.ceil(wait / 1000)}s...`);
      await sleep(wait);
      return deleteMessage(channelId, messageId);
    }

    return res.ok || res.status === 404;
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function randomDelay(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function sendStatus(text) {
    chrome.runtime.sendMessage({
      type: "purgeStatus",
      deleted,
      failed,
      status: text,
      running,
    });
  }

  async function startPurge(delay) {
    const channelId = getChannelId();
    if (!channelId) {
      sendStatus("Not in a DM. Open a DM conversation first.");
      return;
    }

    running = true;
    deleted = 0;
    failed = 0;
    sendStatus("Extracting token...");

    token = await extractToken();
    if (!token) {
      sendStatus("Could not get token. Make sure you're logged into Discord.");
      running = false;
      return;
    }

    sendStatus("Getting user info...");
    userId = await fetchUserId();
    if (!userId) {
      sendStatus("Could not get user info.");
      running = false;
      return;
    }

    sendStatus("Searching for your messages...");

    let lastId = null;
    let emptyRounds = 0;

    while (running) {
      const result = await searchMessages(channelId, lastId);
      if (!result || !result.messages || result.messages.length === 0) {
        emptyRounds++;
        if (emptyRounds >= 2) break;
        await sleep(2000);
        continue;
      }

      emptyRounds = 0;

      for (const group of result.messages) {
        if (!running) break;

        for (const msg of group) {
          if (!running) break;
          if (msg.author.id !== userId) continue;

          const success = await deleteMessage(channelId, msg.id);
          if (success) {
            deleted++;
          } else {
            failed++;
          }

          sendStatus(`Deleting... ${deleted} removed`);

          const minDelay = Math.max(800, delay - 500);
          const maxDelay = delay + 500;
          await sleep(randomDelay(minDelay, maxDelay));

          lastId = msg.id;
        }
      }

      await sleep(1000);
    }

    running = false;
    sendStatus(
      deleted > 0
        ? `Done! Deleted ${deleted} messages.`
        : "No messages found to delete."
    );
  }

  function stopPurge() {
    running = false;
    sendStatus(`Stopped. Deleted ${deleted} messages so far.`);
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === "startPurge") {
      startPurge(msg.delay || 1500);
      sendResponse({ ok: true });
    }
    if (msg.type === "stopPurge") {
      stopPurge();
      sendResponse({ ok: true });
    }
    if (msg.type === "getStatus") {
      sendResponse({ deleted, failed, running });
    }
    return true;
  });
})();
