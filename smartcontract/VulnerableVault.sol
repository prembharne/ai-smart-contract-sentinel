// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/security/PausableUpgradeable.sol";
import "./GuardPausable.sol";

/**
 * @title VulnerableVault
 * @notice A vulnerable vault contract with reentrancy vulnerability for demo purposes
 * @dev This contract is intentionally vulnerable to demonstrate Guardian Angel protection
 */
contract VulnerableVault is Initializable, UUPSUpgradeable, OwnableUpgradeable, PausableUpgradeable, GuardPausable {
    
    mapping(address => uint256) public balances;
    uint256 public totalDeposits;
    
    event Deposit(address indexed user, uint256 amount);
    event Withdraw(address indexed user, uint256 amount);
    event ReentrancyAttackDetected(address indexed attacker, uint256 amount);
    
    error InsufficientBalance();
    error ZeroAmount();
    error TransferFailed();
    
    function initialize(address initialOwner, address aiAgent) public initializer {
        __Ownable_init(initialOwner);
        __Pausable_init();
        __UUPSUpgradeable_init();
        _setAIAgent(aiAgent);
    }
    
    function deposit() external payable whenNotPaused {
        if (msg.value == 0) revert ZeroAmount();
        balances[msg.sender] += msg.value;
        totalDeposits += msg.value;
        emit Deposit(msg.sender, msg.value);
    }
    
    // VULNERABLE FUNCTION: Reentrancy vulnerability
    function withdraw(uint256 amount) external whenNotPaused {
        if (amount == 0) revert ZeroAmount();
        if (balances[msg.sender] < amount) revert InsufficientBalance();
        
        // VULNERABILITY: State update after external call
        balances[msg.sender] -= amount;
        totalDeposits -= amount;
        
        // External call that can be reentered
        (bool success, ) = msg.sender.call{value: amount}("");
        if (!success) revert TransferFailed();
        
        emit Withdraw(msg.sender, amount);
    }
    
    // Safe withdraw function (for comparison)
    function safeWithdraw(uint256 amount) external whenNotPaused {
        if (amount == 0) revert ZeroAmount();
        if (balances[msg.sender] < amount) revert InsufficientBalance();
        
        // Safe pattern: update state before external call
        balances[msg.sender] -= amount;
        totalDeposits -= amount;
        
        (bool success, ) = msg.sender.call{value: amount}("");
        if (!success) revert TransferFailed();
        
        emit Withdraw(msg.sender, amount);
    }
    
    function getBalance(address user) external view returns (uint256) {
        return balances[user];
    }
    
    function getContractBalance() external view returns (uint256) {
        return address(this).balance;
    }
    
    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}
    
    // Emergency functions for Guardian Angel
    function emergencyPause() external onlyOwner {
        _pause();
    }
    
    function emergencyUnpause() external onlyOwner {
        _unpause();
    }
    
    // Allow Guardian Angel to trigger pause
    function aiTriggerPause() external onlyAIAgent {
        _pause();
        emit AIPauseTriggered(msg.sender, block.timestamp);
    }
}