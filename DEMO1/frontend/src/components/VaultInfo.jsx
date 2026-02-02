import React from 'react';
import { ethers } from 'ethers';
import './VaultInfo.css';
import { getContractConfig } from '../utils/contract';

const VaultInfo = ({ vaultBalance, userBalance, isPaused, userDeposit }) => {
  const contractConfig = getContractConfig();

  const formatEth = (wei) => {
    try {
      return parseFloat(ethers.formatEther(wei)).toFixed(4);
    } catch {
      return '0.0000';
    }
  };

  return (
    <>
      <div className="contract-info-banner">
        <div className="contract-address">
          <span className="label">📜 Vault Contract:</span>
          <code>{contractConfig.address}</code>
          <a 
            href={contractConfig.explorerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="view-contract-btn"
          >
            View on Etherscan ↗
          </a>
        </div>
      </div>

      <div className="vault-info">
        <div className="info-card">
          <div className="info-label">💰 Total Vault Balance</div>
          <div className="info-value">{formatEth(vaultBalance)} ETH</div>
          <div className="info-subtext">All deposits combined</div>
        </div>

        <div className="info-card">
          <div className="info-label">👤 Your Wallet Balance</div>
          <div className="info-value">{formatEth(userBalance)} ETH</div>
          <div className="info-subtext">Available to deposit</div>
        </div>

        <div className="info-card">
          <div className="info-label">📥 Your Vault Deposit</div>
          <div className="info-value">{formatEth(userDeposit || 0)} ETH</div>
          <div className="info-subtext">Available to withdraw</div>
        </div>

        <div className="info-card">
          <div className="info-label">🔐 Vault Status</div>
          <div className={`info-value status ${isPaused ? 'paused' : 'active'}`}>
            {isPaused ? '⏸️ PAUSED' : '✅ ACTIVE'}
          </div>
          <div className="info-subtext">
            {isPaused ? 'Guardian AI Protection' : 'Ready for operations'}
          </div>
        </div>
      </div>
    </>
  );
};

export default VaultInfo;
