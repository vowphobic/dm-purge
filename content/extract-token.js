(function () {
  "use strict";

  function getToken() {
    // Method 1: webpack chunk module search
    try {
      if (typeof webpackChunkdiscord_app !== "undefined") {
        let modules = [];
        webpackChunkdiscord_app.push([
          ["__dm_purge_extract__"],
          {},
          (e) => {
            for (let c in e.c) modules.push(e.c[c]);
          },
        ]);
        webpackChunkdiscord_app.pop();
        for (const mod of modules) {
          try {
            if (mod?.exports?.default?.getToken) {
              return mod.exports.default.getToken();
            }
            if (mod?.exports?.getToken) {
              return mod.exports.getToken();
            }
          } catch (_) {}
        }
      }
    } catch (_) {}

    // Method 2: localStorage iframe trick
    try {
      const iframe = document.createElement("iframe");
      iframe.style.display = "none";
      document.body.appendChild(iframe);
      const ls = iframe.contentWindow.localStorage;
      let raw = ls.getItem("token");
      if (raw) {
        iframe.remove();
        return raw.replace(/"/g, "");
      }
      for (let i = 0; i < ls.length; i++) {
        const key = ls.key(i);
        const val = ls.getItem(key);
        if (val && typeof val === "string") {
          const cleaned = val.replace(/"/g, "");
          if (
            /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(
              cleaned
            ) &&
            cleaned.length > 50
          ) {
            iframe.remove();
            return cleaned;
          }
        }
      }
      iframe.remove();
    } catch (_) {}

    return null;
  }

  // Try immediately
  let token = getToken();
  if (token) {
    window.postMessage({ type: "DM_PURGE_TOKEN", token: token }, "*");
    return;
  }

  // Method 3: intercept fetch/XHR Authorization headers
  const origFetch = window.fetch;
  const origOpen = XMLHttpRequest.prototype.open;
  const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
  let found = false;

  window.fetch = function () {
    if (!found && arguments[1] && arguments[1].headers) {
      const h = arguments[1].headers;
      let auth = null;
      if (h instanceof Headers) {
        auth = h.get("Authorization");
      } else if (typeof h === "object") {
        auth = h.Authorization || h.authorization;
      }
      if (auth && !auth.startsWith("Bot ")) {
        found = true;
        window.fetch = origFetch;
        XMLHttpRequest.prototype.setRequestHeader = origSetHeader;
        window.postMessage({ type: "DM_PURGE_TOKEN", token: auth }, "*");
      }
    }
    return origFetch.apply(this, arguments);
  };

  XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
    if (
      !found &&
      name.toLowerCase() === "authorization" &&
      value &&
      !value.startsWith("Bot ")
    ) {
      found = true;
      window.fetch = origFetch;
      XMLHttpRequest.prototype.setRequestHeader = origSetHeader;
      window.postMessage({ type: "DM_PURGE_TOKEN", token: value }, "*");
    }
    return origSetHeader.apply(this, arguments);
  };

  // Retry webpack after a short delay (Discord may still be loading)
  setTimeout(function () {
    if (found) return;
    token = getToken();
    if (token) {
      found = true;
      window.fetch = origFetch;
      XMLHttpRequest.prototype.setRequestHeader = origSetHeader;
      window.postMessage({ type: "DM_PURGE_TOKEN", token: token }, "*");
    }
  }, 2000);
})();
