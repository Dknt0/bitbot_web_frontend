// HTTP API client for Bitbot backend
// Responsible for fetching state list, control list, and data headers.

(function () {
  const DEFAULT_TIMEOUT = 5000;

  function withTimeout(promise, ms, label) {
    let id;
    const timeout = new Promise((_, reject) => {
      id = setTimeout(() => reject(new Error(label + " request timed out")), ms);
    });
    return Promise.race([
      promise.finally(() => clearTimeout(id)),
      timeout,
    ]);
  }

  function baseUrl(host, port) {
    host = host.trim();
    if (host.startsWith("http://") || host.startsWith("https://")) {
      return host.replace(/\/$/, "");
    }
    return `http://${host}:${port}`;
  }

  async function fetchJson(url, label) {
    const res = await withTimeout(
      fetch(url, {
        headers: {
          "User-Agent": "Bitbot Web Console",
          "Accept": "application/json",
        },
      }),
      DEFAULT_TIMEOUT,
      label
    );

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`${label} failed (${res.status}): ${text}`);
    }

    try {
      return await res.json();
    } catch (e) {
      throw new Error(`${label} returned invalid JSON: ${e.message}`);
    }
  }

  async function getStateList(host, port) {
    const url = baseUrl(host, port) + "/monitor/stateslist";
    const data = await fetchJson(url, "Fetch state list");
    const map = new Map();
    if (data && Array.isArray(data.states)) {
      data.states.forEach((s) => {
        if (typeof s.id === "number" && typeof s.name === "string") {
          map.set(s.id, s.name);
        }
      });
    }
    return map;
  }

  async function getControlList(host, port) {
    const url = baseUrl(host, port) + "/setting/control/get";
    const data = await fetchJson(url, "Fetch control list");
    if (!Array.isArray(data)) return [];
    return data
      .filter((item) => typeof item.event === "string" && typeof item.kb_key === "string")
      .map((item) => ({ event: item.event, key: item.kb_key }));
  }

  async function getHeaders(host, port) {
    const url = baseUrl(host, port) + "/monitor/headers";
    const data = await fetchJson(url, "Fetch headers");
    if (!data || typeof data !== "object") {
      throw new Error("Headers response malformed");
    }

    const kernelHeaders = Array.isArray(data.kernel) ? data.kernel.slice() : [];

    const deviceHeaders = [];
    if (data.bus && Array.isArray(data.bus.devices)) {
      data.bus.devices.forEach((dev) => {
        if (!dev) return;
        const name = String(dev.name ?? "");
        const type = String(dev.type ?? "");
        const headers = Array.isArray(dev.headers)
          ? dev.headers.map((h) => String(h))
          : [];
        if (name && type && headers.length) {
          deviceHeaders.push({ deviceName: name, deviceTypeName: type, sensorsName: headers });
        }
      });
    }

    const extraHeaders = Array.isArray(data.extra) ? data.extra.map((h) => String(h)) : [];

    const allHeaders = [];
    kernelHeaders.forEach((h) => allHeaders.push(h));
    deviceHeaders.forEach((dev) => dev.sensorsName.forEach((h) => allHeaders.push(h)));
    extraHeaders.forEach((h) => allHeaders.push(h));

    return { kernelHeaders, deviceHeaders, extraHeaders, allHeaders };
  }

  window.BitbotApi = {
    baseUrl,
    getStateList,
    getControlList,
    getHeaders,
  };
})();
