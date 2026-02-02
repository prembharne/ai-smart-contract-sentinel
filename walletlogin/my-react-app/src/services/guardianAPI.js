/**
 * Guardian Angel API Client
 *
 * Handles all communication with the FastAPI backend:
 * - REST endpoints (/detect, /analyze, /pause, /status, /logs)
 * - WebSocket live feed (/ws/live)
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8000/ws/live';

export const guardianAPI = {
  /**
   * Health check
   */
  async health() {
    try {
      const res = await fetch(`${API_BASE_URL}/`);
      return res.json();
    } catch (err) {
      console.error('Health check failed:', err);
      return null;
    }
  },

  /**
   * Get contract + system status
   */
  async getStatus() {
    try {
      const res = await fetch(`${API_BASE_URL}/status`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    } catch (err) {
      console.error('Failed to fetch status:', err);
      return {
        threshold: 70,
        settings: {},
        latest: { db_path: '', latest_anomaly: null, latest_event: null }
      };
    }
  },

  /**
   * Fetch recent logs from DB
   */
  async getLogs(limit = 50) {
    try {
      const res = await fetch(`${API_BASE_URL}/logs?limit=${limit}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    } catch (err) {
      console.error('Failed to fetch logs:', err);
      return { anomalies: [], events: [], analysis: [] };
    }
  },

  /**
   * Run anomaly detection on metrics
   * @param {number[]} metrics - Transaction metrics vector
   */
  async detect(metrics) {
    try {
      const res = await fetch(`${API_BASE_URL}/detect/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metrics })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    } catch (err) {
      console.error('Anomaly detection failed:', err);
      return null;
    }
  },

  /**
   * Analyze Solidity code for vulnerabilities
   * @param {string} code - Solidity snippet
   */
  async analyze(code) {
    try {
      const res = await fetch(`${API_BASE_URL}/analyze/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    } catch (err) {
      console.error('Code analysis failed:', err);
      return null;
    }
  },

  /**
   * Manually pause the contract
   */
  async pause() {
    try {
      const res = await fetch(`${API_BASE_URL}/pause/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    } catch (err) {
      console.error('Manual pause failed:', err);
      return null;
    }
  },

  /**
   * Generate a patched version of code
   * @param {string} code - Original code
   * @param {string} context - Vulnerability context
   */
  async generatePatch(code, context) {
    try {
      const res = await fetch(`${API_BASE_URL}/generate-patch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, context })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    } catch (err) {
      console.error('Patch generation failed:', err);
      return null;
    }
  },

  /**
   * Upgrade contract implementation
   * @param {object} data - { new_implementation?, bytecode? }
   */
  async upgrade(data) {
    try {
      const res = await fetch(`${API_BASE_URL}/upgrade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    } catch (err) {
      console.error('Upgrade failed:', err);
      return null;
    }
  }
};

/**
 * WebSocket Live Feed Manager
 *
 * Manages connection to /ws/live and broadcasts events to listeners
 */
class WebSocketManager {
  constructor() {
    this.ws = null;
    this.listeners = new Set();
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 1000;
  }

  /**
   * Connect to the WebSocket feed
   */
  connect() {
    if (this.ws) return Promise.resolve();

    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(WS_URL);

        this.ws.onopen = () => {
          console.log('[WS] Connected to Guardian live feed');
          this.reconnectAttempts = 0;
          resolve();
        };

        this.ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            console.log('[WS] Message:', data.type, data);
            this.broadcast(data);
          } catch (err) {
            console.error('[WS] Failed to parse message:', err);
          }
        };

        this.ws.onerror = (event) => {
          console.error('[WS] Error:', event);
          reject(event);
        };

        this.ws.onclose = () => {
          console.log('[WS] Disconnected');
          this.ws = null;
          this.attemptReconnect();
        };
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * Disconnect from WebSocket
   */
  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  /**
   * Subscribe to live updates
   * @param {Function} callback - Receives { type, event, anomaly, receipt, ... }
   */
  subscribe(callback) {
    if (typeof callback === 'function') {
      this.listeners.add(callback);
    }
    return () => this.listeners.delete(callback);
  }

  /**
   * Broadcast update to all listeners
   */
  broadcast(data) {
    this.listeners.forEach(cb => {
      try {
        cb(data);
      } catch (err) {
        console.error('[WS] Callback error:', err);
      }
    });
  }

  /**
   * Auto-reconnect with exponential backoff
   */
  attemptReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.warn('[WS] Max reconnection attempts reached');
      return;
    }

    this.reconnectAttempts += 1;
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);

    console.log(`[WS] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);
    setTimeout(() => {
      this.connect().catch((err) => {
        console.error('[WS] Reconnection failed:', err);
      });
    }, delay);
  }

  /**
   * Check connection status
   */
  isConnected() {
    return this.ws && this.ws.readyState === WebSocket.OPEN;
  }
}

export const wsManager = new WebSocketManager();

/**
 * Initialize the Guardian API connection
 * Checks health and connects WebSocket
 */
export async function initializeGuardian() {
  try {
    const health = await guardianAPI.health();
    console.log('Guardian backend health:', health);

    // Try to connect WebSocket (non-blocking)
    wsManager.connect().catch(err => {
      console.warn('WebSocket connection deferred:', err);
    });

    return true;
  } catch (err) {
    console.error('Guardian initialization failed:', err);
    return false;
  }
}
