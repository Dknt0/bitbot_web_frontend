// UI helpers for Bitbot Web Console

(function () {
  const qs = (sel) => document.querySelector(sel);

  const UI = {
    deviceConfig: null, // { deviceHeaders, extraHeaders }
    deviceValues: { devices: {}, extra: {} },
    activeDeviceKey: null,

    initThemeToggle() {
      const btn = qs("#theme-toggle");
      if (!btn) return;

      const applyTheme = (mode) => {
        if (mode === "light") {
          document.body.classList.add("light-theme");
          btn.innerHTML = '<i class="fas fa-sun"></i>';
        } else {
          document.body.classList.remove("light-theme");
          btn.innerHTML = '<i class="fas fa-moon"></i>';
        }
      };

      let current = "dark";
      applyTheme(current);

      btn.addEventListener("click", () => {
        current = current === "dark" ? "light" : "dark";
        applyTheme(current);
      });
    },

    initRawDataToggle() {
      const panel = qs(".raw-data-panel");
      const header = qs("#raw-data-toggle");
      if (!panel || !header) return;
      header.addEventListener("click", () => {
        panel.classList.toggle("collapsed");
      });
    },

    setConnectionStatus(status, infoText) {
      const indicator = qs("#status-indicator .status-dot");
      const textEl = qs("#status-indicator .status-text");
      const footerInfo = qs("#connection-info");
      if (!indicator || !textEl) return;

      indicator.classList.remove("disconnected", "connecting", "connected");
      if (status === "connected") {
        indicator.classList.add("connected");
        textEl.textContent = "Connected";
      } else if (status === "connecting") {
        indicator.classList.add("connecting");
        textEl.textContent = "Connecting";
      } else {
        indicator.classList.add("disconnected");
        textEl.textContent = "Disconnected";
      }

      if (footerInfo && infoText) {
        footerInfo.textContent = infoText;
      }
    },

    updateConnectButton(connected, connecting) {
      const btn = qs("#connect-btn");
      if (!btn) return;
      if (connecting) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i><span>Connecting...</span>';
        return;
      }
      btn.disabled = false;
      if (connected) {
        btn.innerHTML = '<i class="fas fa-unlink"></i><span>Disconnect</span>';
      } else {
        btn.innerHTML = '<i class="fas fa-link"></i><span>Connect</span>';
      }
    },

    /* Robot state & kernel */
    updateRobotState(label) {
      const el = qs("#current-state");
      const icon = qs("#state-icon i");
      if (el) el.textContent = label;
      if (icon) {
        if (label.toLowerCase().includes("error") || label.toLowerCase().includes("fault")) {
          icon.className = "fas fa-triangle-exclamation";
          icon.style.color = "var(--danger)";
        } else if (label.toLowerCase().includes("idle")) {
          icon.className = "fas fa-circle-notch";
          icon.style.color = "var(--accent)";
        } else if (label.toLowerCase().includes("power")) {
          icon.className = "fas fa-bolt";
          icon.style.color = "var(--accent-strong)";
        } else {
          icon.className = "fas fa-power-off";
          icon.style.color = "";
        }
      }
    },

    updateKernelStats(stats) {
      const { periodCount, periodTime, processTime, kernelTime, cpuUsage } = stats;
      const setText = (id, val, digits) => {
        const el = qs("#" + id);
        if (!el) return;
        if (typeof val === "number" && isFinite(val)) {
          el.textContent = digits != null ? val.toFixed(digits) : String(val);
        } else {
          el.textContent = "0";
        }
      };

      setText("period-count", periodCount);
      setText("period-time", periodTime, 3);
      setText("process-time", processTime, 3);
      setText("kernel-time", kernelTime, 3);

      const pct = typeof cpuUsage === "number" && isFinite(cpuUsage) ? cpuUsage : 0;
      const pctClamped = Math.max(0, Math.min(100, pct));
      const bar = qs("#cpu-usage-bar");
      const text = qs("#cpu-usage-text");
      if (bar) bar.style.width = pctClamped + "%";
      if (text) text.textContent = pctClamped.toFixed(1) + "%";
    },

    /* Events */
    buildEventsGrid(controls, handlers) {
      const grid = qs("#events-grid");
      if (!grid) return;
      grid.innerHTML = "";

      if (!Array.isArray(controls) || !controls.length) {
        const ph = document.createElement("div");
        ph.className = "events-placeholder";
        ph.innerHTML = '<i class="fas fa-plug"></i><p>No events available. Connect first.</p>';
        grid.appendChild(ph);
        return;
      }

      controls.forEach((control) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "event-btn";
        btn.innerHTML = `<i class="fas fa-bolt"></i><span>${control.event}</span>`;

        let isPressed = false;

        const down = (ev) => {
          ev.preventDefault();
          if (isPressed) return;
          isPressed = true;
          btn.classList.add("active");
          if (handlers && typeof handlers.onDown === "function") {
            handlers.onDown(control, 1);
          }
        };

        const up = (ev) => {
          ev.preventDefault();
          if (!isPressed) return;
          isPressed = false;
          btn.classList.remove("active");
          if (handlers && typeof handlers.onUp === "function") {
            handlers.onUp(control, 2);
          }
        };

        // Pointer events (modern browsers)
        btn.addEventListener("pointerdown", down);
        btn.addEventListener("pointerup", up);
        btn.addEventListener("pointerleave", up);
        btn.addEventListener("pointercancel", up);

        // Fallback mouse events
        btn.addEventListener("mousedown", down);
        btn.addEventListener("mouseup", up);
        btn.addEventListener("mouseleave", up);

        grid.appendChild(btn);
      });
    },


    addHistoryEntry(entry) {
      const list = qs("#history-list");
      if (!list) return;

      if (list.querySelector(".history-placeholder")) {
        list.innerHTML = "";
      }

      const row = document.createElement("div");
      row.className = "history-entry";
      row.innerHTML = `
        <div class="meta">
          <span class="time">${entry.time}</span>
          <span class="event-name">${entry.event}</span>
          <span class="direction">${entry.direction}</span>
        </div>
        <div class="value">${entry.value}</div>
      `;
      list.prepend(row);
    },

    clearHistory() {
      const list = qs("#history-list");
      if (!list) return;
      list.innerHTML = `
        <div class="history-placeholder">
          <i class="fas fa-clock"></i>
          <p>No events sent yet</p>
        </div>`;
    },

    /* Device info */
    buildDeviceTabs(deviceHeaders, extraHeaders) {
      this.deviceConfig = { deviceHeaders: deviceHeaders || [], extraHeaders: extraHeaders || [] };
      this.deviceValues = { devices: {}, extra: {} };

      const tabs = qs("#device-tabs");
      const content = qs("#device-content");
      if (!tabs || !content) return;

      tabs.innerHTML = "";
      content.innerHTML = "";

      const entries = [];
      (this.deviceConfig.deviceHeaders || []).forEach((dev) => {
        const key = `dev:${dev.deviceName}`;
        entries.push({ key, label: `${dev.deviceTypeName}: ${dev.deviceName}`, kind: "device", deviceName: dev.deviceName });
      });

      if ((this.deviceConfig.extraHeaders || []).length) {
        entries.push({ key: "extra", label: "Extra", kind: "extra" });
      }

      if (!entries.length) {
        const ph = document.createElement("div");
        ph.className = "device-placeholder";
        ph.innerHTML = '<i class="fas fa-plug"></i><p>Connect to load device information</p>';
        content.appendChild(ph);
        return;
      }

      const activate = (key) => {
        this.activeDeviceKey = key;
        Array.from(tabs.children).forEach((el) => {
          el.classList.toggle("active", el.dataset.key === key);
        });
        this.renderActiveDeviceContent();
      };

      entries.forEach((entry, idx) => {
        const tab = document.createElement("button");
        tab.type = "button";
        tab.className = "device-tab";
        tab.textContent = entry.label;
        tab.dataset.key = entry.key;
        tab.addEventListener("click", () => activate(entry.key));
        tabs.appendChild(tab);
        if (idx === 0) this.activeDeviceKey = entry.key;
      });

      this.renderActiveDeviceContent();
    },

    renderActiveDeviceContent() {
      const content = qs("#device-content");
      if (!content) return;
      content.innerHTML = "";

      if (!this.deviceConfig || !this.activeDeviceKey) {
        const ph = document.createElement("div");
        ph.className = "device-placeholder";
        ph.innerHTML = '<i class="fas fa-plug"></i><p>Connect to load device information</p>';
        content.appendChild(ph);
        return;
      }

      const table = document.createElement("table");
      table.className = "device-table";
      const thead = document.createElement("thead");
      const tbody = document.createElement("tbody");
      table.appendChild(thead);
      table.appendChild(tbody);

      const headRow = document.createElement("tr");
      headRow.innerHTML = "<th>Signal</th><th>Value</th>";
      thead.appendChild(headRow);

      if (this.activeDeviceKey === "extra") {
        const headers = this.deviceConfig.extraHeaders || [];
        const values = this.deviceValues.extra || {};
        headers.forEach((h) => {
          const tr = document.createElement("tr");
          const val = values[h];
          tr.innerHTML = `<td>${h}</td><td class="value">${this.formatValue(val)}</td>`;
          tbody.appendChild(tr);
        });
      } else if (this.activeDeviceKey.startsWith("dev:")) {
        const deviceName = this.activeDeviceKey.slice(4);
        const dev = (this.deviceConfig.deviceHeaders || []).find((d) => d.deviceName === deviceName);
        const values = (this.deviceValues.devices || {})[deviceName] || {};
        if (dev) {
          dev.sensorsName.forEach((h) => {
            const tr = document.createElement("tr");
            const val = values[h];
            tr.innerHTML = `<td>${h}</td><td class="value">${this.formatValue(val)}</td>`;
            tbody.appendChild(tr);
          });
        }
      }

      if (!tbody.children.length) {
        const ph = document.createElement("div");
        ph.className = "device-placeholder";
        ph.innerHTML = '<i class="fas fa-circle-info"></i><p>No data received yet</p>';
        content.appendChild(ph);
      } else {
        content.appendChild(table);
      }
    },

    updateDevices(deviceValues, extraValues) {
      this.deviceValues = {
        devices: deviceValues || {},
        extra: extraValues || {},
      };
      this.renderActiveDeviceContent();
    },

    formatValue(val) {
      if (val == null) return "—";
      if (typeof val === "number") {
        if (!isFinite(val)) return String(val);
        if (Math.abs(val) >= 1000 || Math.abs(val) < 0.001) {
          return val.toExponential(3);
        }
        return val.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
      }
      return String(val);
    },

    /* Raw data */
    updateRawData(text) {
      const el = qs("#raw-data-display");
      if (!el) return;
      el.textContent = text;
    },

    /* Toasts */
    showToast(message, type) {
      const container = qs("#toast-container");
      if (!container) return;
      const toast = document.createElement("div");
      toast.className = "toast" + (type ? " toast--" + type : "");
      const iconClass =
        type === "error" ? "fa-triangle-exclamation" : type === "success" ? "fa-circle-check" : "fa-circle-info";
      toast.innerHTML = `
        <i class="fas ${iconClass} toast-icon"></i>
        <div class="toast-message">${message}</div>
        <button class="toast-close" type="button"><i class="fas fa-xmark"></i></button>
      `;
      const close = () => {
        if (!toast.parentElement) return;
        toast.parentElement.removeChild(toast);
      };
      toast.querySelector(".toast-close").addEventListener("click", close);
      container.appendChild(toast);
      setTimeout(close, 5000);
    },

    /* Connection reset */
    resetDisconnectedUI() {
      this.setConnectionStatus("disconnected", "Not connected");
      this.updateRobotState("Disconnected");
      this.updateKernelStats({ periodCount: 0, periodTime: 0, processTime: 0, kernelTime: 0, cpuUsage: 0 });
      this.buildEventsGrid([], {});
      this.buildDeviceTabs([], []);
      this.clearHistory();
      this.updateRawData("{}");
      this.updateConnectButton(false, false);
      this.buildPlotChannelOptions([]);
      this.clearPlot();
    },

    /* Plot helpers */
    buildPlotChannelOptions(channels) {
      const select = qs("#plot-channel-select");
      if (!select) return;
      select.innerHTML = '<option value="">Select a signal...</option>';
      if (!Array.isArray(channels) || !channels.length) return;
      channels.forEach((ch) => {
        const opt = document.createElement("option");
        opt.value = ch.key;
        opt.textContent = ch.label;
        select.appendChild(opt);
      });
    },

    clearPlot() {
      const canvas = qs("#plot-canvas");
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);
      ctx.fillStyle = "#020617";
      ctx.fillRect(0, 0, rect.width, rect.height);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.4)";
      ctx.lineWidth = 1;
      // simple border
      ctx.strokeRect(0.5, 0.5, rect.width - 1, rect.height - 1);
    },

    drawPlot(points) {
      const canvas = qs("#plot-canvas");
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const w = rect.width;
      const h = rect.height;
      const paddingLeft = 32;
      const paddingRight = 8;
      const paddingTop = 12;
      const paddingBottom = 20;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#020617";
      ctx.fillRect(0, 0, w, h);

      if (!Array.isArray(points) || points.length < 2) {
        ctx.strokeStyle = "rgba(148, 163, 184, 0.4)";
        ctx.lineWidth = 1;
        ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
        return;
      }

      const xs = points.map((p) => p.t);
      const ys = points.map((p) => p.v);
      const tMin = Math.min.apply(null, xs);
      const tMax = Math.max.apply(null, xs);
      let vMin = Math.min.apply(null, ys);
      let vMax = Math.max.apply(null, ys);
      if (!isFinite(vMin) || !isFinite(vMax)) {
        vMin = -1;
        vMax = 1;
      }
      if (vMin === vMax) {
        const delta = Math.abs(vMin) || 1;
        vMin -= delta;
        vMax += delta;
      }

      const x0 = paddingLeft;
      const x1 = w - paddingRight;
      const y0 = paddingTop;
      const y1 = h - paddingBottom;

      // axes
      ctx.strokeStyle = "rgba(51, 65, 85, 0.9)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0, y1);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      // line
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      points.forEach((p, idx) => {
        const xt =
          tMax === tMin ? x0 : x0 + ((p.t - tMin) / (tMax - tMin)) * (x1 - x0);
        const yt = y1 - ((p.v - vMin) / (vMax - vMin)) * (y1 - y0);
        if (idx === 0) ctx.moveTo(xt, yt);
        else ctx.lineTo(xt, yt);
      });
      ctx.stroke();
    },
  };

  window.BitbotUI = UI;
})();


