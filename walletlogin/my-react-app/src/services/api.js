// Minimal REST client for Guardian backend (FastAPI)

const DEFAULT_BASE_URL = "http://127.0.0.1:8000";

export function getApiBaseUrl() {
  return (import.meta?.env?.VITE_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
}

async function request(path, { method = "GET", body, signal } = {}) {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${path.startsWith("/") ? "" : "/"}${path}`;

  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });

  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await res.json().catch(() => null) : await res.text().catch(() => "");

  if (!res.ok) {
    const message =
      (payload && typeof payload === "object" && (payload.detail || payload.message)) ||
      (typeof payload === "string" && payload) ||
      `Request failed: ${res.status}`;
    const error = new Error(message);
    error.status = res.status;
    error.payload = payload;
    throw error;
  }

  return payload;
}

export function getStatus({ signal } = {}) {
  return request("/status", { signal });
}

export function getLogs({ limit = 50, signal } = {}) {
  const params = new URLSearchParams();
  if (limit != null) params.set("limit", String(limit));
  return request(`/logs?${params.toString()}`, { signal });
}

export function postAnalyze({ code, signal } = {}) {
  return request("/analyze", { method: "POST", body: { code }, signal });
}

export function postPause({ reason, signal } = {}) {
  return request("/pause", { method: "POST", body: { reason }, signal });
}

export function postGeneratePatch({ code, context, model = "openai/gpt-4o-mini", signal } = {}) {
  return request("/generate-patch", { method: "POST", body: { code, context, model }, signal });
}

// ============================================================================
// CONTRACT REGISTRATION ENDPOINTS
// ============================================================================

/**
 * Get the Guardian Angel backend wallet address.
 * Users must grant PAUSER_ROLE to this address.
 */
export function getGuardianWallet({ signal } = {}) {
  return request("/contracts/guardian-wallet", { signal });
}

/**
 * Register a new contract for monitoring.
 * @param {string} address - Contract address
 * @param {number} chainId - Chain ID
 * @param {string} ownerAddress - Wallet registering the contract
 * @param {string} [name] - Friendly name
 */
export function registerContract({ address, chainId, ownerAddress, name, signal } = {}) {
  return request("/contracts/register", {
    method: "POST",
    body: { address, chain_id: chainId, owner_address: ownerAddress, name },
    signal,
  });
}

/**
 * Activate a contract after permission has been granted.
 * @param {number} contractId - Contract registry ID
 */
export function activateContract({ contractId, signal } = {}) {
  return request(`/contracts/${contractId}/activate`, { method: "POST", signal });
}

/**
 * Get details of a registered contract.
 * @param {number} contractId - Contract registry ID
 */
export function getContract({ contractId, signal } = {}) {
  return request(`/contracts/${contractId}`, { signal });
}

/**
 * Get all contracts registered by a wallet.
 * @param {string} ownerAddress - Wallet address
 */
export function getContractsByOwner({ ownerAddress, signal } = {}) {
  return request(`/contracts/by-owner/${ownerAddress}`, { signal });
}

/**
 * Revoke Guardian Angel permission (mark contract as revoked).
 * @param {number} contractId - Contract registry ID
 */
export function revokeContract({ contractId, signal } = {}) {
  return request(`/contracts/${contractId}/revoke`, { method: "POST", signal });
}

/**
 * Delete a contract from the registry.
 * @param {number} contractId - Contract registry ID
 */
export function deleteContract({ contractId, signal } = {}) {
  return request(`/contracts/${contractId}`, { method: "DELETE", signal });
}

/**
 * Get all monitored contracts with their current status.
 */
export function getMonitoredContracts({ signal } = {}) {
  return request("/contracts/monitored", { signal });
}

/**
 * Chat with Guardian Angel AI.
 * @param {string} message - User message
 * @param {string} [context] - Additional context
 */
export function postChat({ message, context, signal } = {}) {
  return request("/chat", { method: "POST", body: { message, context }, signal });
}

/**
 * Pause a specific contract by address.
 * @param {string} contractAddress - Contract address to pause
 * @param {string} [reason] - Reason for pausing
 */
export function pauseContract({ contractAddress, reason, signal } = {}) {
  return request(`/contracts/${contractAddress}/pause`, { method: "POST", body: { reason }, signal });
}

/**
 * Unpause a specific contract by address.
 * @param {string} contractAddress - Contract address to unpause
 */
export function unpauseContract({ contractAddress, signal } = {}) {
  return request(`/contracts/${contractAddress}/unpause`, { method: "POST", signal });
}

