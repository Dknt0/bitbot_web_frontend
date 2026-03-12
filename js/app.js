// Application glue for Bitbot Web Console

(function () {
  const Api = window.BitbotApi;
  const UI = window.BitbotUI;
  const WSClient = window.BitbotWebSocketClient;

  const App = {
    state: {
      connected: false,
      host: "localhost",
      port: 8080,
      stateMap: new Map(),
      headers: null,
      controls: [],
      wsClient: null,
      plotBuffer: [], // { t: timestamp_ms, v: number }
      plotKey: null,
    },


    init() {
      UI.initThemeToggle();
      UI.initRawDataToggle();
      UI.resetDisconnectedUI();

      const hostInput = document.querySelector("#host-input");
      const portInput = document.querySelector("#port-input");
      if (hostInput) this.state.host = hostInput.value || this.state.host;
      if (portInput) this.state.port = Number(portInput.value) || this.state.port;

      const connectBtn = document.querySelector("#connect-btn");
      if (connectBtn) {
        connectBtn.addEventListener("click", () => {
          if (!this.state.connected) {
            this.connect();
          } else {
            this.disconnect();
          }
        });
      }

      const clearHistoryBtn = document.querySelector("#clear-history-btn");
      if (clearHistoryBtn) {
        clearHistoryBtn.addEventListener("click", () => UI.clearHistory());
      }

      const plotClearBtn = document.querySelector("#plot-clear-btn");
      if (plotClearBtn) {
        plotClearBtn.addEventListener("click", () => {
          this.state.plotBuffer = [];
          UI.clearPlot();
        });
      }
    },



    async connect() {
      const hostInput = document.querySelector("#host-input");
      const portInput = document.querySelector("#port-input");
      const host = (hostInput && hostInput.value.trim()) || this.state.host;
      const port = portInput && portInput.value ? Number(portInput.value) : this.state.port;

      this.state.host = host;
      this.state.port = port;

      UI.setConnectionStatus("connecting", `Connecting to ${host}:${port}...`);
      UI.updateConnectButton(false, true);

      try {
        const [stateMap, controls, headers] = await Promise.all([
          Api.getStateList(host, port),
          Api.getControlList(host, port),
          Api.getHeaders(host, port),
        ]);

        this.state.stateMap = stateMap;
        this.state.controls = controls;
        this.state.headers = headers;
        this.state.plotBuffer = [];
        this.state.plotKey = null;

        UI.buildEventsGrid(controls, {
          onDown: (control, value) => this.sendEvent(control, value, "down"),
          onUp: (control, value) => this.sendEvent(control, value, "up"),
        });
        UI.buildDeviceTabs(headers.deviceHeaders, headers.extraHeaders);

        // Build plot channel options from headers: kernel + device + extra
        const channels = [];
        headers.kernelHeaders.forEach((name, idx) => {
          channels.push({ key: `kernel:${idx}`, label: `kernel.${name}` });
        });
        headers.deviceHeaders.forEach((dev, di) => {
          dev.sensorsName.forEach((name, si) => {
            channels.push({ key: `dev:${di}:${si}`, label: `${dev.deviceTypeName}/${dev.deviceName}.${name}` });
          });
        });
        headers.extraHeaders.forEach((name, idx) => {
          channels.push({ key: `extra:${idx}`, label: `extra.${name}` });
        });
        UI.buildPlotChannelOptions(channels);

        const select = document.querySelector("#plot-channel-select");
        if (select) {
          select.addEventListener("change", () => {
            this.state.plotKey = select.value || null;
            this.state.plotBuffer = [];
            UI.clearPlot();
          });
        }

        this.openWebSocket();
      } catch (e) {
        console.error(e);
        UI.showToast(e.message || "Failed to connect", "error");
        UI.resetDisconnectedUI();
      }
    },


    openWebSocket() {
      const { host, port } = this.state;
      const url = `ws://${host}:${port}/console`;

      if (this.state.wsClient) {
        try {
          this.state.wsClient.disconnect();
        } catch (_) {}
      }

      const client = new WSClient(url, {
        onOpen: () => {
          this.state.connected = true;
          UI.setConnectionStatus("connected", `Connected to ${host}:${port}`);
          UI.updateConnectButton(true, false);
        },
        onClose: () => {
          this.state.connected = false;
          UI.resetDisconnectedUI();
        },
        onError: (err) => {
          console.error("WebSocket error", err);
          if (!this.state.connected) {
            UI.showToast("WebSocket connection failed", "error");
          }
        },
        onMessage: (data) => {
          this.handleWebSocketMessage(data);
        },
      });

      this.state.wsClient = client;
      client.connect();
    },

    disconnect() {
      if (this.state.wsClient) {
        try {
          this.state.wsClient.disconnect();
        } catch (_) {}
      }
      this.state.connected = false;
      UI.resetDisconnectedUI();
    },

    sendEvent(control, value, direction) {
      if (!this.state.connected || !this.state.wsClient) return;
      if (!control || typeof control.event !== "string") return;

      this.state.wsClient.sendEvents([{ name: control.event, value }]);

      const now = new Date();
      const timeStr = now.toISOString().split("T")[1].replace("Z", "").slice(0, 8);
      UI.addHistoryEntry({
        time: timeStr,
        event: control.event,
        value,
        direction,
      });
    },

    handleWebSocketMessage(raw) {
      try {
        const text = typeof raw === "string" ? raw : this.arrayBufferToString(raw);
        if (!text) return;
        UI.updateRawData(text);

        const parsed = this.parseMonitorMessage(text);
        if (!parsed) return;

        const stateName = this.state.stateMap.get(parsed.stateId) ?? `Unknown State ${parsed.stateId}`;
        UI.updateRobotState(stateName);
        UI.updateKernelStats(parsed.kernel);
        UI.updateDevices(parsed.devices, parsed.extra);

        // Update plot buffer if a channel is selected
        const key = this.state.plotKey;
        if (key) {
          const now = Date.now();
          let value = null;
          if (key.startsWith("kernel:")) {
            const idx = parseInt(key.split(":")[1], 10);
            const names = this.state.headers.kernelHeaders || [];
            if (idx >= 0 && idx < names.length) {
              const name = names[idx];
              value = parsed.kernel[name];
            }
          } else if (key.startsWith("dev:")) {
            const parts = key.split(":");
            const di = parseInt(parts[1], 10);
            const si = parseInt(parts[2], 10);
            const devHeaders = this.state.headers.deviceHeaders || [];
            if (di >= 0 && di < devHeaders.length) {
              const dev = devHeaders[di];
              const deviceValues = parsed.devices[dev.deviceName] || {};
              if (si >= 0 && si < dev.sensorsName.length) {
                const sensorName = dev.sensorsName[si];
                value = deviceValues[sensorName];
              }
            }
          } else if (key.startsWith("extra:")) {
            const idx = parseInt(key.split(":")[1], 10);
            const names = this.state.headers.extraHeaders || [];
            if (idx >= 0 && idx < names.length) {
              const name = names[idx];
              value = parsed.extra[name];
            }
          }

          if (typeof value === "number" && isFinite(value)) {
            this.state.plotBuffer.push({ t: now, v: value });
            const horizonMs = 10000; // show last 10 seconds
            const cutoff = now - horizonMs;
            this.state.plotBuffer = this.state.plotBuffer.filter((p) => p.t >= cutoff);
            UI.drawPlot(this.state.plotBuffer);
          }
        }
      } catch (e) {
        console.error("Failed to handle WebSocket message", e);
      }
    },


    arrayBufferToString(buf) {
      if (!(buf instanceof ArrayBuffer)) return "";
      try {
        const decoder = new TextDecoder();
        return decoder.decode(buf);
      } catch (_) {
        return "";
      }
    },

    parseMonitorMessage(text) {
      const headers = this.state.headers;
      if (!headers || !Array.isArray(headers.allHeaders)) return null;

      let root;
      try {
        root = JSON.parse(text);
      } catch (_) {
        return null;
      }

      if (!root || root.type !== "monitor_data" || typeof root.data !== "string") {
        return null;
      }

      let payload;
      try {
        payload = JSON.parse(root.data);
      } catch (_) {
        return null;
      }

      if (!payload || !Array.isArray(payload.data)) return null;
      const arr = payload.data;

      const expectedLen =
        1 + // state id
        4 + // kernel stats
        headers.deviceHeaders.reduce((sum, d) => sum + d.sensorsName.length, 0) +
        headers.extraHeaders.length;

      if (arr.length !== expectedLen) {
        console.warn("PDO data length mismatch", arr.length, "!=", expectedLen);
        return null;
      }

      let idx = 0;
      const stateId = arr[idx++];
      const kernel = {
        periodCount: arr[idx++],
        periodTime: arr[idx++],
        processTime: arr[idx++],
        kernelTime: arr[idx++],
      };

      let cpuUsage = 0;
      if (typeof kernel.periodTime === "number" && kernel.periodTime !== 0) {
        cpuUsage = (Number(kernel.processTime) / Number(kernel.periodTime)) * 100;
      }
      kernel.cpuUsage = cpuUsage;

      const devices = {};
      headers.deviceHeaders.forEach((dev) => {
        const values = {};
        dev.sensorsName.forEach((name) => {
          values[name] = arr[idx++];
        });
        devices[dev.deviceName] = values;
      });

      const extra = {};
      headers.extraHeaders.forEach((name) => {
        extra[name] = arr[idx++];
      });

      return { stateId, kernel, devices, extra };
    },
  };

  window.BitbotApp = App;

  window.addEventListener("DOMContentLoaded", () => {
    App.init();
  });
})();
