// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";

/**
 * @title VulnerableVault
 * @notice INTENTIONALLY VULNERABLE DeFi Vault - For Demo/Testing Only
 * @dev This contract has a deliberate reentrancy vulnerability in withdraw()
 *      Features:
 *      - UUPS Upgradeable (Guardian AI can deploy patched version)
 *      - Pausable (Guardian AI can pause on attack detection)
 *      - Reentrancy vulnerable withdraw (for demo purposes)
 * 
 * WARNING: DO NOT USE IN PRODUCTION - VULNERABLE BY DESIGN
 */
contract VulnerableVault is 
    Initializable,
    UUPSUpgradeable,
    OwnableUpgradeable,
    PausableUpgradeable
{
    // ============ Storage ============
    
    /// @notice Mapping of user addresses to their deposited ETH balance
    mapping(address => uint256) public balances;
    
    /// @notice Total ETH deposited across all users
    uint256 public totalDeposits;
    
    /// @notice Contract version for upgrade tracking
    string public version;

    // ============ Events ============
    
    /// @notice Emitted when ETH is deposited
    event Deposit(address indexed user, uint256 amount);
    
    /// @notice Emitted when ETH is withdrawn
    event Withdraw(address indexed user, uint256 amount);
    
    /// @notice Emitted when contract is paused by Guardian
    event GuardianPaused(address indexed guardian, string reason);
    
    /// @notice Emitted when contract is unpaused
    event GuardianUnpaused(address indexed guardian);
    
    /// @notice Emitted on upgrade
    event Upgraded(string newVersion);

    // ============ Errors ============
    
    error InsufficientBalance();
    error ZeroAmount();
    error TransferFailed();

    // ============ Initializer ============
    
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }
    
    /**
     * @notice Initialize the vault
     * @param initialOwner Address that will own the contract (can pause/upgrade)
     */
    function initialize(address initialOwner) public initializer {
        __Ownable_init(initialOwner);
        __UUPSUpgradeable_init();
        __Pausable_init();
        
        version = "1.0.0-vulnerable";
    }

    // ============ Core Functions ============
    
    /**
     * @notice Deposit ETH into the vault
     * @dev Safe function - no reentrancy risk
     */
    function deposit() external payable whenNotPaused {
        if (msg.value == 0) revert ZeroAmount();
        
        balances[msg.sender] += msg.value;
        totalDeposits += msg.value;
        
        emit Deposit(msg.sender, msg.value);
    }
    
    /**
     * @notice Withdraw ETH from the vault
     * @param amount Amount of ETH to withdraw
     * 
     * @dev ⚠️ INTENTIONALLY VULNERABLE TO REENTRANCY ⚠️
     *      - External call is made BEFORE state update
     *      - Attacker can re-enter and drain funds
     *      - Guardian AI should detect and pause this
     */
    function withdraw(uint256 amount) external whenNotPaused {
        if (amount == 0) revert ZeroAmount();
        if (balances[msg.sender] < amount) revert InsufficientBalance();
        
        // ⚠️ VULNERABILITY: External call BEFORE state update
        // This allows reentrancy attacks!
        (bool success, ) = msg.sender.call{value: amount}("");
        if (!success) revert TransferFailed();
        
        // ⚠️ VULNERABILITY: State updated AFTER external call
        // By this point, attacker has already re-entered and drained more
        // Using unchecked to allow the underflow (makes attack more dramatic)
        unchecked {
            balances[msg.sender] -= amount;
            totalDeposits -= amount;
        }
        
        emit Withdraw(msg.sender, amount);
    }

    // ============ View Functions ============
    
    /**
     * @notice Get the vault's total ETH balance
     */
    function getVaultBalance() external view returns (uint256) {
        return address(this).balance;
    }
    
    /**
     * @notice Get a user's deposited balance
     */
    function getUserBalance(address user) external view returns (uint256) {
        return balances[user];
    }

    // ============ Guardian AI Functions ============
    
    /**
     * @notice Emergency pause - callable by owner (Guardian AI)
     * @param reason Reason for pausing (logged for transparency)
     */
    function emergencyPause(string calldata reason) external onlyOwner {
        _pause();
        emit GuardianPaused(msg.sender, reason);
    }
    
    /**
     * @notice Unpause contract - callable by owner
     */
    function unpause() external onlyOwner {
        _unpause();
        emit GuardianUnpaused(msg.sender);
    }

    // ============ UUPS Upgrade ============
    
    /**
     * @notice Authorize upgrade - only owner can upgrade
     * @dev Required by UUPS pattern
     */
    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}

    // ============ Receive ETH ============
    
    /**
     * @notice Accept direct ETH transfers as deposits
     */
    receive() external payable {
        if (msg.value > 0) {
            balances[msg.sender] += msg.value;
            totalDeposits += msg.value;
            emit Deposit(msg.sender, msg.value);
        }
    }
}
