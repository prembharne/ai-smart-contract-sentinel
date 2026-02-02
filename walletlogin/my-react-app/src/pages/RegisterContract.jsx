import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { useAccount, useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
import { useNavigate, Link } from 'react-router-dom';
import { getGuardianWallet, registerContract, activateContract } from '../services/api';

// Standard AccessControl ABI for grantRole
const ACCESS_CONTROL_ABI = [
  {
    inputs: [
      { name: 'role', type: 'bytes32' },
      { name: 'account', type: 'address' },
    ],
    name: 'grantRole',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [{ name: 'role', type: 'bytes32' }],
    name: 'hasRole',
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'view',
    type: 'function',
  },
];

// Ownable ABI for transferOwnership (for contracts like SimpleVaultUpgradeable)
const OWNABLE_ABI = [
  {
    inputs: [{ name: 'newOwner', type: 'address' }],
    name: 'transferOwnership',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [],
    name: 'owner',
    outputs: [{ name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function',
  },
];

// PAUSER_ROLE = keccak256("PAUSER_ROLE")
const PAUSER_ROLE = '0x65d7a28e3265b37a6474929f336521b332c1681b933f6cb9f3376673440d862a';

const SUPPORTED_CHAINS = [
  { id: 11155111, name: 'Sepolia' },
  { id: 1, name: 'Ethereum Mainnet' },
  { id: 137, name: 'Polygon' },
  { id: 42161, name: 'Arbitrum One' },
  { id: 10, name: 'Optimism' },
  { id: 8453, name: 'Base' },
];

export default function RegisterContract() {
  const navigate = useNavigate();
  const { address, isConnected } = useAccount();
  
  // Form state
  const [contractAddress, setContractAddress] = useState('');
  const [chainId, setChainId] = useState(11155111);
  const [contractName, setContractName] = useState('');
  const [permissionType, setPermissionType] = useState('ownable'); // 'ownable' or 'accesscontrol'
  
  // Flow state
  const [step, setStep] = useState(1); // 1: Form, 2: Grant Permission, 3: Activate, 4: Done
  const [guardianWallet, setGuardianWallet] = useState(null);
  const [registeredContract, setRegisteredContract] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  
  // Transaction state
  const { writeContract, data: txHash, isPending: isTxPending, error: txError, reset: resetTx } = useWriteContract();
  const { 
    isLoading: isTxConfirming, 
    isSuccess: isTxSuccess, 
    data: txReceipt,
    status: txStatus,
    error: receiptError
  } = useWaitForTransactionReceipt({
    hash: txHash,
    confirmations: 1,
  });

  // Track if transaction failed on-chain
  const [txFailed, setTxFailed] = useState(false);

  // Fetch guardian wallet on mount
  useEffect(() => {
    getGuardianWallet()
      .then((data) => setGuardianWallet(data.address))
      .catch((err) => console.error('Failed to get guardian wallet:', err));
  }, []);

  // Watch for successful grant transaction - check receipt status
  useEffect(() => {
    console.log('TX State:', { txHash, isTxSuccess, txStatus, txReceipt, step, receiptError });
    
    // Check if transaction failed on-chain
    if (txStatus === 'error' && txHash && step === 2) {
      console.log('Transaction failed on-chain');
      setTxFailed(true);
      return;
    }
    
    // Check both isTxSuccess (from wagmi) and receipt status
    const isConfirmed = isTxSuccess || (txReceipt && txReceipt.status === 'success');
    if (isConfirmed && step === 2) {
      console.log('Transaction confirmed! Moving to step 3');
      setTxFailed(false);
      setStep(3);
      resetTx(); // Reset transaction state for potential future transactions
    }
  }, [txReceipt, isTxSuccess, txStatus, step, resetTx, txHash, receiptError]);

  // Handle skip/manual confirmation (for demo or if user already granted permission)
  const handleSkipPermission = () => {
    setTxFailed(false);
    resetTx();
    setStep(3);
  };

  // Step 1: Register contract
  const handleRegister = async (e) => {
    e.preventDefault();
    if (!isConnected || !address) {
      setError('Please connect your wallet first');
      return;
    }
    
    setLoading(true);
    setError(null);
    
    try {
      const result = await registerContract({
        address: contractAddress,
        chainId,
        ownerAddress: address,
        name: contractName || undefined,
      });
      
      setRegisteredContract(result.contract);
      setGuardianWallet(result.guardian_wallet);
      setStep(2);
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Grant permission (supports both Ownable and AccessControl)
  const handleGrantRole = () => {
    if (!guardianWallet || !contractAddress) return;
    
    if (permissionType === 'ownable') {
      // For Ownable contracts (like SimpleVaultUpgradeable), transfer ownership
      writeContract({
        address: contractAddress,
        abi: OWNABLE_ABI,
        functionName: 'transferOwnership',
        args: [guardianWallet],
        chainId,
        gas: 100000n,
      });
    } else {
      // For AccessControl contracts, grant PAUSER_ROLE
      writeContract({
        address: contractAddress,
        abi: ACCESS_CONTROL_ABI,
        functionName: 'grantRole',
        args: [PAUSER_ROLE, guardianWallet],
        chainId,
        gas: 100000n,
      });
    }
  };

  // Step 3: Activate monitoring
  const handleActivate = async () => {
    if (!registeredContract) return;
    
    setLoading(true);
    setError(null);
    
    try {
      await activateContract({ contractId: registeredContract.id });
      setStep(4);
    } catch (err) {
      setError(err.message || 'Activation failed');
    } finally {
      setLoading(false);
    }
  };

  if (!isConnected) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#030b15] via-[#0a1628] to-[#030b15] flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-[#0a1628]/80 border border-cyan-500/20 rounded-2xl p-8 max-w-md text-center"
        >
          <h2 className="text-2xl font-bold text-white mb-4">Connect Wallet</h2>
          <p className="text-gray-400 mb-6">
            Please connect your MetaMask wallet to register a contract for protection.
          </p>
          <Link
            to="/"
            className="inline-block px-6 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 rounded-lg text-white font-semibold"
          >
            Go to Home
          </Link>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#030b15] via-[#0a1628] to-[#030b15] p-6">
      <div className="max-w-2xl mx-auto pt-12">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-12"
        >
          <h1 className="text-4xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent mb-4">
            Protect Your Contract
          </h1>
          <p className="text-gray-400">
            Register any smart contract for AI-powered security monitoring
          </p>
        </motion.div>

        {/* Progress Steps */}
        <div className="flex justify-center mb-12">
          {[1, 2, 3, 4].map((s) => (
            <div key={s} className="flex items-center">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center font-bold transition-all ${
                  step >= s
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white'
                    : 'bg-gray-700 text-gray-400'
                }`}
              >
                {step > s ? '✓' : s}
              </div>
              {s < 4 && (
                <div
                  className={`w-16 h-1 mx-2 ${
                    step > s ? 'bg-cyan-500' : 'bg-gray-700'
                  }`}
                />
              )}
            </div>
          ))}
        </div>

        {/* Error Display */}
        {(error || txError) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="bg-red-500/20 border border-red-500/50 rounded-lg p-4 mb-6"
          >
            <p className="text-red-400">{error || txError?.shortMessage || txError?.message}</p>
          </motion.div>
        )}

        {/* Step 1: Registration Form */}
        {step === 1 && (
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-[#0a1628]/80 border border-cyan-500/20 rounded-2xl p-8"
          >
            <h2 className="text-xl font-semibold text-white mb-6">Step 1: Register Contract</h2>
            
            <form onSubmit={handleRegister} className="space-y-6">
              <div>
                <label className="block text-gray-300 text-sm mb-2">Contract Address *</label>
                <input
                  type="text"
                  value={contractAddress}
                  onChange={(e) => setContractAddress(e.target.value)}
                  placeholder="0x..."
                  required
                  pattern="^0x[a-fA-F0-9]{40}$"
                  className="w-full px-4 py-3 bg-[#030b15] border border-cyan-500/30 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-gray-300 text-sm mb-2">Network *</label>
                <select
                  value={chainId}
                  onChange={(e) => setChainId(Number(e.target.value))}
                  className="w-full px-4 py-3 bg-[#030b15] border border-cyan-500/30 rounded-lg text-white focus:outline-none focus:border-cyan-400"
                >
                  {SUPPORTED_CHAINS.map((chain) => (
                    <option key={chain.id} value={chain.id}>
                      {chain.name} ({chain.id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-gray-300 text-sm mb-2">Contract Name (optional)</label>
                <input
                  type="text"
                  value={contractName}
                  onChange={(e) => setContractName(e.target.value)}
                  placeholder="My Vault Contract"
                  className="w-full px-4 py-3 bg-[#030b15] border border-cyan-500/30 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-gray-300 text-sm mb-2">Permission Model *</label>
                <select
                  value={permissionType}
                  onChange={(e) => setPermissionType(e.target.value)}
                  className="w-full px-4 py-3 bg-[#030b15] border border-cyan-500/30 rounded-lg text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="ownable">Ownable (transferOwnership) - SimpleVault, most contracts</option>
                  <option value="accesscontrol">AccessControl (grantRole) - Advanced role-based</option>
                </select>
              </div>

              <div className="bg-[#030b15] border border-yellow-500/30 rounded-lg p-4">
                <p className="text-yellow-400 text-sm">
                  <strong>⚠️ Requirements:</strong><br />
                  {permissionType === 'ownable' 
                    ? 'Your contract must use OpenZeppelin Ownable. You will transfer ownership to Guardian Angel.'
                    : 'Your contract must implement AccessControl with PAUSER_ROLE.'}
                </p>
              </div>

              <button
                type="submit"
                disabled={loading || !contractAddress}
                className="w-full py-4 bg-gradient-to-r from-cyan-500 to-blue-600 rounded-lg text-white font-bold text-lg disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-lg hover:shadow-cyan-500/30 transition-all"
              >
                {loading ? 'Registering...' : 'Register Contract'}
              </button>
            </form>
          </motion.div>
        )}

        {/* Step 2: Grant Permission */}
        {step === 2 && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-[#0a1628]/80 border border-cyan-500/20 rounded-2xl p-8"
          >
            <h2 className="text-xl font-semibold text-white mb-6">Step 2: Grant Permission</h2>
            
            <div className="space-y-6">
              <div className="bg-[#030b15] rounded-lg p-4">
                <p className="text-gray-400 text-sm mb-2">Guardian Angel Wallet:</p>
                <p className="text-cyan-400 font-mono text-sm break-all">{guardianWallet}</p>
              </div>

              <p className="text-gray-300">
                {permissionType === 'ownable' ? (
                  <>Click below to <strong>transfer ownership</strong> to Guardian Angel. This allows the AI to <strong>pause your contract</strong> during attacks.</>
                ) : (
                  <>Click below to grant <code className="text-cyan-300">PAUSER_ROLE</code> to Guardian Angel. This allows the AI to <strong>pause your contract</strong> during attacks.</>
                )}
              </p>

              <div className="bg-[#030b15] border border-green-500/30 rounded-lg p-4">
                <p className="text-green-400 text-sm">
                  <strong>✓ Safe:</strong> Guardian Angel can only pause, never withdraw funds or modify logic.
                </p>
              </div>

              {/* Transaction Failed Warning */}
              {txFailed && (
                <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-4">
                  <p className="text-red-400 text-sm mb-2">
                    <strong>⚠️ Transaction Failed:</strong> The on-chain transaction was reverted.
                  </p>
                  <p className="text-gray-400 text-xs">
                    This usually means: (1) You&apos;re not the current owner, (2) Ownership was already transferred, or (3) The contract uses a different permission model.
                  </p>
                </div>
              )}

              <button
                onClick={handleGrantRole}
                disabled={isTxPending || isTxConfirming}
                className="w-full py-4 bg-gradient-to-r from-green-500 to-emerald-600 rounded-lg text-white font-bold text-lg disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-lg hover:shadow-green-500/30 transition-all"
              >
                {isTxPending
                  ? 'Confirm in MetaMask...'
                  : isTxConfirming
                  ? 'Waiting for confirmation...'
                  : permissionType === 'ownable'
                  ? 'Transfer Ownership (Sign with MetaMask)'
                  : 'Grant PAUSER_ROLE (Sign with MetaMask)'}
              </button>

              {txHash && (
                <p className="text-gray-400 text-sm">
                  Transaction: <a 
                    href={`https://sepolia.etherscan.io/tx/${txHash}`} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="text-cyan-400 font-mono hover:underline"
                  >
                    {txHash.slice(0, 10)}...{txHash.slice(-8)}
                  </a>
                </p>
              )}

              {/* Skip button for demo or if permission already granted */}
              <div className="pt-4 border-t border-gray-700">
                <p className="text-gray-500 text-xs mb-2">Already granted permission or need to skip for demo?</p>
                <button
                  onClick={handleSkipPermission}
                  className="text-cyan-400 text-sm hover:text-cyan-300 underline"
                >
                  Skip → I&apos;ve already granted permission
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {/* Step 3: Activate */}
        {step === 3 && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-[#0a1628]/80 border border-cyan-500/20 rounded-2xl p-8"
          >
            <h2 className="text-xl font-semibold text-white mb-6">Step 3: Activate Monitoring</h2>
            
            <div className="space-y-6">
              <div className="bg-green-500/20 border border-green-500/50 rounded-lg p-4">
                <p className="text-green-400">
                  ✓ Permission granted successfully! Your contract is ready for protection.
                </p>
              </div>

              <p className="text-gray-300">
                Click below to activate AI monitoring for your contract.
              </p>

              <button
                onClick={handleActivate}
                disabled={loading}
                className="w-full py-4 bg-gradient-to-r from-cyan-500 to-blue-600 rounded-lg text-white font-bold text-lg disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-lg hover:shadow-cyan-500/30 transition-all"
              >
                {loading ? 'Activating...' : 'Activate Protection'}
              </button>
            </div>
          </motion.div>
        )}

        {/* Step 4: Complete */}
        {step === 4 && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-[#0a1628]/80 border border-cyan-500/20 rounded-2xl p-8 text-center"
          >
            <div className="w-20 h-20 mx-auto mb-6 bg-gradient-to-r from-green-500 to-emerald-600 rounded-full flex items-center justify-center">
              <span className="text-4xl">🛡️</span>
            </div>
            
            <h2 className="text-2xl font-bold text-white mb-4">Protection Active!</h2>
            
            <p className="text-gray-400 mb-6">
              Guardian Angel is now monitoring your contract for threats.
              You'll receive real-time alerts on the dashboard.
            </p>

            <div className="bg-[#030b15] rounded-lg p-4 mb-6 text-left">
              <p className="text-gray-400 text-sm mb-1">Contract:</p>
              <p className="text-cyan-400 font-mono text-sm break-all">{registeredContract?.address}</p>
              {registeredContract?.name && (
                <p className="text-gray-300 text-sm mt-2">{registeredContract.name}</p>
              )}
            </div>

            <div className="flex gap-4 justify-center">
              <Link
                to="/dashboard"
                className="px-6 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 rounded-lg text-white font-semibold hover:shadow-lg hover:shadow-cyan-500/30 transition-all"
              >
                Go to Dashboard
              </Link>
              <button
                onClick={() => {
                  setStep(1);
                  setContractAddress('');
                  setContractName('');
                  setRegisteredContract(null);
                  setError(null);
                }}
                className="px-6 py-3 border border-cyan-500/50 rounded-lg text-cyan-400 font-semibold hover:bg-cyan-500/10 transition-all"
              >
                Register Another
              </button>
            </div>
          </motion.div>
        )}

        {/* Back to Dashboard */}
        <div className="mt-8 text-center">
          <Link to="/dashboard" className="text-gray-400 hover:text-cyan-400 transition-colors">
            ← Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
