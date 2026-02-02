import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import {
  useAccount,
  useDisconnect,
  useReadContract,
  useWriteContract,
  useWaitForTransactionReceipt,
} from 'wagmi';
import { formatEther, parseEther } from 'viem';
import { useAppKit } from '@reown/appkit/react';
import { getLogs, getStatus, postAnalyze, postGeneratePatch, getMonitoredContracts, postChat, pauseContract, unpauseContract } from '../services/api';
import { createLiveFeed } from '../services/liveFeed';
import vaultAbi from '../contracts/SimpleVaultUpgradeable.json';

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState('overview');
  const [expandedReport, setExpandedReport] = useState(null);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const { address } = useAccount();
  const { disconnect } = useDisconnect();
  const { open } = useAppKit();

  const [backendStatus, setBackendStatus] = useState(null);
  const [systemLogs, setSystemLogs] = useState([]);
  const [wsState, setWsState] = useState('connecting');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isPausing, setIsPausing] = useState(false);
  const [isUnpausing, setIsUnpausing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGeneratingPatch, setIsGeneratingPatch] = useState(false);
  const [patchResult, setPatchResult] = useState(null);
  const [depositAmount, setDepositAmount] = useState('0.01');
  const [withdrawAmount, setWithdrawAmount] = useState('0.005');
  const [txMessage, setTxMessage] = useState(null);
  const [preferences, setPreferences] = useState({
    theme: 'midnight',
    accent: 'cyber',
    motion: true,
    density: 'comfortable',
  });

  // Protected Contracts State
  const [monitoredContracts, setMonitoredContracts] = useState([]);
  const [loadingContracts, setLoadingContracts] = useState(false);

  // AI Chatbox State
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    { role: 'assistant', content: 'Hello! I\'m Guardian Angel AI. How can I help you secure your smart contracts today?' }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef(null);

  // Track per-contract pause/unpause actions to disable buttons during a request
  const [contractAction, setContractAction] = useState({ address: null, type: null });
  
  // Track the actual paused state of the target contract (local state updated after pause/unpause)
  const [targetContractPaused, setTargetContractPaused] = useState(false);

  const feedRef = useRef(null);

  const handleLogout = () => {
    disconnect();
    setShowUserMenu(false);
  };

  // Load monitored contracts
  const loadMonitoredContracts = async () => {
    setLoadingContracts(true);
    try {
      const data = await getMonitoredContracts();
      setMonitoredContracts(data.contracts || []);
    } catch (e) {
      console.error('Failed to load monitored contracts:', e);
    } finally {
      setLoadingContracts(false);
    }
  };

  // Handle AI Chat
  const handleSendChat = async () => {
    if (!chatInput.trim() || chatLoading) return;
    
    const userMessage = chatInput.trim();
    setChatInput('');
    setChatMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setChatLoading(true);
    
    try {
      const response = await postChat({ message: userMessage });
      setChatMessages(prev => [...prev, { role: 'assistant', content: response.response }]);
    } catch (e) {
      setChatMessages(prev => [...prev, { role: 'assistant', content: `Sorry, I encountered an error: ${e.message}` }]);
    } finally {
      setChatLoading(false);
    }
  };

  // Scroll chat to bottom on new messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  useEffect(() => {
    const abort = new AbortController();
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [status, logs] = await Promise.all([
          getStatus({ signal: abort.signal }),
          getLogs({ limit: 60, signal: abort.signal }),
        ]);
        if (cancelled) return;
        setBackendStatus(status);
        if (Array.isArray(logs)) {
          setSystemLogs(logs);
        }
        // Also load monitored contracts
        loadMonitoredContracts();
      } catch (e) {
        if (cancelled) return;
        setError(e?.message || 'Failed to load backend data');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
      abort.abort();
    };
  }, []);

  useEffect(() => {
    feedRef.current?.close?.();
    feedRef.current = createLiveFeed({
      onStatusChange: ({ status }) => setWsState(status),
      onMessage: (msg) => {
        if (!msg || typeof msg !== 'object') return;

        const ts = msg.ts || msg.time || msg.timestamp || new Date().toISOString();
        const level = (msg.level || msg.severity || 'INFO').toString().toUpperCase();
        const kind = msg.type || msg.event || 'event';
        const message =
          msg.message ||
          msg.summary ||
          (msg.data ? `${kind}: ${JSON.stringify(msg.data)}` : `${kind}`);

        const entry = {
          id: msg.id || `${Date.now()}_${Math.random().toString(16).slice(2)}`,
          timestamp: typeof ts === 'string' ? ts : new Date(ts).toISOString(),
          event: kind,
          action: level,
          txHash: msg.tx_hash || msg.txHash || msg.transactionHash || '—',
          message,
          raw: msg,
        };

        setSystemLogs((prev) => [entry, ...(Array.isArray(prev) ? prev : [])].slice(0, 200));

        if (msg.status && typeof msg.status === 'object') {
          setBackendStatus(msg.status);
        }
      },
    });

    return () => feedRef.current?.close?.();
  }, []);

  // Resolve which contract address to use for pause/unpause (same as vault operations)
  const getTargetContractAddress = () => {
    return import.meta.env.VITE_VAULT_ADDRESS || backendStatus?.contract_address || backendStatus?.vault || '';
  };

  const handlePause = async () => {
    const targetAddress = getTargetContractAddress();
    if (!targetAddress) {
      setError('No contract address configured');
      return;
    }
    setIsPausing(true);
    setError(null);
    try {
      await pauseContract({ contractAddress: targetAddress, reason: 'Manual pause from dashboard' });
      setTargetContractPaused(true);  // Update local state immediately
      refetchPaused?.();  // Also refetch from chain
      const status = await getStatus().catch(() => null);
      if (status) setBackendStatus(status);
    } catch (e) {
      setError(e?.message || 'Pause failed');
    } finally {
      setIsPausing(false);
    }
  };

  const handleDepositTx = async () => {
    setTxMessage(null);
    const value = safeParseAmount(depositAmount);
    if (!vaultAddress) return setTxMessage('Vault address missing');
    if (!value) return setTxMessage('Enter a valid amount > 0');
    try {
      await writeContract({
        address: vaultAddress,
        abi: vaultAbi,
        chainId: vaultChainId,
        functionName: 'deposit',
        value,
      });
      setTxMessage('Deposit submitted. Waiting for confirmation...');
    } catch (e) {
      setTxMessage(e?.shortMessage || e?.message || 'Deposit failed');
    }
  };

  const handleWithdrawTx = async () => {
    setTxMessage(null);
    const amount = safeParseAmount(withdrawAmount);
    if (!vaultAddress) return setTxMessage('Vault address missing');
    if (!amount) return setTxMessage('Enter a valid amount > 0');
    try {
      await writeContract({
        address: vaultAddress,
        abi: vaultAbi,
        chainId: vaultChainId,
        functionName: 'withdraw',
        args: [amount],
      });
      setTxMessage('Withdraw submitted. Waiting for confirmation...');
    } catch (e) {
      setTxMessage(e?.shortMessage || e?.message || 'Withdraw failed');
    }
  };

  const handlePauseOnChain = async () => {
    setTxMessage(null);
    if (!vaultAddress) return setTxMessage('Vault address missing');
    try {
      await writeContract({
        address: vaultAddress,
        abi: vaultAbi,
        chainId: vaultChainId,
        functionName: 'pause',
      });
      setTxMessage('Pause submitted. Waiting for confirmation...');
    } catch (e) {
      setTxMessage(e?.shortMessage || e?.message || 'Pause failed');
    }
  };

  const handleUnpauseOnChain = async () => {
    setTxMessage(null);
    if (!vaultAddress) return setTxMessage('Vault address missing');
    try {
      await writeContract({
        address: vaultAddress,
        abi: vaultAbi,
        chainId: vaultChainId,
        functionName: 'unpause',
      });
      setTxMessage('Unpause submitted. Waiting for confirmation...');
    } catch (e) {
      setTxMessage(e?.shortMessage || e?.message || 'Unpause failed');
    }
  };

  // Unpause via Guardian Angel backend API
  const handleUnpause = async () => {
    const targetAddress = getTargetContractAddress();
    if (!targetAddress) {
      setError('No contract address configured');
      return;
    }
    setIsUnpausing(true);
    setError(null);
    try {
      await unpauseContract({ contractAddress: targetAddress });
      setTargetContractPaused(false);  // Update local state immediately
      refetchPaused?.();  // Also refetch from chain
      // Refresh status after unpause
      const status = await getStatus();
      setBackendStatus(status);
    } catch (e) {
      setError(e?.message || 'Unpause failed');
    } finally {
      setIsUnpausing(false);
    }
  };

  const handleAnalyze = async () => {
    setIsAnalyzing(true);
    setError(null);
    try {
      await postAnalyze({ code: 'dashboard_manual_check' });
      const logs = await getLogs({ limit: 60 }).catch(() => null);
      if (Array.isArray(logs)) setSystemLogs(logs);
    } catch (e) {
      setError(e?.message || 'Analyze failed');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleGeneratePatch = async () => {
    setIsGeneratingPatch(true);
    setPatchResult(null);
    setError(null);
    try {
      // Use dummy code/context for demo - in production, this would reference the vulnerable contract
      const result = await postGeneratePatch({
        code: `// Vulnerable SimpleVault code
function vulnerableWithdraw(uint256 amount) external {
    require(balances[msg.sender] >= amount, "Insufficient");
    (bool ok, ) = msg.sender.call{value: amount}("");
    require(ok, "Failed");
    balances[msg.sender] -= amount;
}`,
        context: 'Reentrancy vulnerability detected. The balance is updated AFTER the external call, allowing attackers to re-enter and drain funds.',
      });
      setPatchResult(result);
    } catch (e) {
      // Check if it's the "must be paused" error
      if (e?.status === 403) {
        setError('⚠️ Contract must be PAUSED before generating a patch. Pause the contract first!');
      } else {
        setError(e?.message || 'Patch generation failed');
      }
    } finally {
      setIsGeneratingPatch(false);
    }
  };

  const getThreatColor = (score) => {
    if (score < 30) return 'text-green-400';
    if (score < 70) return 'text-yellow-400';
    return 'text-red-400';
  };

  const { writeContract, isPending: isWriting, data: pendingHash, error: writeError } = useWriteContract();

  const { isLoading: isConfirming, isSuccess: isConfirmed } = useWaitForTransactionReceipt({
    hash: pendingHash,
    query: { enabled: Boolean(pendingHash) },
  });

  useEffect(() => {
    if (writeError) {
      setTxMessage(writeError?.shortMessage || writeError?.message || 'Transaction failed');
    }
  }, [writeError]);

  const getStatusIcon = (status) => {
    if (status === 'safe') return '✅';
    if (status === 'suspicious') return '⚠️';
    return '🔴';
  };

  const safeParseAmount = (value) => {
    try {
      const parsed = parseEther(String(value || '0'));
      return parsed > 0n ? parsed : null;
    } catch (e) {
      console.error('Invalid amount', e);
      return null;
    }
  };

  const updatePref = (key, value) => {
    setPreferences((prev) => ({ ...prev, [key]: value }));
  };

  const systemStatusLabel =
    (backendStatus?.status || backendStatus?.state || 'unknown').toString();
  const listenerActive = wsState === 'open';
  const pausedState = backendStatus?.paused ?? backendStatus?.is_paused ?? null;

  const logsArray = Array.isArray(systemLogs) ? systemLogs : [];
  const feedItems = logsArray.slice(0, 6).map((log) => {
    const score = Number(log?.anomaly?.risk_score ?? log?.anomaly?.score ?? 0);
    const status = score < 30 ? 'safe' : score < 70 ? 'suspicious' : 'attack';
    return {
      id: log.id || log.txHash || log.tx_hash || Math.random().toString(16).slice(2),
      txHash: log.txHash || log.tx_hash || '—',
      function: log.event || log.action || 'event',
      threatScore: isFinite(score) ? score : 0,
      status,
      timestamp: log.timestamp || log.ts || 'now',
    };
  });

  const chartPoints = feedItems.length
    ? feedItems.map((item, i) => ({ x: i, score: item.threatScore, label: item.timestamp }))
    : [{ x: 0, score: 0, label: 'no data' }];

  const aiReports = logsArray
    .filter((log) => log.raw?.report || log.event === 'analysis' || log.type === 'analysis')
    .slice(0, 5);

  const insights = logsArray.slice(0, 4);

  const vaultAddress = import.meta.env.VITE_VAULT_ADDRESS || backendStatus?.contract_address || backendStatus?.vault || '';
  const vaultChainId = Number(import.meta.env.VITE_VAULT_CHAIN_ID || backendStatus?.chain_id || 11155111);

  const { data: contractBalanceRaw, refetch: refetchContractBalance } = useReadContract({
    address: vaultAddress || undefined,
    abi: vaultAbi,
    chainId: vaultChainId,
    functionName: 'getContractBalance',
    query: { enabled: Boolean(vaultAddress) },
  });

  const { data: userBalanceRaw, refetch: refetchUserBalance } = useReadContract({
    address: vaultAddress || undefined,
    abi: vaultAbi,
    chainId: vaultChainId,
    functionName: 'getBalance',
    args: [address],
    query: { enabled: Boolean(vaultAddress && address) },
  });

  const { data: pausedRaw, refetch: refetchPaused } = useReadContract({
    address: vaultAddress || undefined,
    abi: vaultAbi,
    chainId: vaultChainId,
    functionName: 'paused',
    query: { enabled: Boolean(vaultAddress) },
  });

  useEffect(() => {
    if (isConfirmed) {
      refetchContractBalance?.();
      refetchUserBalance?.();
      refetchPaused?.();
    }
  }, [isConfirmed, refetchContractBalance, refetchUserBalance, refetchPaused]);

  // Sync targetContractPaused with on-chain paused state when it changes
  useEffect(() => {
    if (pausedRaw !== undefined) {
      setTargetContractPaused(pausedRaw === true);
    }
  }, [pausedRaw]);

  const contractBalance = contractBalanceRaw ? Number(formatEther(contractBalanceRaw)).toFixed(4) : '0.0000';
  const userBalance = userBalanceRaw ? Number(formatEther(userBalanceRaw)).toFixed(4) : '0.0000';
  const pausedOnChain = pausedRaw === true;

  const isTxInFlight = isWriting || isConfirming;

  return (
    <div className="min-h-screen bg-[#030b15] text-white overflow-hidden relative">
      {/* Animated Background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-[120px] animate-pulse"></div>
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-magenta-500/10 rounded-full blur-[120px] animate-pulse" style={{ animationDelay: '1s' }}></div>
      </div>

      {/* Top Navbar */}
      <motion.nav 
        initial={{ y: -100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="sticky top-0 z-50 backdrop-blur-xl bg-[#030b15]/80 border-b border-cyan-500/20"
      >
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-gradient-to-br from-cyan-400 to-magenta-500 rounded-lg flex items-center justify-center">
              <span className="text-xl font-bold">🛡️</span>
            </div>
            <div>
              <h1 className="text-lg font-bold bg-gradient-to-r from-cyan-400 to-magenta-400 bg-clip-text text-transparent">
                Guardian Angel
              </h1>
              <p className="text-xs text-gray-400">AI Sentinel</p>
            </div>
          </div>

          {/* Backend Quick Actions */}
          <div className="hidden md:flex items-center gap-3">
            <div className="text-xs text-gray-400">
              <span className="text-gray-500">WS:</span>{' '}
              <span className={cn(wsState === 'open' ? 'text-emerald-400' : wsState === 'error' ? 'text-rose-300' : 'text-amber-300')}>
                {wsState}
              </span>
              {' '}|{' '}
              <span className="text-gray-500">API:</span>{' '}
              <span className={cn(error ? 'text-rose-300' : 'text-emerald-400')}>
                {error ? 'degraded' : 'ok'}
              </span>
            </div>
            <button
              onClick={handleUnpause}
              disabled={isUnpausing || !targetContractPaused}
              className={cn(
                'px-4 py-2 rounded-lg text-sm font-semibold border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 transition-all',
                (isUnpausing || !targetContractPaused) && 'opacity-60 cursor-not-allowed'
              )}
            >
              {isUnpausing ? 'Unpausing…' : 'Unpause'}
            </button>
            <button
              onClick={handlePause}
              disabled={isPausing || targetContractPaused}
              className={cn(
                'px-4 py-2 rounded-lg text-sm font-semibold border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 transition-all',
                (isPausing || targetContractPaused) && 'opacity-60 cursor-not-allowed'
              )}
            >
              {isPausing ? 'Pausing…' : 'Pause'}
            </button>
          </div>

          {/* Center Tabs */}
          <div className="hidden md:flex items-center space-x-1 bg-white/5 rounded-lg p-1">
            {['overview', 'monitor', 'reports', 'settings'].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={cn(
                  "px-6 py-2 rounded-md text-sm font-medium transition-all duration-300",
                  activeTab === tab 
                    ? "bg-gradient-to-r from-cyan-500/20 to-magenta-500/20 text-cyan-400 shadow-lg shadow-cyan-500/20" 
                    : "text-gray-400 hover:text-white"
                )}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>

          {/* User Avatar */}
          <div className="relative">
            <button 
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-400 to-magenta-500 flex items-center justify-center hover:scale-110 transition-transform"
            >
              <span className="text-sm font-bold">GA</span>
            </button>
            
            <AnimatePresence>
              {showUserMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="absolute right-0 mt-2 w-48 bg-[#0a1628]/95 backdrop-blur-xl border border-cyan-500/20 rounded-lg shadow-xl overflow-hidden"
                >
                  <Link 
                    to="/register"
                    className="block w-full px-4 py-3 text-left text-sm hover:bg-cyan-500/10 transition-colors"
                  >
                    🛡️ Register Contract
                  </Link>
                  <button 
                    onClick={() => open()}
                    className="w-full px-4 py-3 text-left text-sm hover:bg-cyan-500/10 transition-colors"
                  >
                    👤 Profile
                  </button>
                  <button 
                    onClick={handleLogout}
                    className="w-full px-4 py-3 text-left text-sm hover:bg-cyan-500/10 transition-colors"
                  >
                    🚪 Logout
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.nav>

      {/* Main Content */}
      <div className="relative z-10 max-w-7xl mx-auto px-6 py-12">
        {error && (
          <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-5 py-4 text-sm text-rose-100">
            <span className="font-semibold">Backend error:</span> {error}
          </div>
        )}
        
        {/* Hero Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mb-12 text-center"
        >
          <div className="relative inline-block">
            <h1 className="text-5xl md:text-7xl font-bold mb-4 bg-gradient-to-r from-cyan-400 via-blue-400 to-magenta-400 bg-clip-text text-transparent">
              Guardian Control Center
            </h1>
            <div className="absolute inset-0 blur-3xl bg-gradient-to-r from-cyan-500/30 to-magenta-500/30 -z-10 animate-pulse"></div>
          </div>
          <p className="text-xl text-gray-400 mt-4">AI-Powered Smart Contract Defense Dashboard</p>
          
          {/* Quick Action: Register Contract */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="mt-6"
          >
            <Link
              to="/register"
              className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 rounded-lg text-white font-semibold hover:shadow-lg hover:shadow-cyan-500/30 transition-all"
            >
              🛡️ Protect a New Contract
            </Link>
          </motion.div>
        </motion.div>

        {activeTab === 'overview' && (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
              {[
                { label: 'Wallet', value: address ? `${address.slice(0, 6)}…${address.slice(-4)}` : '—', icon: '👛', color: 'from-green-500/20 to-emerald-500/20', border: 'green-500' },
                { label: 'Listener', value: listenerActive == null ? 'Unknown' : listenerActive ? 'Running' : 'Stopped', icon: '🛰️', color: 'from-cyan-500/20 to-blue-500/20', border: 'cyan-500' },
                { label: 'System Status', value: pausedState == null ? systemStatusLabel : pausedState ? 'Paused' : 'Active', icon: '⚡', color: 'from-magenta-500/20 to-purple-500/20', border: 'magenta-500' }
              ].map((card, idx) => (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 + idx * 0.1 }}
                  className={cn(
                    "relative group cursor-pointer",
                    "bg-gradient-to-br backdrop-blur-xl rounded-xl p-6",
                    "border hover:border-opacity-100 transition-all duration-300",
                    card.color
                  )}
                  style={{ borderColor: `rgb(var(--${card.border}) / 0.3)` }}
                >
                  <div className="absolute inset-0 bg-gradient-to-br opacity-0 group-hover:opacity-100 transition-opacity rounded-xl blur-xl -z-10" 
                       style={{ background: `linear-gradient(135deg, rgb(var(--${card.border}) / 0.2), transparent)` }}></div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-3xl">{card.icon}</span>
                    <span className={cn("text-4xl font-bold", `text-${card.border.split('-')[0]}-400`)}>
                      {card.value}
                    </span>
                  </div>
                  <p className="text-gray-400 text-sm">{card.label}</p>
                </motion.div>
              ))}
            </div>

            {/* Snapshot: live feed + insights */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                className="bg-white/5 backdrop-blur-xl border border-cyan-500/20 rounded-lg p-6 hover:border-cyan-500/50 transition-all duration-300"
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xl font-semibold text-cyan-400">Latest Events</h3>
                  <button onClick={() => setActiveTab('monitor')} className="text-xs text-gray-400 hover:text-cyan-300">Open monitor →</button>
                </div>
                <div className="space-y-3">
                  {feedItems.slice(0, 3).map((tx, idx) => (
                    <div key={tx.id || idx} className="p-4 rounded-lg bg-black/30 border border-white/5">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span>{getStatusIcon(tx.status)}</span>
                          <code className="text-xs text-cyan-300">{tx.txHash}</code>
                        </div>
                        <span className="text-[11px] text-gray-500">{tx.timestamp}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-gray-400">
                        <span>Fn: <code className="text-white">{tx.function}</code></span>
                        <span className={getThreatColor(tx.threatScore)}>Risk {tx.threatScore}/100</span>
                      </div>
                    </div>
                  ))}
                  {feedItems.length === 0 && (
                    <div className="text-gray-400 text-sm bg-black/30 border border-white/5 rounded-lg p-4">
                      No live events yet. Trigger a transaction to see activity.
                    </div>
                  )}
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
                className="bg-white/5 backdrop-blur-xl border border-magenta-500/20 rounded-lg p-6 hover:border-magenta-500/50 transition-all duration-300"
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xl font-semibold text-magenta-400">Recent Insights</h3>
                  <button onClick={() => setActiveTab('reports')} className="text-xs text-gray-400 hover:text-magenta-300">View reports →</button>
                </div>
                <div className="space-y-3">
                  {insights.slice(0, 3).map((msg, idx) => (
                    <div key={msg.id || idx} className="p-4 rounded-lg bg-black/30 border border-white/5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-magenta-300 mb-1">
                        <span>{msg.action || msg.level || 'info'}</span>
                        <span className="text-gray-500">•</span>
                        <span className="text-gray-500">{msg.timestamp || msg.ts || 'now'}</span>
                      </div>
                      <p className="text-sm text-gray-200 leading-relaxed">{msg.message || msg.summary || msg.event || 'New insight available.'}</p>
                    </div>
                  ))}
                  {insights.length === 0 && (
                    <div className="text-gray-400 text-sm bg-black/30 border border-white/5 rounded-lg p-4">
                      Insights will appear when analyses run.
                    </div>
                  )}
                </div>
              </motion.div>
            </div>

            {/* Protected Contracts Section */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7 }}
              className="mb-12"
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold bg-gradient-to-r from-green-400 to-emerald-400 bg-clip-text text-transparent">
                  🛡️ Protected Contracts
                </h2>
                <button
                  onClick={loadMonitoredContracts}
                  className="text-xs text-gray-400 hover:text-green-400 transition-colors"
                >
                  {loadingContracts ? 'Loading...' : 'Refresh'}
                </button>
              </div>

              {monitoredContracts.length === 0 ? (
                <div className="bg-white/5 backdrop-blur-xl border border-green-500/20 rounded-lg p-8 text-center">
                  <div className="text-4xl mb-4">🔒</div>
                  <h3 className="text-lg font-semibold text-white mb-2">No Contracts Protected Yet</h3>
                  <p className="text-gray-400 text-sm mb-4">
                    Register your smart contracts to enable AI-powered security monitoring.
                  </p>
                  <Link
                    to="/register"
                    className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-green-500 to-emerald-600 rounded-lg text-white text-sm font-semibold hover:shadow-lg hover:shadow-green-500/30 transition-all"
                  >
                    🛡️ Protect Your First Contract
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {monitoredContracts.map((contract) => (
                    <motion.div
                      key={contract.id}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className={cn(
                        "bg-white/5 backdrop-blur-xl border rounded-lg p-5 transition-all duration-300",
                        contract.paused_on_chain 
                          ? "border-red-500/50 hover:border-red-500" 
                          : "border-green-500/30 hover:border-green-500/60"
                      )}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-2xl">{contract.paused_on_chain ? '⏸️' : '🛡️'}</span>
                        <span className={cn(
                          "px-2 py-1 rounded-full text-xs font-semibold",
                          contract.paused_on_chain 
                            ? "bg-red-500/20 text-red-400" 
                            : "bg-green-500/20 text-green-400"
                        )}>
                          {contract.paused_on_chain ? 'PAUSED' : 'ACTIVE'}
                        </span>
                      </div>
                      
                      <h4 className="text-white font-semibold mb-1 truncate">
                        {contract.name}
                      </h4>
                      
                      <div className="space-y-1 text-xs">
                        <p className="text-gray-400">
                          <span className="text-gray-500">Address:</span>{' '}
                          <code className="text-cyan-400">
                            {contract.address.slice(0, 6)}...{contract.address.slice(-4)}
                          </code>
                        </p>
                        <p className="text-gray-400">
                          <span className="text-gray-500">Chain:</span>{' '}
                          <span className="text-white">{contract.chain_id === 11155111 ? 'Sepolia' : contract.chain_id}</span>
                        </p>
                        <p className="text-gray-400">
                          <span className="text-gray-500">Status:</span>{' '}
                          <span className={contract.status === 'active' ? 'text-green-400' : 'text-yellow-400'}>
                            {contract.status}
                          </span>
                        </p>
                      </div>
                      
                      <div className="mt-3 pt-3 border-t border-white/10">
                        <a
                          href={`https://sepolia.etherscan.io/address/${contract.address}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-cyan-400 hover:text-cyan-300"
                        >
                          View on Etherscan →
                        </a>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          </>
        )}

        {activeTab === 'monitor' && (
          <>
            {/* Live Monitor Section */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="mb-12"
            >
              <h2 className="text-3xl font-bold mb-6 bg-gradient-to-r from-cyan-400 to-magenta-400 bg-clip-text text-transparent">
                On-Chain Anomaly Feed
              </h2>
              
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
                <div className="space-y-4">
                  {feedItems.length === 0 && (
                    <div className="text-gray-400 text-sm bg-white/5 border border-white/10 rounded-lg p-4">
                      No live events yet. Trigger a transaction to see activity.
                    </div>
                  )}
                  {feedItems.map((tx, idx) => (
                    <motion.div
                      key={tx.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.2 + idx * 0.05 }}
                      className="bg-white/5 backdrop-blur-xl border border-cyan-500/20 rounded-lg p-4 hover:border-cyan-500/50 transition-all duration-300 group"
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center space-x-2">
                          <span className="text-xl">{getStatusIcon(tx.status)}</span>
                          <code className="text-cyan-400 text-sm">{tx.txHash}</code>
                        </div>
                        <span className="text-xs text-gray-500">{tx.timestamp}</span>
                      </div>
                      
                      <div className="mb-3">
                        <p className="text-sm text-gray-400 mb-1">Function: <code className="text-white">{tx.function}</code></p>
                        <p className="text-sm text-gray-400">Threat Score: <span className={getThreatColor(tx.threatScore)}>{tx.threatScore}/100</span></p>
                      </div>
                      
                      <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(100, Math.max(0, tx.threatScore))}%` }}
                          transition={{ delay: 0.3 + idx * 0.05, duration: 0.4 }}
                          className={cn(
                            "h-full rounded-full",
                            tx.threatScore < 30 ? "bg-green-500" : tx.threatScore < 70 ? "bg-yellow-500" : "bg-red-500"
                          )}
                        ></motion.div>
                      </div>
                    </motion.div>
                  ))}
                </div>

                {/* Anomaly Chart */}
                <motion.div
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.6 }}
                  className="bg-white/5 backdrop-blur-xl border border-magenta-500/20 rounded-lg p-6 relative overflow-hidden group hover:border-magenta-500/50 transition-all duration-300"
                >
                  <div className="absolute inset-0 bg-gradient-to-br from-magenta-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                  <h3 className="text-xl font-semibold mb-6 text-magenta-400">Anomaly Scores Over Time</h3>
                  
                  <div className="relative h-64">
                    <svg className="w-full h-full" viewBox="0 0 400 200">
                      {[0, 50, 100, 150, 200].map((y) => (
                        <line key={y} x1="0" y1={y} x2="400" y2={y} stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
                      ))}
                      <motion.polyline
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 1.2, delay: 0.3 }}
                        fill="none"
                        stroke="url(#gradient)"
                        strokeWidth="3"
                        points={chartPoints
                          .map((d, i) => `${(i * 400) / Math.max(1, chartPoints.length - 1)},${200 - Math.min(100, d.score) * 2}`)
                          .join(' ')}
                      />
                      <defs>
                        <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#06b6d4" />
                          <stop offset="100%" stopColor="#d946ef" />
                        </linearGradient>
                      </defs>
                      {chartPoints.map((d, i) => (
                        <motion.circle
                          key={i}
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{ delay: 0.4 + i * 0.08 }}
                          cx={(i * 400) / Math.max(1, chartPoints.length - 1)}
                          cy={200 - Math.min(100, d.score) * 2}
                          r="4"
                          fill="#06b6d4"
                          className="drop-shadow-[0_0_8px_rgba(6,182,212,0.8)]"
                        />
                      ))}
                    </svg>
                    <div className="flex justify-between mt-2 text-xs text-gray-500">
                      {chartPoints.map((d, i) => (
                        <span key={i}>{d.label}</span>
                      ))}
                    </div>
                  </div>
                </motion.div>
              </div>
            </motion.div>

            {/* System Logs */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8 }}
              className="bg-white/5 backdrop-blur-xl border border-cyan-500/20 rounded-lg p-6 hover:border-cyan-500/50 transition-all duration-300 mb-12"
            >
              <h3 className="text-2xl font-bold mb-4 bg-gradient-to-r from-cyan-400 to-magenta-400 bg-clip-text text-transparent">
                System Logs & Alerts
              </h3>
              <div className="space-y-2 max-h-96 overflow-y-auto custom-scrollbar">
                {logsArray.length === 0 && (
                  <div className="text-gray-400 text-sm bg-white/5 border border-white/10 rounded-lg p-4">
                    Waiting for events… fire a transaction or run analyze to see logs.
                  </div>
                )}
                {logsArray.map((log, idx) => (
                  <motion.div
                    key={log.id || idx}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.9 + idx * 0.05 }}
                    className={cn(
                      "flex items-center justify-between p-3 rounded-lg bg-white/5 border",
                      idx === 0 ? "border-cyan-500/50 shadow-lg shadow-cyan-500/20 animate-pulse" : "border-transparent"
                    )}
                  >
                    <div className="flex items-center space-x-4 flex-1">
                      <code className="text-xs text-gray-500 font-mono">{log.timestamp || log.ts || '—'}</code>
                      <span className="text-sm text-white font-medium">{log.event || log.level || 'Event'}</span>
                    </div>
                    <div className="flex items-center space-x-4">
                      <span className="text-xs text-cyan-400">{log.action || log.message || '—'}</span>
                      <code className="text-xs text-gray-500">{log.txHash || log.tx_hash || '—'}</code>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          </>
        )}

        {activeTab === 'reports' && (
          <>
            {/* AI Reports Section */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="mb-12"
            >
              <h2 className="text-3xl font-bold mb-6 bg-gradient-to-r from-cyan-400 to-magenta-400 bg-clip-text text-transparent">
                Recent AI Analyses
              </h2>
              
              <div className="space-y-4">
                {aiReports.length === 0 && (
                  <div className="text-gray-400 text-sm bg-white/5 border border-white/10 rounded-lg p-4">
                    No AI analyses yet. Trigger an analyze run to populate this feed.
                  </div>
                )}
                {aiReports.map((report, idx) => {
                  const reportId = report.id || report.txHash || `ai-${idx}`;
                  const title = report.raw?.report?.title || report.event || 'AI Analysis';
                  const summary = report.raw?.report?.summary || report.message || 'New analysis available.';
                  const explanation =
                    report.raw?.report?.detail || report.raw?.report?.explanation || report.raw?.report?.reason || summary;
                  const patch = report.raw?.report?.patch || report.raw?.report?.suggested_patch || 'No patch provided.';
                  const ts = report.timestamp || report.ts || 'Just now';

                  return (
                    <motion.div
                      key={reportId}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.5 + idx * 0.1 }}
                      className="bg-white/5 backdrop-blur-xl border border-cyan-500/20 rounded-lg overflow-hidden hover:border-cyan-500/50 transition-all duration-300"
                    >
                      <button
                        onClick={() => setExpandedReport(expandedReport === reportId ? null : reportId)}
                        className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-white/5 transition-colors"
                      >
                        <div className="flex-1">
                          <h3 className="text-lg font-semibold text-cyan-400 mb-1">{title}</h3>
                          <p className="text-sm text-gray-400">{summary}</p>
                        </div>
                        <div className="flex items-center space-x-4">
                          <span className="text-xs text-gray-500">{ts}</span>
                          <motion.span
                            animate={{ rotate: expandedReport === reportId ? 180 : 0 }}
                            transition={{ duration: 0.3 }}
                            className="text-2xl text-cyan-400"
                          >
                            ▼
                          </motion.span>
                        </div>
                      </button>

                      <AnimatePresence>
                        {expandedReport === reportId && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.3 }}
                            className="border-t border-cyan-500/20 overflow-hidden"
                          >
                            <div className="px-6 py-6 space-y-4">
                              <div>
                                <h4 className="text-sm font-semibold text-magenta-400 mb-2">AI Explanation</h4>
                                <p className="text-sm text-gray-300 leading-relaxed">{explanation}</p>
                              </div>

                              <div>
                                <h4 className="text-sm font-semibold text-magenta-400 mb-2">Suggested Patch</h4>
                                <pre className="bg-black/50 border border-cyan-500/20 rounded-lg p-4 text-xs text-cyan-300 overflow-x-auto">
                                  <code>{patch}</code>
                                </pre>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-12">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.8 }}
                className="lg:col-span-2 bg-white/5 backdrop-blur-xl border border-magenta-500/20 rounded-lg p-6 relative overflow-hidden group hover:border-magenta-500/50 transition-all duration-300"
              >
                <div className="absolute inset-0 bg-gradient-to-br from-magenta-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                <h3 className="text-xl font-semibold mb-6 text-magenta-400">Anomaly Scores Over Time</h3>
                <div className="relative h-64">
                  <svg className="w-full h-full" viewBox="0 0 400 200">
                    {[0, 50, 100, 150, 200].map((y) => (
                      <line key={y} x1="0" y1={y} x2="400" y2={y} stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
                    ))}
                    <motion.polyline
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 1.2, delay: 0.3 }}
                      fill="none"
                      stroke="url(#gradient)"
                      strokeWidth="3"
                      points={chartPoints
                        .map((d, i) => `${(i * 400) / Math.max(1, chartPoints.length - 1)},${200 - Math.min(100, d.score) * 2}`)
                        .join(' ')}
                    />
                    <defs>
                      <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#06b6d4" />
                        <stop offset="100%" stopColor="#d946ef" />
                      </linearGradient>
                    </defs>
                    {chartPoints.map((d, i) => (
                      <motion.circle
                        key={i}
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ delay: 0.4 + i * 0.08 }}
                        cx={(i * 400) / Math.max(1, chartPoints.length - 1)}
                        cy={200 - Math.min(100, d.score) * 2}
                        r="4"
                        fill="#06b6d4"
                        className="drop-shadow-[0_0_8px_rgba(6,182,212,0.8)]"
                      />
                    ))}
                  </svg>
                  <div className="flex justify-between mt-2 text-xs text-gray-500">
                    {chartPoints.map((d, i) => (
                      <span key={i}>{d.label}</span>
                    ))}
                  </div>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 1 }}
                className="bg-white/5 backdrop-blur-xl border border-cyan-500/20 rounded-lg p-6 flex flex-col hover:border-cyan-500/50 transition-all duration-300"
              >
                <h3 className="text-xl font-bold mb-4 text-magenta-400">Guardian Insights</h3>
                <div className="flex-1 space-y-4 mb-4 overflow-y-auto custom-scrollbar">
                  {insights.length === 0 && (
                    <div className="text-gray-400 text-sm bg-white/5 border border-white/10 rounded-lg p-3">
                      Insights will appear here when new events are processed.
                    </div>
                  )}
                  {insights.map((msg, idx) => {
                    const role = msg.level === 'alert' || msg.severity === 'high' ? 'Guardian AI' : 'System';
                    const content = msg.message || msg.summary || msg.event || 'New insight available.';
                    const badge = msg.action || msg.level || 'info';
                    return (
                      <motion.div
                        key={msg.id || idx}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 1.1 + idx * 0.1 }}
                        className={cn(
                          "p-3 rounded-lg text-sm",
                          role === 'Guardian AI' 
                            ? "bg-magenta-500/10 border border-magenta-500/20 mr-6" 
                            : "bg-cyan-500/10 border border-cyan-500/20 ml-6"
                        )}
                      >
                        <p className={cn(
                          "text-xs font-semibold mb-1 flex items-center gap-2",
                          role === 'Guardian AI' ? "text-magenta-400" : "text-cyan-400"
                        )}>
                          <span>{role}</span>
                          <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] uppercase tracking-wide">{badge}</span>
                        </p>
                        <p className="text-gray-300 leading-relaxed">{content}</p>
                      </motion.div>
                    );
                  })}
                </div>
              </motion.div>
            </div>
          </>
        )}

        {activeTab === 'settings' && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="bg-white/5 backdrop-blur-xl border border-cyan-500/20 rounded-lg p-6 hover:border-cyan-500/50 transition-all duration-300"
              >
                <h3 className="text-2xl font-bold mb-4 bg-gradient-to-r from-cyan-400 to-magenta-400 bg-clip-text text-transparent">Runtime Status</h3>
                <div className="grid grid-cols-2 gap-4 text-sm text-gray-300">
                  <div className="p-3 bg-black/30 rounded-lg border border-white/5">
                    <p className="text-xs text-gray-500">WebSocket</p>
                    <p className={cn("text-lg font-semibold", wsState === 'open' ? 'text-emerald-400' : 'text-amber-300')}>{wsState}</p>
                  </div>
                  <div className="p-3 bg-black/30 rounded-lg border border-white/5">
                    <p className="text-xs text-gray-500">API</p>
                    <p className={cn("text-lg font-semibold", error ? 'text-rose-300' : 'text-emerald-400')}>{error ? 'degraded' : 'ok'}</p>
                  </div>
                  <div className="p-3 bg-black/30 rounded-lg border border-white/5">
                    <p className="text-xs text-gray-500">System</p>
                    <p className="text-lg font-semibold text-cyan-300">{systemStatusLabel}</p>
                  </div>
                  <div className="p-3 bg-black/30 rounded-lg border border-white/5">
                    <p className="text-xs text-gray-500">Paused</p>
                    <p className="text-lg font-semibold text-magenta-300">{pausedState == null ? 'unknown' : pausedState ? 'true' : 'false'}</p>
                  </div>
                </div>
                <div className="mt-4 text-xs text-gray-500 break-all">
                  <p className="mb-1">Contract address</p>
                  <code className="text-gray-300">{backendStatus?.contract_address || backendStatus?.vault || 'N/A'}</code>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
                className="lg:col-span-2 bg-white/5 backdrop-blur-xl border border-magenta-500/20 rounded-lg p-6 hover:border-magenta-500/50 transition-all duration-300 flex flex-col gap-6"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-2xl font-bold mb-1 bg-gradient-to-r from-magenta-400 to-cyan-400 bg-clip-text text-transparent">Personalize Experience</h3>
                    <p className="text-gray-300 text-sm">Adjust theme, accent, motion, and density. (UI only for now.)</p>
                  </div>
                  <span className="px-3 py-1 rounded-full text-[11px] uppercase tracking-wide bg-white/10 text-gray-200">Preview</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div>
                      <p className="text-xs text-gray-500 mb-2">Theme</p>
                      <div className="flex gap-2">
                        {[
                          { key: 'midnight', label: 'Midnight', hint: 'Current' },
                          { key: 'dawn', label: 'Dawn' },
                          { key: 'terminal', label: 'Terminal' },
                        ].map((opt) => (
                          <button
                            key={opt.key}
                            onClick={() => updatePref('theme', opt.key)}
                            className={cn(
                              'px-4 py-2 rounded-lg text-sm border transition-all',
                              preferences.theme === opt.key
                                ? 'border-cyan-400/60 bg-cyan-500/10 text-white shadow-lg shadow-cyan-500/20'
                                : 'border-white/10 text-gray-300 hover:border-cyan-400/40 hover:text-white'
                            )}
                          >
                            {opt.label}
                            {opt.hint && <span className="ml-2 text-[10px] text-cyan-300">{opt.hint}</span>}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500 mb-2">Accent</p>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { key: 'cyber', label: 'Cyber', swatch: 'from-cyan-400 to-magenta-400' },
                          { key: 'emerald', label: 'Emerald', swatch: 'from-emerald-400 to-lime-400' },
                          { key: 'sunset', label: 'Sunset', swatch: 'from-amber-400 to-rose-500' },
                          { key: 'ice', label: 'Ice', swatch: 'from-sky-300 to-blue-500' },
                        ].map((opt) => (
                          <button
                            key={opt.key}
                            onClick={() => updatePref('accent', opt.key)}
                            className={cn(
                              'px-3 py-2 rounded-lg text-xs font-semibold border flex items-center gap-2 transition-all',
                              preferences.accent === opt.key
                                ? 'border-white/70 text-white shadow-lg shadow-white/10'
                                : 'border-white/10 text-gray-300 hover:border-white/40'
                            )}
                          >
                            <span className={cn('w-4 h-4 rounded-full bg-gradient-to-r', opt.swatch)}></span>
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-3 rounded-lg border border-white/10 bg-black/30">
                      <div>
                        <p className="text-sm text-white">Motion</p>
                        <p className="text-xs text-gray-400">Toggle animations for low-power mode.</p>
                      </div>
                      <button
                        onClick={() => updatePref('motion', !preferences.motion)}
                        className={cn(
                          'w-14 h-8 rounded-full border transition-all flex items-center',
                          preferences.motion ? 'bg-cyan-500/40 border-cyan-400' : 'bg-white/10 border-white/20'
                        )}
                      >
                        <span
                          className={cn(
                            'w-6 h-6 bg-white rounded-full shadow-md transform transition-all',
                            preferences.motion ? 'translate-x-6' : 'translate-x-1'
                          )}
                        ></span>
                      </button>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500 mb-2">Density</p>
                      <div className="flex gap-2">
                        {['compact', 'comfortable', 'spacious'].map((opt) => (
                          <button
                            key={opt}
                            onClick={() => updatePref('density', opt)}
                            className={cn(
                              'px-3 py-2 rounded-md text-xs border transition-all capitalize',
                              preferences.density === opt
                                ? 'border-magenta-400/60 text-white bg-magenta-500/10'
                                : 'border-white/10 text-gray-300 hover:border-magenta-400/40'
                            )}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="p-4 rounded-xl border border-white/10 bg-gradient-to-br from-white/5 via-black/40 to-black/60 shadow-lg">
                      <p className="text-xs text-gray-500 mb-2">Live Preview</p>
                      <div className="rounded-lg border border-white/10 bg-black/30 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-300">Theme</span>
                          <span className="text-sm text-cyan-300 capitalize">{preferences.theme}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-300">Accent</span>
                          <span className="text-sm text-magenta-300 capitalize">{preferences.accent}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-300">Motion</span>
                          <span className="text-sm text-emerald-300">{preferences.motion ? 'enabled' : 'disabled'}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-300">Density</span>
                          <span className="text-sm text-cyan-200 capitalize">{preferences.density}</span>
                        </div>
                      </div>
                      <div className="mt-3 h-2 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-cyan-400 to-magenta-500" style={{ width: preferences.motion ? '80%' : '50%' }}></div>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl border border-white/10 bg-black/30 space-y-3">
                      <p className="text-xs text-gray-500">Backend Actions</p>
                      <div className="flex flex-wrap gap-3">
                        <button
                          onClick={handleAnalyze}
                          disabled={isAnalyzing}
                          className={cn(
                            'px-4 py-2 rounded-lg text-sm font-semibold border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 transition-all',
                            isAnalyzing && 'opacity-60 cursor-not-allowed'
                          )}
                        >
                          {isAnalyzing ? 'Analyzing…' : 'Run Analyze'}
                        </button>
                        <button
                          onClick={handlePause}
                          disabled={isPausing}
                          className={cn(
                            'px-4 py-2 rounded-lg text-sm font-semibold border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 transition-all',
                            isPausing && 'opacity-60 cursor-not-allowed'
                          )}
                        >
                          {isPausing ? 'Pausing…' : 'Toggle Pause'}
                        </button>
                      </div>
                      <p className="text-[11px] text-gray-400">Tip: use Monitor to verify events while actions run.</p>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Contract Status & AI Healing */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8 }}
              className="bg-white/5 backdrop-blur-xl border border-cyan-500/20 rounded-lg p-6 hover:border-cyan-500/50 transition-all duration-300"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-2xl font-bold bg-gradient-to-r from-cyan-400 to-magenta-400 bg-clip-text text-transparent">🛡️ Contract Protection Status</h3>
                  <p className="text-sm text-gray-400">Monitored UUPS Proxy Contract</p>
                </div>
                <div className="text-right text-xs text-gray-400 space-y-1 break-all">
                  <div>Network: <span className="text-cyan-300">Sepolia (chain {vaultChainId})</span></div>
                  <div>Proxy: <code className="text-gray-200">{vaultAddress || 'N/A'}</code></div>
                </div>
              </div>

              {/* Status Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6 text-sm">
                <div className="p-4 rounded-lg border border-white/10 bg-black/30">
                  <p className="text-xs text-gray-500 mb-1">Protection Status</p>
                  <p className={cn('text-2xl font-semibold', pausedOnChain ? 'text-amber-300' : 'text-emerald-300')}>
                    {pausedOnChain ? '⏸️ Paused' : '🛡️ Active'}
                  </p>
                </div>
                <div className="p-4 rounded-lg border border-white/10 bg-black/30">
                  <p className="text-xs text-gray-500 mb-1">Contract Balance</p>
                  <p className="text-2xl font-semibold text-cyan-300">{contractBalance} ETH</p>
                </div>
                <div className="p-4 rounded-lg border border-white/10 bg-black/30">
                  <p className="text-xs text-gray-500 mb-1">Your Balance</p>
                  <p className="text-2xl font-semibold text-magenta-300">{userBalance} ETH</p>
                </div>
              </div>

              {/* AI Healing Section */}
              <div className="p-4 rounded-xl border border-cyan-500/30 bg-gradient-to-br from-cyan-900/20 via-black/40 to-magenta-900/20">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-xl">🩹</span>
                  <h4 className="text-lg font-semibold text-white">AI Healing (UUPS Upgrade)</h4>
                  <span className={cn(
                    'ml-auto px-2 py-1 text-xs rounded-full font-medium',
                    pausedOnChain
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-gray-500/20 text-gray-400 border border-gray-500/40'
                  )}>
                    {pausedOnChain ? '✓ Ready to Heal' : '⏸ Pause Required'}
                  </span>
                </div>
                <p className="text-xs text-gray-400 mb-4">
                  {pausedOnChain
                    ? '✅ Contract is paused and safe. AI can now generate a security patch. After review, the patch can be deployed via UUPS upgrade.'
                    : '⚠️ When Guardian Angel detects an attack, it automatically pauses the contract and generates a security patch. The contract must be PAUSED before healing.'}
                </p>
                <button
                  onClick={handleGeneratePatch}
                  disabled={isGeneratingPatch || !pausedOnChain}
                  className={cn(
                    'w-full px-4 py-3 rounded-lg text-sm font-semibold border transition-all',
                    pausedOnChain
                      ? 'border-cyan-400/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300'
                      : 'border-gray-500/30 bg-gray-500/5 text-gray-500 cursor-not-allowed',
                    isGeneratingPatch && 'opacity-60 cursor-not-allowed animate-pulse'
                  )}
                >
                  {isGeneratingPatch ? '🔄 Generating Patch with AI...' : pausedOnChain ? '🩹 Generate Security Patch' : '🔒 Pause Contract First'}
                </button>
                {patchResult && (
                  <div className="mt-4 p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10">
                    <p className="text-xs text-emerald-300 font-medium mb-1">✓ Patch Generated Successfully</p>
                    <p className="text-xs text-gray-400">File: <code className="text-gray-200">{patchResult.file || 'patched_contracts/'}</code></p>
                    <p className="text-xs text-gray-400 mt-2">
                      📝 The patched contract can be deployed as a new implementation and upgraded via UUPS proxy.
                    </p>
                    {patchResult.patched_code && (
                      <pre className="mt-2 text-xs text-gray-300 bg-black/30 p-2 rounded overflow-x-auto max-h-40">{patchResult.patched_code.slice(0, 800)}...</pre>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}

      </div>

      {/* Floating AI Chatbox */}
      <div className="fixed bottom-6 right-6 z-50">
        <AnimatePresence>
          {chatOpen && (
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.9 }}
              className="mb-4 w-96 bg-[#0a1628]/95 backdrop-blur-xl border border-cyan-500/30 rounded-2xl shadow-2xl shadow-cyan-500/20 overflow-hidden"
            >
              {/* Chat Header */}
              <div className="bg-gradient-to-r from-cyan-500/20 to-blue-500/20 border-b border-cyan-500/20 px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🤖</span>
                  <div>
                    <h3 className="text-white font-semibold text-sm">Guardian Angel AI</h3>
                    <p className="text-cyan-400 text-xs">Security Assistant</p>
                  </div>
                </div>
                <button
                  onClick={() => setChatOpen(false)}
                  className="text-gray-400 hover:text-white transition-colors"
                >
                  ✕
                </button>
              </div>

              {/* Chat Messages */}
              <div className="h-80 overflow-y-auto p-4 space-y-3 custom-scrollbar">
                {chatMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={cn(
                      "max-w-[85%] p-3 rounded-lg text-sm",
                      msg.role === 'user'
                        ? "ml-auto bg-cyan-500/20 text-white border border-cyan-500/30"
                        : "bg-white/5 text-gray-200 border border-white/10"
                    )}
                  >
                    {msg.content}
                  </div>
                ))}
                {chatLoading && (
                  <div className="bg-white/5 text-gray-400 p-3 rounded-lg text-sm border border-white/10 max-w-[85%]">
                    <span className="animate-pulse">Guardian Angel is thinking...</span>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Chat Input */}
              <div className="border-t border-cyan-500/20 p-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && handleSendChat()}
                    placeholder="Ask about security..."
                    className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50"
                  />
                  <button
                    onClick={handleSendChat}
                    disabled={chatLoading || !chatInput.trim()}
                    className="px-4 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 rounded-lg text-white text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-lg hover:shadow-cyan-500/30 transition-all"
                  >
                    Send
                  </button>
                </div>
                <p className="text-[10px] text-gray-500 mt-2 text-center">
                  Powered by OpenRouter • {monitoredContracts.length} contracts monitored
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Chat Toggle Button */}
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setChatOpen(!chatOpen)}
          className={cn(
            "w-14 h-14 rounded-full flex items-center justify-center text-2xl shadow-lg transition-all",
            chatOpen
              ? "bg-gray-700 hover:bg-gray-600"
              : "bg-gradient-to-r from-cyan-500 to-blue-600 hover:shadow-cyan-500/50"
          )}
        >
          {chatOpen ? '✕' : '🤖'}
        </motion.button>
      </div>

      {/* Footer */}
      <motion.footer
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2 }}
        className="relative z-10 border-t border-cyan-500/20 backdrop-blur-xl bg-[#030b15]/80 py-6 mt-12"
      >
        <div className="max-w-7xl mx-auto px-6 text-center">
          <p className="text-sm text-gray-400">
            <span className="bg-gradient-to-r from-cyan-400 to-magenta-400 bg-clip-text text-transparent font-semibold">
              Guardian Angel v1.0
            </span>
            {' '} | Autonomous Web3 Defense Layer
          </p>
        </div>
      </motion.footer>

      {/* Custom Scrollbar Styles */}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(255, 255, 255, 0.05);
          border-radius: 3px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(6, 182, 212, 0.3);
          border-radius: 3px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(6, 182, 212, 0.5);
        }
      `}</style>
    </div>
  );
}
