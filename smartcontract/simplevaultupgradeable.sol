// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/security/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/security/PausableUpgradeable.sol";


contract SimpleVaultUpgradeable is 
    Initializable,
    UUPSUpgradeable,
    OwnableUpgradeable,
    ReentrancyGuardUpgradeable,
    PausableUpgradeable
{

    
    ///  Mapping of user addresses to their ETH balance in the vault
    mapping(address => uint256) public balances;
    
    ///  Total amount of ETH deposited to all users
    uint256 public totalDeposits;
    

    
    ///  Emitted when a user deposits ETH into the vault
    event Deposit(address indexed user, uint256 amount);
    
    ///  Emitted when a user withdraws ETH from the vault
 event Withdraw(address indexed user, uint256 amount);
    
    ///  Emitted when the vulnerable function is triggered
     event VulnerabilityTriggered(address indexed user, string description);
    
    
    
    /// Error when user attempts to withdraw more than their balance
    error InsufficientBalance();
    
    /// Error when user attempts to deposit or withdraw zero amount
    error ZeroAmount();
    
    ///Error when ETH transfer fails
    error TransferFailed();
    
    
    
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }
    
    /// Initializes the upgradeable vault contract
     
    function initialize(address initialOwner) public initializer {
        __Ownable_init();
        __UUPSUpgradeable_init();
        __ReentrancyGuard_init();
        __Pausable_init();
        
        _transferOwnership(initialOwner);
    }
     
     /// function to Deposits ETH into the vault

    function deposit() external payable whenNotPaused {
        if (msg.value == 0) revert ZeroAmount();
        
        address sender = msg.sender; // Cache to save gas
        balances[sender] += msg.value;
        
        unchecked {
            // Safe: totalDeposits can't overflow in practice due to ETH supply limit
            totalDeposits += msg.value;
        }
        
        emit Deposit(sender, msg.value);
    }
    
    
     /// @notice Withdraws ETH from the vault with reentrancy protection
    
    function withdraw(uint256 amount) external whenNotPaused nonReentrant {
        if (amount == 0) revert ZeroAmount();
        
        address sender = msg.sender; // Cache to save gas
        uint256 currentBalance = balances[sender]; // Cache storage read
        
        if (currentBalance < amount) revert InsufficientBalance();
        
        // Effects: Update state before external call
        unchecked {
            // Safe: we already checked currentBalance >= amount
            balances[sender] = currentBalance - amount;
            totalDeposits -= amount;
        }
        
        // Interactions: External call after state updates
        (bool success, ) = sender.call{value: amount}("");
        if (!success) revert TransferFailed();
        
        emit Withdraw(sender, amount);
    }
    
    // ============ VULNERABLE FUNCTION - TESTNET ONLY ============
    
    /**
     * @notice INTENTIONALLY VULNERABLE WITHDRAW FUNCTION
     * @param amount Amount of ETH to withdraw
     * @dev  CRITICAL WARNING: This function is INTENTIONALLY VULNERABLE to reentrancy attacks
     * @dev DO NOT DEPLOY TO MAINNET - For local/testnet security demonstration ONLY
     * @dev Violates checks-effects-interactions by making external call before state update
     * @dev Allows attackers to recursively call this function and drain the vault
     * @dev Purpose: Generate suspicious transaction patterns for AI-based threat detection
     * 
     * ATTACK SCENARIO:
     * 1. Attacker contract calls vulnerableWithdraw()
     * 2. Vault sends ETH to attacker (external call)
     * 3. Attacker's receive() function calls vulnerableWithdraw() again
     * 4. Balance not yet updated, so check passes
     * 5. Repeat until vault is drained
     */
    function vulnerableWithdraw(uint256 amount) external whenNotPaused {
        if (amount == 0) revert ZeroAmount();
        if (balances[msg.sender] < amount) revert InsufficientBalance();
        
        emit VulnerabilityTriggered(
            msg.sender, 
            "Reentrancy vulnerability: External call before state update allows recursive withdrawal"
        );
        
        //  VULNERABILITY: External call BEFORE state update
        // This allows reentrancy attacks
        (bool success, ) = msg.sender.call{value: amount}("");
        if (!success) revert TransferFailed();
        
        //  VULNERABILITY: State update AFTER external call
        // By this time, attacker may have already re-entered
        balances[msg.sender] -= amount;
        totalDeposits -= amount;
        
        emit Withdraw(msg.sender, amount);
    }
    
   
    
    /// Gets the vault balance of a specific user(view function)
    
    function getBalance(address user) external view returns (uint256) {
        return balances[user];
    }
    
    /// @notice Gets the total ETH held in the contract
    
    function getContractBalance() external view returns (uint256) {
        return address(this).balance;
    }
    
    /// Gets the total deposits tracked by the contract
     
    function getTotalDeposits() external view returns (uint256) {
        return totalDeposits;
    }
    
    
    /// Pauses all deposit and withdraw operations(Admin cha function)
    
    function pause() external onlyOwner {
        _pause();
    }
    
    /// Unpauses all operations
    
    function unpause() external onlyOwner {
        _unpause();
    }
    
    
    
     /// Authorizes contract upgrades (required by UUPS pattern)
   
    function _authorizeUpgrade(address newImplementation) 
        internal 
        override 
        onlyOwner 
    {}
    
 
    
    
     /// Receives ETH sent directly to the contract
     
    receive() external payable {
        // Reuse deposit logic to avoid code duplication
        if (msg.value == 0) revert ZeroAmount();
        
        address sender = msg.sender;
        balances[sender] += msg.value;
        
        unchecked {
            totalDeposits += msg.value;
        }
        
        emit Deposit(sender, msg.value);
    }
}