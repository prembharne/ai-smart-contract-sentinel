import React, { useState, useEffect } from 'react';
import './App.css';
import WalletConnect from './components/WalletConnect';
import VaultInfo from './components/VaultInfo';
import DepositForm from './components/DepositForm';
import WithdrawForm from './components/WithdrawForm';
import { getProvider, getVaultContract, checkNetwork } from './utils/contract';

function App() {
  const [account, setAccount] = useState(null);
  const [vaultBalance, setVaultBalance] = useState('0');
  const [userBalance, setUserBalance] = useState('0');
  const [userDeposit, setUserDeposit] = useState('0');
  const [loading, setLoading] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (account) {
      loadAllData();
      // Refresh every 10 seconds
      const interval = setInterval(() => {
        loadAllData();
      }, 10000);
      return () => clearInterval(interval);
    }
  }, [account]);

  const loadAllData = async () => {
    try {
      // Check network first
      const isCorrectNetwork = await checkNetwork();
      if (!isCorrectNetwork) {
        setError('Please switch to Sepolia network');
        return;
      }
      
      setError('');
      await Promise.all([
        loadVaultData(),
        loadUserBalance(),
        loadUserDeposit()
      ]);
    } catch (error) {
      console.error('Error loading data:', error);
      setError('Failed to load data. Please refresh.');
    }
  };

  const loadVaultData = async () => {
    try {
      const contract = await getVaultContract();
      const balance = await contract.getVaultBalance();
      setVaultBalance(balance.toString());
      
      const paused = await contract.paused();
      setIsPaused(paused);
    } catch (error) {
      console.error('Error loading vault data:', error);
      throw error;
    }
  };

  const loadUserBalance = async () => {
    try {
      const provider = getProvider();
      const balance = await provider.getBalance(account);
      setUserBalance(balance.toString());
    } catch (error) {
      console.error('Error loading user balance:', error);
      throw error;
    }
  };

  const loadUserDeposit = async () => {
    try {
      const contract = await getVaultContract();
      const deposit = await contract.balances(account);
      setUserDeposit(deposit.toString());
    } catch (error) {
      console.error('Error loading user deposit:', error);
      throw error;
    }
  };

  const handleDeposit = async () => {
    setLoading(true);
    try {
      // Wait a bit for transaction to confirm
      await new Promise(resolve => setTimeout(resolve, 2000));
      await loadAllData();
    } finally {
      setLoading(false);
    }
  };

  const handleWithdraw = async () => {
    setLoading(true);
    try {
      // Wait a bit for transaction to confirm
      await new Promise(resolve => setTimeout(resolve, 2000));
      await loadAllData();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app">
      <div className="container">
        <header className="header">
          <h1>🛡️ Guardian Vault</h1>
          <p className="subtitle">Secure DeFi Vault Demo</p>
        </header>

        <WalletConnect account={account} onConnect={setAccount} />

        {error && (
          <div className="error-banner">
            ⚠️ {error}
          </div>
        )}

        {account && !error && (
          <>
            <VaultInfo
              vaultBalance={vaultBalance}
              userBalance={userBalance}
              userDeposit={userDeposit}
              isPaused={isPaused}
            />

            <div className="actions-grid">
              <DepositForm
                onDeposit={handleDeposit}
                disabled={loading || isPaused}
              />
              <WithdrawForm
                onWithdraw={handleWithdraw}
                disabled={loading || isPaused}
                userDeposit={userDeposit}
              />
            </div>

            {isPaused && (
              <div className="pause-warning">
                🛡️ <strong>Guardian AI Protection Active</strong><br/>
                Vault is currently PAUSED due to detected suspicious activity.<br/>
                All deposit and withdraw operations are disabled.
              </div>
            )}

            {loading && (
              <div className="loading-overlay">
                <div className="loading-spinner">⏳ Processing transaction...</div>
              </div>
            )}
          </>
        )}

        <footer className="footer">
          <p>Guardian Angel - Reentrancy Protection Demo</p>
        </footer>
      </div>
    </div>
  );
}

export default App;
