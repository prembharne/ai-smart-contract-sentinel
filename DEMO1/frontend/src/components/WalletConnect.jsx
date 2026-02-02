import React, { useState, useEffect } from 'react';
import './WalletConnect.css';
import { 
  connectWallet, 
  checkNetwork, 
  switchToSepolia,
  onAccountsChanged,
  onChainChanged,
  removeListeners,
  isMetaMaskInstalled,
  getContractConfig
} from '../utils/contract';

const WalletConnect = ({ account, onConnect }) => {
  const [error, setError] = useState('');
  const [wrongNetwork, setWrongNetwork] = useState(false);
  const contractConfig = getContractConfig();

  useEffect(() => {
    // Don't auto-connect - require user to click button
    // This ensures MetaMask popup appears
    setupListeners();

    return () => {
      removeListeners();
    };
  }, []);

  useEffect(() => {
    if (account) {
      verifyNetwork();
    }
  }, [account]);

  const setupListeners = () => {
    onAccountsChanged((accounts) => {
      if (accounts.length === 0) {
        onConnect(null);
      } else {
        onConnect(accounts[0]);
      }
    });

    onChainChanged(() => {
      window.location.reload();
    });
  };

  // Removed auto-connect - user must click "Connect" button
  // This ensures MetaMask popup appears for explicit authorization

  const verifyNetwork = async () => {
    try {
      const isCorrect = await checkNetwork();
      setWrongNetwork(!isCorrect);
    } catch (err) {
      console.error('Error checking network:', err);
    }
  };

  const handleConnect = async () => {
    setError('');

    if (!isMetaMaskInstalled()) {
      setError('MetaMask is not installed. Please install MetaMask extension from metamask.io');
      window.open('https://metamask.io/download/', '_blank');
      return;
    }

    try {
      console.log('Connect button clicked, calling connectWallet...');
      const address = await connectWallet();
      console.log('Wallet connected:', address);
      onConnect(address);
      await verifyNetwork();
    } catch (err) {
      console.error('Error connecting wallet:', err);
      setError(err.message || 'Failed to connect wallet. Please try again.');
    }
  };

  const handleSwitchNetwork = async () => {
    setError('');
    try {
      await switchToSepolia();
      setWrongNetwork(false);
    } catch (err) {
      console.error('Error switching network:', err);
      setError(err.message || 'Failed to switch network');
    }
  };

  const disconnectWallet = () => {
    onConnect(null);
    setWrongNetwork(false);
  };

  if (account) {
    return (
      <div className="wallet-connected">
        <div className="wallet-info">
          <div className="wallet-status-row">
            <span className="wallet-status">
              {wrongNetwork ? '🔴 Wrong Network' : '🟢 Connected'}
            </span>
            <span className="network-badge">{contractConfig.networkName}</span>
          </div>
          <span className="wallet-address">
            {account.slice(0, 6)}...{account.slice(-4)}
          </span>
          <a 
            href={`https://sepolia.etherscan.io/address/${account}`}
            target="_blank"
            rel="noopener noreferrer"
            className="explorer-link"
          >
            View on Explorer ↗
          </a>
        </div>
        <div className="wallet-actions">
          {wrongNetwork && (
            <button className="switch-network-btn" onClick={handleSwitchNetwork}>
              Switch to Sepolia
            </button>
          )}
          <button className="disconnect-btn" onClick={disconnectWallet}>
            Disconnect
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="wallet-connect">
      <button 
        className="connect-btn" 
        onClick={handleConnect}
        type="button"
      >
        🦊 Connect MetaMask
      </button>
      {error && <div className="error-message">{error}</div>}
      {!isMetaMaskInstalled() && (
        <div className="warning-message">
          ⚠️ MetaMask not detected. 
          <a href="https://metamask.io/download/" target="_blank" rel="noopener noreferrer">
            Install MetaMask
          </a>
        </div>
      )}
      <div className="network-info">
        <p>Connect to <strong>{contractConfig.networkName}</strong></p>
        <a 
          href={contractConfig.explorerUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="contract-link"
        >
          View Contract on Etherscan ↗
        </a>
      </div>
    </div>
  );
};

export default WalletConnect;
