// WebSocket client for Bitbot PDO data and events

(function () {
  class BitbotWebSocketClient {
    constructor(url, options) {
      this.url = url;
      this.ws = null;
      this.requestTimer = null;
      this.onOpen = options && options.onOpen;
      this.onClose = options && options.onClose;
      this.onError = options && options.onError;
      this.onMessage = options && options.onMessage;
    }

    connect() {
      if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
        return;
      }

      try {
        const ws = new WebSocket(this.url);
        ws.binaryType = "arraybuffer";
        this.ws = ws;

        ws.onopen = () => {
          // Start periodic data requests at ~10 Hz, matching native client
          this.requestTimer = setInterval(() => {
            this.sendRequestData();
          }, 100);
          if (typeof this.onOpen === "function") this.onOpen();
        };

        ws.onclose = (ev) => {
          if (this.requestTimer) {
            clearInterval(this.requestTimer);
            this.requestTimer = null;
          }
          if (typeof this.onClose === "function") this.onClose(ev);
        };

        ws.onerror = (ev) => {
          if (typeof this.onError === "function") this.onError(ev);
        };

        ws.onmessage = (ev) => {
          const data = ev.data;
          if (typeof this.onMessage === "function") {
            this.onMessage(data);
          }
        };
      } catch (e) {
        if (typeof this.onError === "function") this.onError(e);
      }
    }

    disconnect() {
      if (this.requestTimer) {
        clearInterval(this.requestTimer);
        this.requestTimer = null;
      }
      if (this.ws) {
        try {
          this.ws.close();
        } catch (_) {}
      }
      this.ws = null;
    }

    isOpen() {
      return this.ws && this.ws.readyState === WebSocket.OPEN;
    }

    sendRequestData() {
      if (!this.isOpen()) return;
      const payload = { type: "request_data", data: "" };
      try {
        this.ws.send(JSON.stringify(payload));
      } catch (_) {}
    }

    // events: array of { name: string, value: number }
    sendEvents(events) {
      if (!this.isOpen() || !Array.isArray(events) || !events.length) return;

      const inner = { events: events.map((e) => ({ name: e.name, value: e.value })) };
      const outer = {
        type: "events",
        data: JSON.stringify(inner), // match native client: nested JSON as string
      };
      const jsonText = JSON.stringify(outer);

      // Native client uses sendBinaryMessage; mimic by sending ArrayBuffer of UTF-8 bytes
      try {
        const encoder = new TextEncoder();
        const bytes = encoder.encode(jsonText);
        this.ws.send(bytes);
      } catch (_) {
        // Fallback to plain text if TextEncoder or binary send is unavailable
        try {
          this.ws.send(jsonText);
        } catch (_) {}
      }
    }
  }

  window.BitbotWebSocketClient = BitbotWebSocketClient;
})();
