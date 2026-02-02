import { ethers } from 'ethers';

// ============ CONTRACT CONFIGURATION ============
// Deployed on Sepolia Testnet
const VAULT_ADDRESS = '0x1Fb579642cb6c3A0643B4a7C1e70E24D08F930f4';
const CHAIN_ID = 11155111; // Sepolia
const NETWORK_NAME = 'Sepolia Testnet';
const RPC_URL = 'https://sepolia.infura.io/v3/'; // Fallback RPC

// Vault ABI - Only the functions we need
const VAULT_ABI = [
  "function deposit() external payable",
  "function withdraw(uint256 amount) external",
  "function getUserBalance(address user) external view returns (uint256)",
  "function getVaultBalance() external view returns (uint256)",
  "function totalDeposits() external view returns (uint256)",
  "function paused() external view returns (bool)",
  "function balances(address) external view returns (uint256)",
  "function owner() external view returns (address)",
  "function version() external view returns (string)",
  "event Deposit(address indexed user, uint256 amount)",
  "event Withdraw(address indexed user, uint256 amount)",
  "event GuardianPaused(address indexed guardian, string reason)"
];

let provider = null;
let signer = null;

/**
 * Check if MetaMask is installed
 */
export function isMetaMaskInstalled() {
  return typeof window.ethereum !== 'undefined';
}

/**
 * Get ethers provider
 */
export function getProvider() {
  if (!provider) {
    if (isMetaMaskInstalled()) {
      provider = new ethers.BrowserProvider(window.ethereum);
    } else {
      throw new Error('MetaMask is not installed. Please install MetaMask to use this app.');
    }
  }
  return provider;
}

/**
 * Get signer for transactions
 */
export async function getSigner() {
  const prov = getProvider();
  signer = await prov.getSigner();
  return signer;
}

/**
 * Switch to Sepolia network
 */
export async function switchToSepolia() {
  if (!isMetaMaskInstalled()) {
    throw new Error('MetaMask is not installed');
  }

  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: '0x' + CHAIN_ID.toString(16) }],
    });
    return true;
  } catch (switchError) {
    // Chain not added, try to add it
    if (switchError.code === 4902) {
      try {
        await window.ethereum.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: '0x' + CHAIN_ID.toString(16),
            chainName: NETWORK_NAME,
            nativeCurrency: {
              name: 'Sepolia ETH',
              symbol: 'ETH',
              decimals: 18
            },
            rpcUrls: ['https://sepolia.infura.io/v3/'],
            blockExplorerUrls: ['https://sepolia.etherscan.io/']
          }],
        });
        return true;
      } catch (addError) {
        throw new Error('Failed to add Sepolia network');
      }
    }
    throw switchError;
  }
}

/**
 * Check if connected to correct network
 */
export async function checkNetwork() {
  if (!isMetaMaskInstalled()) return false;
  
  const provider = getProvider();
  const network = await provider.getNetwork();
  return Number(network.chainId) === CHAIN_ID;
}

/**
 * Connect to MetaMask
 */
export async function connectWallet() {
  if (!isMetaMaskInstalled()) {
    throw new Error('MetaMask is not installed. Please install MetaMask extension.');
  }

  try {
    console.log('Requesting MetaMask accounts...');
    
    // Request account access - this triggers MetaMask popup
    const accounts = await window.ethereum.request({ 
      method: 'eth_requestAccounts' 
    });

    console.log('Connected accounts:', accounts);

    if (!accounts || accounts.length === 0) {
      throw new Error('No accounts found. Please unlock MetaMask.');
    }

    // Check if on correct network
    const isCorrectNetwork = await checkNetwork();
    if (!isCorrectNetwork) {
      console.log('Wrong network, switching to Sepolia...');
      await switchToSepolia();
    }

    return accounts[0];
  } catch (error) {
    console.error('Error connecting wallet:', error);
    
    // Provide user-friendly error messages
    if (error.code === 4001) {
      throw new Error('Connection request rejected. Please approve the connection in MetaMask.');
    } else if (error.code === -32002) {
      throw new Error('Connection request already pending. Please check MetaMask.');
    }
    
    throw error;
  }
}

/**
 * Get vault contract instance
 * @param {boolean} withSigner - If true, returns contract with signer for transactions
 */
export async function getVaultContract(withSigner = false) {
  if (withSigner) {
    const sig = await getSigner();
    return new ethers.Contract(VAULT_ADDRESS, VAULT_ABI, sig);
  } else {
    const prov = getProvider();
    return new ethers.Contract(VAULT_ADDRESS, VAULT_ABI, prov);
  }
}

/**
 * Get contract configuration
 */
export function getContractConfig() {
  return {
    address: VAULT_ADDRESS,
    chainId: CHAIN_ID,
    networkName: NETWORK_NAME,
    explorerUrl: `https://sepolia.etherscan.io/address/${VAULT_ADDRESS}`
  };
}

/**
 * Add account change listener
 */
export function onAccountsChanged(callback) {
  if (isMetaMaskInstalled()) {
    window.ethereum.on('accountsChanged', callback);
  }
}

/**
 * Add chain change listener
 */
export function onChainChanged(callback) {
  if (isMetaMaskInstalled()) {
    window.ethereum.on('chainChanged', callback);
  }
}

/**
 * Remove event listeners
 */
export function removeListeners() {
  if (isMetaMaskInstalled()) {
    window.ethereum.removeAllListeners('accountsChanged');
    window.ethereum.removeAllListeners('chainChanged');
  }
}
