// WebSocket client for backend live feed (/ws/live)

const DEFAULT_BASE_URL = "http://127.0.0.1:8000";

function getBaseUrl() {
  return (import.meta?.env?.VITE_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
}

function toWsUrl(baseUrl) {
  // http(s)://host -> ws(s)://host
  if (baseUrl.startsWith("https://")) return baseUrl.replace("https://", "wss://");
  if (baseUrl.startsWith("http://")) return baseUrl.replace("http://", "ws://");
  return baseUrl;
}

export function createLiveFeed({ onMessage, onStatusChange, reconnect = true } = {}) {
  let socket = null;
  let closedByUser = false;
  let retryTimer = null;
  let attempt = 0;

  const connect = () => {
    const wsBase = toWsUrl(getBaseUrl());
    const url = `${wsBase}/ws/live`;

    onStatusChange?.({ status: "connecting" });

    socket = new WebSocket(url);

    socket.onopen = () => {
      attempt = 0;
      onStatusChange?.({ status: "open" });
    };

    socket.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        onMessage?.(data);
      } catch {
        onMessage?.(ev.data);
      }
    };

    socket.onerror = () => {
      onStatusChange?.({ status: "error" });
    };

    socket.onclose = () => {
      onStatusChange?.({ status: "closed" });
      socket = null;

      if (!reconnect || closedByUser) return;

      const delay = Math.min(15000, 500 * Math.pow(2, attempt));
      attempt += 1;

      clearTimeout(retryTimer);
      retryTimer = setTimeout(connect, delay);
    };
  };

  const close = () => {
    closedByUser = true;
    clearTimeout(retryTimer);
    if (socket && socket.readyState <= 1) socket.close();
    socket = null;
  };

  connect();

  return { close };
}
