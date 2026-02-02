import React, { useState } from 'react';
import { ethers } from 'ethers';
import './WithdrawForm.css';
import { getVaultContract } from '../utils/contract';

const WithdrawForm = ({ onWithdraw, disabled, userDeposit }) => {
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const formatEth = (wei) => {
    try {
      return parseFloat(ethers.formatEther(wei || 0)).toFixed(4);
    } catch {
      return '0.0000';
    }
  };

  const maxWithdraw = () => {
    if (userDeposit && userDeposit !== '0') {
      setAmount(ethers.formatEther(userDeposit));
    }
  };

  const handleWithdraw = async (e) => {
    e.preventDefault();
    setMessage('');

    if (!amount || parseFloat(amount) <= 0) {
      setMessage('Please enter a valid amount');
      return;
    }

    setLoading(true);

    try {
      const contract = await getVaultContract(true); // true = with signer
      const value = ethers.parseEther(amount);

      const tx = await contract.withdraw(value);
      setMessage('⏳ Transaction submitted...');

      await tx.wait();
      setMessage('✅ Withdrawal successful!');
      setAmount('');
      
      if (onWithdraw) {
        await onWithdraw(amount);
      }

      setTimeout(() => setMessage(''), 3000);
    } catch (error) {
      console.error('Withdraw error:', error);
      setMessage(`❌ Error: ${error.message || 'Transaction failed'}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="form-card">
      <h3 className="form-title">💸 Withdraw</h3>
      <div className="balance-info">
        <span>Your Deposit: <strong>{formatEth(userDeposit)} ETH</strong></span>
        {userDeposit && userDeposit !== '0' && (
          <button type="button" onClick={maxWithdraw} className="max-btn">
            MAX
          </button>
        )}
      </div>
      <form onSubmit={handleWithdraw}>
        <input
          type="number"
          step="0.001"
          min="0"
          placeholder="Amount in ETH"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          disabled={disabled || loading}
          className="form-input"
        />
        <button
          type="submit"
          disabled={disabled || loading || !userDeposit || userDeposit === '0'}
          className="form-button withdraw-btn"
        >
          {loading ? '⏳ Processing...' : '💸 Withdraw'}
        </button>
      </form>
      {message && <div className={`form-message ${message.includes('✅') ? 'success' : message.includes('❌') ? 'error' : ''}`}>{message}</div>}
    </div>
  );
};

export default WithdrawForm;
