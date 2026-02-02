import React from 'react'
import { Link } from 'react-router-dom'

export default function DocsPage() {
  const Pill = ({ children }) => (
    <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded-full border border-cyan-500/40 bg-cyan-500/10 text-cyan-100">
      {children}
    </span>
  )

  const SectionCard = ({ title, children }) => (
    <div className="p-6 rounded-xl border border-white/10 bg-white/5 shadow-lg space-y-3">
      <h3 className="text-lg font-semibold text-white">{title}</h3>
      <div className="text-sm text-gray-200 leading-relaxed space-y-2">{children}</div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#030b15] text-white">
      <div className="max-w-6xl mx-auto px-6 py-10 space-y-10">
        <header className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-cyan-300">Guardian Angel</p>
              <h1 className="text-4xl md:text-5xl font-bold text-white">Documentation</h1>
              <p className="text-gray-300 mt-2">AI Sentinel for smart contracts: detect, defend, and heal.</p>
            </div>
            <Link
              to="/"
              className="px-3 py-2 text-sm font-semibold rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 transition"
            >
              ← Back to App
            </Link>
          </div>
          <div className="flex flex-wrap gap-2 text-xs text-gray-300">
            <Pill>Frontend: React + wagmi</Pill>
            <Pill>Backend: FastAPI + OpenRouter</Pill>
            <Pill>Chain: Sepolia 11155111</Pill>
            <Pill>Vault: 0xBcD082EaB831DAB6e4Ab0023E9752902Ddf467ca</Pill>
          </div>
        </header>

        <SectionCard title="What this app does">
          <ul className="list-disc list-inside space-y-1 text-gray-200">
            <li>Monitors on-chain activity with anomaly detection (IsolationForest) and auto-pauses the vault on threats.</li>
            <li>Streams live events to the dashboard via WebSocket for real-time awareness.</li>
            <li>Uses OpenRouter for vulnerability analysis and AI-generated patch proposals.</li>
            <li>Enforces demo-mode safety: healing and upgrades require the contract to be paused first.</li>
          </ul>
        </SectionCard>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SectionCard title="Quickstart (dev)">
            <ol className="list-decimal list-inside space-y-1 text-gray-200">
              <li>Backend: set <code className="text-cyan-200">RPC_URL</code>, <code className="text-cyan-200">PRIVATE_KEY</code>, <code className="text-cyan-200">CONTRACT_ADDRESS</code>, <code className="text-cyan-200">CHAIN_ID=11155111</code>, <code className="text-cyan-200">OPENROUTER_API_KEY</code>.</li>
              <li>Frontend: set <code className="text-cyan-200">VITE_API_BASE_URL</code>, <code className="text-cyan-200">VITE_VAULT_ADDRESS</code>, <code className="text-cyan-200">VITE_VAULT_CHAIN_ID=11155111</code>.</li>
              <li>Install deps: <code className="text-cyan-200">npm install</code> in <code className="text-cyan-200">guardian_backend</code> and <code className="text-cyan-200">walletlogin/my-react-app</code>.</li>
              <li>Run backend: <code className="text-cyan-200">uvicorn main:app --reload --host 0.0.0.0 --port 8000</code>.</li>
              <li>Run frontend: <code className="text-cyan-200">npm run dev</code> in <code className="text-cyan-200">my-react-app</code>.</li>
            </ol>
          </SectionCard>

          <SectionCard title="Demo flow (happy path)">
            <ol className="list-decimal list-inside space-y-1 text-gray-200">
              <li>Trigger attack traffic → anomaly score crosses threshold (45) → auto-pause executes on-chain.</li>
              <li>Dashboard shows paused state and AI analysis logs in real time.</li>
              <li>With contract paused, click <em>Generate Security Patch</em> to get the AI fix proposal.</li>
              <li>Review patch, then unpause when safe; upgrades are blocked unless paused.</li>
            </ol>
          </SectionCard>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SectionCard title="Architecture overview">
            <ul className="list-disc list-inside space-y-1 text-gray-200">
              <li><span className="font-semibold">Frontend:</span> React + Vite, wagmi + Reown AppKit, real-time WebSocket feed, on-chain controls.</li>
              <li><span className="font-semibold">Backend:</span> FastAPI, IsolationForest detector, OpenRouter for analysis/patching, SQLite logging, config hot-reload.</li>
              <li><span className="font-semibold">Smart contracts:</span> SimpleVaultUpgradeable (pause/unpause, vulnerable withdraw), UUPS upgradeable, deployed on Sepolia.</li>
              <li><span className="font-semibold">Safety:</span> Demo-mode locks healing/upgrades until the contract is paused; threshold lowered for reliable detection.</li>
            </ul>
          </SectionCard>

          <SectionCard title="Key endpoints (FastAPI)">
            <ul className="list-disc list-inside space-y-1 text-gray-200">
              <li><code className="text-cyan-200">POST /detect</code> → anomaly score + auto-pause when over threshold.</li>
              <li><code className="text-cyan-200">POST /pause</code> → manual on-chain pause.</li>
              <li><code className="text-cyan-200">POST /analyze</code> → AI vulnerability report (OpenRouter).</li>
              <li><code className="text-cyan-200">POST /generate-patch</code> → AI patch (requires contract paused).</li>
              <li><code className="text-cyan-200">POST /upgrade</code> → Upgrade proxy (requires contract paused).</li>
              <li><code className="text-cyan-200">GET /status</code> → latest state + paused flag.</li>
              <li><code className="text-cyan-200">GET /logs</code> → recent events/feed.</li>
              <li><code className="text-cyan-200">WS /ws/live</code> → live dashboard stream.</li>
            </ul>
          </SectionCard>
        </div>

        <SectionCard title="Config & environment">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <p className="text-sm font-semibold text-white">Backend (.env)</p>
              <ul className="list-disc list-inside text-gray-200 text-sm space-y-1">
                <li>RPC_URL</li>
                <li>PRIVATE_KEY</li>
                <li>CONTRACT_ADDRESS</li>
                <li>CHAIN_ID (11155111)</li>
                <li>OPENROUTER_API_KEY</li>
              </ul>
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Frontend (.env)</p>
              <ul className="list-disc list-inside text-gray-200 text-sm space-y-1">
                <li>VITE_API_BASE_URL</li>
                <li>VITE_VAULT_ADDRESS</li>
                <li>VITE_VAULT_CHAIN_ID (11155111)</li>
              </ul>
            </div>
          </div>
          <p className="text-sm text-gray-300 mt-2">Threshold is configured at <code className="text-cyan-200">config/settings.json</code> (currently 45) and hot-reloads via the config manager.</p>
        </SectionCard>

        <SectionCard title="UI map">
          <ul className="list-disc list-inside space-y-1 text-gray-200">
            <li><span className="font-semibold">Home:</span> marketing hero, feature highlights, roadmap, and CTA to connect wallet.</li>
            <li><span className="font-semibold">Dashboard (connected):</span> live threat feed, AI analysis cards, on-chain vault controls (deposit/withdraw/pause/unpause), AI Healing panel (patch generation gated by paused state).</li>
            <li><span className="font-semibold">Docs:</span> this page — quickstart, architecture, endpoints, demo flow.</li>
          </ul>
        </SectionCard>
      </div>
    </div>
  )
}
