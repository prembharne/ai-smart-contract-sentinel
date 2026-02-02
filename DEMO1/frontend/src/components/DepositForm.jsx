import React, { useState } from 'react';
import { ethers } from 'ethers';
import './DepositForm.css';
import { getVaultContract } from '../utils/contract';

const DepositForm = ({ onDeposit, disabled }) => {
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const handleDeposit = async (e) => {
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

      const tx = await contract.deposit({ value });
      setMessage('⏳ Transaction submitted...');

      await tx.wait();
      setMessage('✅ Deposit successful!');
      setAmount('');
      
      if (onDeposit) {
        await onDeposit(amount);
      }

      setTimeout(() => setMessage(''), 3000);
    } catch (error) {
      console.error('Deposit error:', error);
      setMessage(`❌ Error: ${error.message || 'Transaction failed'}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="form-card">
      <h3 className="form-title">💵 Deposit</h3>
      <form onSubmit={handleDeposit}>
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
          disabled={disabled || loading}
          className="form-button deposit-btn"
        >
          {loading ? '⏳ Processing...' : '💰 Deposit'}
        </button>
      </form>
      {message && <div className={`form-message ${message.includes('✅') ? 'success' : message.includes('❌') ? 'error' : ''}`}>{message}</div>}
    </div>
  );
};

export default DepositForm;
