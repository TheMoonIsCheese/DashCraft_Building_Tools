(() => {
  "use strict";

  if (window.__dcTrackOverriderInstalled) return;
  window.__dcTrackOverriderInstalled = true;

  // ==========================================
  // 1. TRACK OVERRIDER STATE & HELPERS
  // ==========================================
  const realFetch = window.fetch;
  const realXhrOpen = XMLHttpRequest.prototype.open;
  const realXhrSend = XMLHttpRequest.prototype.send;

  let statusPillEl = null;

  function updateStatusBadge(text, state = "idle") {
    if (!statusPillEl) return;
    statusPillEl.textContent = text;
    statusPillEl.dataset.state = state;
  }

  const jsonEditor = {
    public: {
      force: false,
      reset: (row) => {
        row.classList.toggle("active", jsonEditor.public.force);
      },
      toggle: (row) => {
        jsonEditor.public.force = !jsonEditor.public.force;
        row.classList.toggle("active", jsonEditor.public.force);
      }
    },
    forceNew: {
      row: null,
      value: false,
      reset: (row) => {
        jsonEditor.forceNew.row = row;
        jsonEditor.forceNew.value = false;
        row.classList.toggle("active", jsonEditor.forceNew.value);
      },
      toggle: (row) => {
        jsonEditor.forceNew.value = !jsonEditor.forceNew.value;
        (row || jsonEditor.forceNew.row)?.classList.toggle("active", jsonEditor.forceNew.value);
      }
    },
    useFixData: {
      enabled: true,
      reset: (row) => {
        const saved = localStorage.getItem("useFixDataToggle");
        jsonEditor.useFixData.enabled = saved === null ? true : saved === "true";
        row.classList.toggle("active", jsonEditor.useFixData.enabled);
      },
      toggle: (row) => {
        jsonEditor.useFixData.enabled = !jsonEditor.useFixData.enabled;
        row.classList.toggle("active", jsonEditor.useFixData.enabled);
        localStorage.setItem("useFixDataToggle", jsonEditor.useFixData.enabled);
      }
    },
    trackData: {
      override: false,
      input: "",
      stored: null,
      resetToggle: (row) => {
        jsonEditor.trackData.override = localStorage.getItem("trackDataToggle") === "true";
        row.classList.toggle("active", jsonEditor.trackData.override);
      },
      toggle: (row) => {
        jsonEditor.trackData.override = !jsonEditor.trackData.override;
        row.classList.toggle("active", jsonEditor.trackData.override);
        localStorage.setItem("trackDataToggle", jsonEditor.trackData.override);
      },
      resetInput: (input, wrapper) => {
        jsonEditor.trackData.input = localStorage.getItem("trackDataInput") || "";
        input.value = jsonEditor.trackData.input;
        jsonEditor.trackData.update(input, wrapper);
      },
      update: async (input, wrapper) => {
        jsonEditor.trackData.input = input.value;
        localStorage.setItem("trackDataInput", input.value);
        const value = input.value.trim();

        if (!value) {
          jsonEditor.trackData.stored = null;
          wrapper.dataset.status = "empty";
          updateStatusBadge("No track loaded", "idle");
          return;
        }

        const linkMatch = value.match(/[?&]t=([0-9a-f]{24})/i);
        if (linkMatch) {
          const id = linkMatch[1];
          wrapper.dataset.status = "loading";
          updateStatusBadge("Fetching track...", "loading");
          try {
            let cdnUrl = `https://cdn.dashcraft.io/v2/prod/track/${id}.json`;
            const metaRes = await realFetch(`https://api.dashcraft.io/trackv2/${id}`);
            let metaData = null;

            if (metaRes.ok) {
              metaData = await metaRes.json();
              const saveVer = metaData.saveVersion ?? metaData.v ?? metaData.version;
              cdnUrl += saveVer !== undefined && saveVer !== null ? `?v=${saveVer}` : `?random=${Math.random()}`;
            }

            const trackRes = await realFetch(cdnUrl);
            if (!trackRes.ok) throw new Error("Track CDN fetch failed");
            const data = await trackRes.json();

            if (metaData) {
              if (metaData.screenshotCamera) data.screenshotCamera = metaData.screenshotCamera;
              if (metaData.screenshotCameraPosition) data.screenshotCameraPosition = metaData.screenshotCameraPosition;
            }

            jsonEditor.trackData.stored = data;
            wrapper.dataset.status = "valid";
            const count = data.trackPieces?.length || 0;
            updateStatusBadge(`Ready • ${count} pieces`, "valid");
          } catch (error) {
            console.error("[DashCraft Overrider] Failed to load link:", error);
            jsonEditor.trackData.stored = null;
            wrapper.dataset.status = "invalid";
            updateStatusBadge("Invalid track link", "invalid");
          }
        } else {
          try {
            const inputJson = JSON.parse(value);
            if (inputJson && Array.isArray(inputJson.trackPieces)) {
              jsonEditor.trackData.stored = inputJson;
            } else if (Array.isArray(inputJson)) {
              jsonEditor.trackData.stored = { trackPieces: inputJson };
            } else {
              throw new Error("Invalid trackPieces structure");
            }
            wrapper.dataset.status = "valid";
            const count = jsonEditor.trackData.stored.trackPieces.length;
            updateStatusBadge(`JSON Ready • ${count} pieces`, "valid");
          } catch (e) {
            jsonEditor.trackData.stored = null;
            wrapper.dataset.status = "invalid";
            updateStatusBadge("Invalid JSON", "invalid");
          }
        }
      }
    }
  };

  function fixData(data, original) {
    if (!Array.isArray(original) || original.length === 0) return data;
    const cloned = structuredClone(data);
    let totals = { p: [0, 0, 0], r: 0 };

    for (let i = 0; i < original.length; i++) {
      totals.p = totals.p.map((p, index) => p + (original[i].p?.[index] || 0));
      totals.r += original[i].r || 0;
    }
    for (let i = 0; i < cloned.length; i++) {
      totals.p = totals.p.map((p, index) => p - (cloned[i].p?.[index] || 0));
      totals.r -= cloned[i].r || 0;
    }

    if (totals.p[0] !== 0 || totals.p[1] !== 0 || totals.p[2] !== 0 || totals.r !== 0) {
      cloned.push({ id: 29, uid: 1000000, p: totals.p, r: totals.r, a: [] });
    }
    if (cloned.length > original.length) {
      return null;
    }
    while (cloned.length < original.length) {
      cloned.push({ id: 29, uid: 1000001 + cloned.length, p: [0, 0, 0], r: 0, a: [] });
    }
    return cloned;
  }

  function applyEditorOverrides(json) {
    if (jsonEditor.public.force) {
      json.isPublic = true;
    }

    const storedData = jsonEditor.trackData.stored;
    if (jsonEditor.trackData.override && storedData) {
      if (jsonEditor.useFixData.enabled && Array.isArray(json.trackPieces)) {
        const balanced = fixData(storedData.trackPieces, json.trackPieces);
        if (balanced) {
          json.trackPieces = balanced;
        } else {
          console.warn("[DashCraft Overrider] Too few pieces in editor for fixData; sending raw trackPieces.");
          json.trackPieces = storedData.trackPieces;
        }
      } else {
        json.trackPieces = storedData.trackPieces;
      }

      if (Object.prototype.hasOwnProperty.call(storedData, "environmentId")) json.environmentId = storedData.environmentId;
      if (Object.prototype.hasOwnProperty.call(storedData, "daytimeId")) json.daytimeId = storedData.daytimeId;
      if (Object.prototype.hasOwnProperty.call(storedData, "lapsCount")) json.lapsCount = storedData.lapsCount;
      if (Array.isArray(storedData.computedLinkedCheckpoints)) {
        json.computedLinkedCheckpoints = storedData.computedLinkedCheckpoints;
      }
      if (storedData.screenshotCamera && typeof storedData.screenshotCamera === "object") {
        json.screenshotCamera = storedData.screenshotCamera;
      } else if (Object.prototype.hasOwnProperty.call(storedData, "screenshotCameraPosition")) {
        json.screenshotCameraPosition = storedData.screenshotCameraPosition;
      }
    }

    return json;
  }

  function isRemakeTrackSaveUrl(url) {
    return /api\.dashcraft\.io\/(tracks|trackv2)(\/(update\/)?[0-9a-f]{24})?(\?.*)?$/i.test(url);
  }

  function hasActiveOverride() {
    return jsonEditor.public.force || jsonEditor.trackData.override;
  }

  // ==========================================
  // 2. OVERLAY UI
  // ==========================================
  const originalAddEventListener = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if ((type === "keydown" || type === "keypress" || type === "keyup") && typeof listener === "function") {
      const wrapped = function (event) {
        const active = document.activeElement;
        if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
          return;
        }
        return listener.call(this, event);
      };
      return originalAddEventListener.call(this, type, wrapped, options);
    }
    return originalAddEventListener.call(this, type, listener, options);
  };

  let menuVisible = false;
  document.addEventListener("keydown", (event) => {
    if (event.key === "Tab") {
      event.preventDefault();
      menuVisible = !menuVisible;
      const panel = document.getElementById("dcOverriderCard");
      if (panel) panel.classList.toggle("dc-hidden", !menuVisible);
    }
  });

  function createToggleRow(label, subtitle, startCallback, toggleCallback) {
    const row = document.createElement("div");
    row.className = "dc-row";

    const textCol = document.createElement("div");
    textCol.className = "dc-row-text";

    const titleEl = document.createElement("div");
    titleEl.className = "dc-row-title";
    titleEl.textContent = label;

    const subEl = document.createElement("div");
    subEl.className = "dc-row-sub";
    subEl.textContent = subtitle;

    textCol.appendChild(titleEl);
    textCol.appendChild(subEl);

    const switchEl = document.createElement("div");
    switchEl.className = "dc-switch";
    const knobEl = document.createElement("div");
    knobEl.className = "dc-knob";
    switchEl.appendChild(knobEl);

    row.appendChild(textCol);
    row.appendChild(switchEl);

    startCallback(row);
    row.addEventListener("click", () => toggleCallback(row));
    return row;
  }

  function initModUI() {
    if (document.getElementById("dcOverriderRoot")) return;

    const style = document.createElement("style");
    style.textContent = `
      #dcOverriderRoot {
        position: fixed;
        inset: 0;
        z-index: 2147483640;
        pointer-events: none;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }
      #dcOverriderCard {
        position: absolute;
        top: 20px;
        left: 20px;
        width: 288px;
        background: rgba(15, 23, 42, 0.84);
        backdrop-filter: blur(16px);
        -webkit-backdrop-filter: blur(16px);
        border: 1px solid rgba(148, 163, 184, 0.18);
        border-radius: 16px;
        box-shadow: 0 20px 40px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.08);
        color: #f8fafc;
        pointer-events: auto;
        overflow: hidden;
        transition: opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1),
                    transform 0.24s cubic-bezier(0.16, 1, 0.3, 1);
      }
      #dcOverriderCard.dc-hidden {
        opacity: 0;
        transform: translateY(-18px) scale(0.97);
        pointer-events: none;
      }
      .dc-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 14px 16px;
        background: linear-gradient(135deg, rgba(56, 189, 248, 0.16), rgba(99, 102, 241, 0.16));
        border-bottom: 1px solid rgba(148, 163, 184, 0.14);
      }
      .dc-title-wrap {
        display: flex;
        align-items: center;
        gap: 9px;
      }
      .dc-logo-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #38bdf8;
        box-shadow: 0 0 10px #38bdf8;
      }
      .dc-title {
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.3px;
        color: #f8fafc;
      }
      .dc-kbd {
        font-size: 10px;
        font-weight: 600;
        color: #94a3b8;
        background: rgba(30, 41, 59, 0.9);
        border: 1px solid rgba(148, 163, 184, 0.24);
        border-radius: 6px;
        padding: 2px 6px;
      }
      .dc-body {
        padding: 12px 14px 14px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .dc-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 10px;
        border-radius: 10px;
        background: rgba(30, 41, 59, 0.45);
        border: 1px solid transparent;
        cursor: pointer;
        user-select: none;
        transition: background 0.15s ease, border-color 0.15s ease;
      }
      .dc-row:hover {
        background: rgba(30, 41, 59, 0.8);
        border-color: rgba(148, 163, 184, 0.16);
      }
      .dc-row.active {
        background: rgba(14, 165, 233, 0.12);
        border-color: rgba(56, 189, 248, 0.35);
      }
      .dc-row-text {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .dc-row-title {
        font-size: 12px;
        font-weight: 600;
        color: #e2e8f0;
      }
      .dc-row.active .dc-row-title {
        color: #7dd3fc;
      }
      .dc-row-sub {
        font-size: 10px;
        color: #64748b;
      }
      .dc-switch {
        width: 34px;
        height: 19px;
        border-radius: 999px;
        background: rgba(71, 85, 105, 0.65);
        padding: 2px;
        box-sizing: border-box;
        transition: background 0.2s ease;
        flex-shrink: 0;
      }
      .dc-knob {
        width: 15px;
        height: 15px;
        border-radius: 50%;
        background: #cbd5e1;
        transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), background 0.2s ease;
      }
      .dc-row.active .dc-switch {
        background: #0ea5e9;
      }
      .dc-row.active .dc-knob {
        transform: translateX(15px);
        background: #ffffff;
      }
      .dc-divider {
        height: 1px;
        background: rgba(148, 163, 184, 0.12);
        margin: 2px 0;
      }
      .dc-input-section {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-top: 2px;
      }
      .dc-input-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 2px;
      }
      .dc-input-label {
        font-size: 11px;
        font-weight: 600;
        color: #94a3b8;
      }
      .dc-status-pill {
        font-size: 10px;
        font-weight: 600;
        padding: 2px 7px;
        border-radius: 999px;
        background: rgba(51, 65, 85, 0.7);
        color: #94a3b8;
      }
      .dc-status-pill[data-state="valid"] {
        background: rgba(16, 185, 129, 0.18);
        color: #34d399;
      }
      .dc-status-pill[data-state="invalid"] {
        background: rgba(244, 63, 94, 0.18);
        color: #fb7185;
      }
      .dc-status-pill[data-state="loading"] {
        background: rgba(245, 158, 11, 0.18);
        color: #fbbf24;
      }
      .dc-input-wrap {
        position: relative;
        display: flex;
        align-items: center;
      }
      .dc-input {
        width: 100%;
        box-sizing: border-box;
        background: rgba(2, 6, 23, 0.65);
        border: 1px solid rgba(148, 163, 184, 0.22);
        border-radius: 10px;
        padding: 9px 11px;
        color: #f8fafc;
        font-size: 12px;
        outline: none;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
      }
      .dc-input::placeholder {
        color: #475569;
      }
      .dc-input:focus {
        border-color: #38bdf8;
        box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.15);
      }
      .dc-input-wrap[data-status="valid"] .dc-input {
        border-color: rgba(52, 211, 153, 0.6);
      }
      .dc-input-wrap[data-status="invalid"] .dc-input {
        border-color: rgba(251, 113, 133, 0.6);
      }
    `;
    document.head.appendChild(style);

    const root = document.createElement("div");
    root.id = "dcOverriderRoot";

    const card = document.createElement("div");
    card.id = "dcOverriderCard";
    card.className = "dc-hidden";

    const header = document.createElement("div");
    header.className = "dc-header";
    header.innerHTML = `
      <div class="dc-title-wrap">
        <span class="dc-logo-dot"></span>
        <span class="dc-title">Track Overrider</span>
      </div>
      <span class="dc-kbd">TAB</span>
    `;
    card.appendChild(header);

    const body = document.createElement("div");
    body.className = "dc-body";

    body.appendChild(
      createToggleRow("Override Pieces", "Replace track on save", jsonEditor.trackData.resetToggle, jsonEditor.trackData.toggle)
    );
    body.appendChild(
      createToggleRow("Balance Sums", "Match piece count & coords", jsonEditor.useFixData.reset, jsonEditor.useFixData.toggle)
    );
    body.appendChild(
      createToggleRow("Force Public", "Publish track immediately", jsonEditor.public.reset, jsonEditor.public.toggle)
    );
    body.appendChild(
      createToggleRow("Force New Track", "Save as a new track copy", jsonEditor.forceNew.reset, jsonEditor.forceNew.toggle)
    );

    const divider = document.createElement("div");
    divider.className = "dc-divider";
    body.appendChild(divider);

    const inputSection = document.createElement("div");
    inputSection.className = "dc-input-section";

    const inputHeader = document.createElement("div");
    inputHeader.className = "dc-input-header";

    const inputLabel = document.createElement("span");
    inputLabel.className = "dc-input-label";
    inputLabel.textContent = "Source Track";

    statusPillEl = document.createElement("span");
    statusPillEl.className = "dc-status-pill";
    statusPillEl.dataset.state = "idle";
    statusPillEl.textContent = "No track loaded";

    inputHeader.appendChild(inputLabel);
    inputHeader.appendChild(statusPillEl);

    const inputWrap = document.createElement("div");
    inputWrap.className = "dc-input-wrap";
    inputWrap.dataset.status = "empty";

    const input = document.createElement("input");
    input.className = "dc-input";
    input.type = "text";
    input.placeholder = "Paste DashCraft link or JSON...";

    inputWrap.appendChild(input);
    inputSection.appendChild(inputHeader);
    inputSection.appendChild(inputWrap);
    body.appendChild(inputSection);

    jsonEditor.trackData.resetInput(input, inputWrap);
    input.addEventListener("input", () => jsonEditor.trackData.update(input, inputWrap));

    card.appendChild(body);
    root.appendChild(card);
    document.body.appendChild(root);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initModUI);
  } else {
    initModUI();
  }

