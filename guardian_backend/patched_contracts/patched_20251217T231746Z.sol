function vulnerableWithdraw(uint256 amount) external whenNotPaused {
    if (amount == 0) revert ZeroAmount();
    if (balances[msg.sender] < amount) revert InsufficientBalance();
    
    balances[msg.sender] -= amount;
    totalDeposits -= amount;
    
    (bool success, ) = msg.sender.call{value: amount}("");
    if (!success) revert TransferFailed();
}