// ==========================================
  // 3. FETCH & XHR SAVE INTERCEPTORS
  // ==========================================
  function rewriteAsNewTrackUrl(url) {
    return url.replace(/(api\.dashcraft\.io\/(?:tracks|trackv2))\/(?:update\/)?[0-9a-f]{24}/i, "$1");
  }

  window.fetch = async (input, options = {}) => {
    const url = typeof input === "string" ? input : input?.url || "";
    const method = (options.method || (input instanceof Request ? input.method : "GET")).toUpperCase();

    if ((method === "POST" || method === "PUT" || method === "PATCH") && isRemakeTrackSaveUrl(url)) {
      const isForceNew = jsonEditor.forceNew.value;
      if (isForceNew) {
        jsonEditor.forceNew.toggle();
      }

      if (hasActiveOverride() || isForceNew) {
        try {
          let body = options.body;
          if (!body && input instanceof Request) {
            body = await input.clone().text();
          }

          if (typeof body === "string") {
            let json = JSON.parse(body);
            if (json && Array.isArray(json.trackPieces)) {
              if (hasActiveOverride()) {
                json = applyEditorOverrides(json);
              }

              let targetUrl = url;
              let targetMethod = method;

              if (isForceNew) {
                delete json._id;
                targetUrl = rewriteAsNewTrackUrl(url);
                targetMethod = "POST";
                updateStatusBadge("Created new track!", "valid");
                console.log("[DashCraft Overrider] Forced new track creation via POST:", targetUrl);
              } else {
                updateStatusBadge("Saved override!", "valid");
                console.log("[DashCraft Overrider] Overrode fetch save payload!");
              }

              const newBody = JSON.stringify(json);
              if (input instanceof Request) {
                input = new Request(targetUrl, {
                  method: targetMethod,
                  headers: input.headers,
                  body: newBody,
                  mode: input.mode,
                  credentials: input.credentials,
                  cache: input.cache,
                  redirect: input.redirect,
                  referrer: input.referrer,
                  integrity: input.integrity
                });
              } else {
                input = targetUrl;
                options = { ...options, method: targetMethod, body: newBody };
              }
            }
          }
        } catch (err) {
          console.warn("[DashCraft Overrider] Fetch override failed:", err);
        }
      }
    }

    const response = await realFetch(input, options);

    if (/cdn\.dashcraft\.io\/v2\/prod\/track\/[0-9a-f]{24}\.json/i.test(url)) {
      response
        .clone()
        .json()
        .then((data) => window.postMessage({ type: "DASH_TRACK_DATA", data }, "*"))
        .catch(() => {});
    }

    return response;
  };

  XMLHttpRequest.prototype.open = function (method, url) {
    this._dcMethod = (method || "GET").toUpperCase();
    this._dcUrl = typeof url === "string" ? url : String(url || "");

    const isMutating = this._dcMethod === "POST" || this._dcMethod === "PUT" || this._dcMethod === "PATCH";
    if (isMutating && isRemakeTrackSaveUrl(this._dcUrl) && jsonEditor.forceNew.value) {
      this._dcForceNew = true;
      jsonEditor.forceNew.toggle();
      arguments[0] = "POST";
      arguments[1] = rewriteAsNewTrackUrl(this._dcUrl);
    } else {
      this._dcForceNew = false;
    }

    return realXhrOpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function (body) {
    const isMutating = this._dcMethod === "POST" || this._dcMethod === "PUT" || this._dcMethod === "PATCH";
    if (isMutating && isRemakeTrackSaveUrl(this._dcUrl) && (hasActiveOverride() || this._dcForceNew)) {
      if (typeof body === "string") {
        try {
          let json = JSON.parse(body);
          if (json && Array.isArray(json.trackPieces)) {
            if (hasActiveOverride()) {
              json = applyEditorOverrides(json);
            }
            if (this._dcForceNew) {
              delete json._id;
              updateStatusBadge("Created new track!", "valid");
              console.log("[DashCraft Overrider] Forced new track creation via XHR POST!");
            } else {
              updateStatusBadge("Saved override!", "valid");
              console.log("[DashCraft Overrider] Overrode XHR save payload!");
            }
            body = JSON.stringify(json);
          }
        } catch (err) {
          console.warn("[DashCraft Overrider] XHR override failed:", err);
        }
      }
    }
    return realXhrSend.call(this, body);
  };
})();
