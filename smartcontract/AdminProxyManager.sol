// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";

/**
 * @title AdminProxyManager
 * @notice Centralized admin control for managing upgrades, ownership transfers,
 *         and AI agent configuration across the Guardian Angel system.
 * @dev This contract provides explicit on-chain controls for:
 *      - Authorizing contract upgrades
 *      - Managing AI agent addresses
 *      - Transferring ownership to multisig or DAO
 *      - Emergency controls and governance hooks
 */
contract AdminProxyManager is Initializable, OwnableUpgradeable, UUPSUpgradeable {
    
    // ============================================
    // STATE VARIABLES
    // ============================================>
    
    
    /// @notice Mapping of contract addresses to their authorized AI agents
    mapping(address => address) public contractToAIAgent;
    
    /// @notice Mapping to track which contracts are managed by this admin
    mapping(address => bool) public managedContracts;
    
    /// @notice Address of the multisig or DAO that can take over admin rights
    address public proposedNewAdmin;
    
    /// @notice Timestamp when ownership transfer was proposed
    uint256 public ownershipTransferProposedAt;
    
    /// @notice Timelock period (in seconds) before ownership transfer can be executed
    uint256 public constant OWNERSHIP_TRANSFER_DELAY = 2 days;
    
    // ============================================
    // EVENTS
    // ============================================
    
    event UpgradeAuthorized(
        address indexed proxy,
        address indexed newImplementation,
        address indexed authorizer,
        uint256 timestamp
    );
    
    event AIAgentUpdated(
        address indexed contractAddress,
        address indexed oldAgent,
        address indexed newAgent,
        uint256 timestamp
    );
    
    event ContractAdded(
        address indexed contractAddress,
        address indexed aiAgent,
        uint256 timestamp
    );
    
    event ContractRemoved(
        address indexed contractAddress,
        uint256 timestamp
    );
    
    event OwnershipTransferProposed(
        address indexed currentOwner,
        address indexed proposedOwner,
        uint256 timestamp,
        uint256 executeAfter
    );
    
    event OwnershipTransferExecuted(
        address indexed oldOwner,
        address indexed newOwner,
        uint256 timestamp
    );
    
    event OwnershipTransferCancelled(
        address indexed proposedOwner,
        uint256 timestamp
    );
    
    event EmergencyActionExecuted(
        address indexed target,
        string action,
        address indexed executor,
        uint256 timestamp
    );
    
    // ============================================
    // ERRORS
    // ============================================
    
    error ContractNotManaged(address contractAddress);
    error ContractAlreadyManaged(address contractAddress);
    error InvalidAIAgent(address agent);
    error InvalidContract(address contractAddress);
    error OwnershipTransferNotProposed();
    error OwnershipTransferTooEarly(uint256 currentTime, uint256 executeAfter);
    error InvalidNewAdmin(address newAdmin);
    
    // ============================================
    // INITIALIZER
    // ============================================
    
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }
    
    /**
     * @notice Initialize the AdminProxyManager
     * @param initialOwner Address of the initial owner/admin
     */
    function initialize(address initialOwner) public initializer {
        __Ownable_init();
        __UUPSUpgradeable_init();
        
        _transferOwnership(initialOwner);
    }
    
    // ============================================
    // CORE ADMIN FUNCTIONS
    // ============================================
    
    /**
     * @notice Add a contract to be managed by this admin
     * @param contractAddress Address of the contract to manage
     * @param aiAgent Address of the AI agent for this contract
     */
    function addManagedContract(
        address contractAddress,
        address aiAgent
    ) external onlyOwner {
        if (contractAddress == address(0)) revert InvalidContract(contractAddress);
        if (aiAgent == address(0)) revert InvalidAIAgent(aiAgent);
        if (managedContracts[contractAddress]) revert ContractAlreadyManaged(contractAddress);
        
        managedContracts[contractAddress] = true;
        contractToAIAgent[contractAddress] = aiAgent;
        
        emit ContractAdded(contractAddress, aiAgent, block.timestamp);
    }
    
    /**
     * @notice Remove a contract from being managed
     * @param contractAddress Address of the contract to remove
     */
    function removeManagedContract(address contractAddress) external onlyOwner {
        if (!managedContracts[contractAddress]) revert ContractNotManaged(contractAddress);
        
        managedContracts[contractAddress] = false;
        delete contractToAIAgent[contractAddress];
        
        emit ContractRemoved(contractAddress, block.timestamp);
    }
    
    /**
     * @notice Update the AI agent address for a specific contract
     * @param contractAddress Address of the managed contract
     * @param newAgent Address of the new AI agent
     * @dev This calls updateAIAgent() on the target contract if it has that function
     */
    function setAIAgentOnContract(
        address contractAddress,
        address newAgent
    ) external onlyOwner {
        if (!managedContracts[contractAddress]) revert ContractNotManaged(contractAddress);
        if (newAgent == address(0)) revert InvalidAIAgent(newAgent);
        
        address oldAgent = contractToAIAgent[contractAddress]; // Cache storage read
        contractToAIAgent[contractAddress] = newAgent;
        
        // Call the target contract to update its AI agent.
        // Must be invoked as the owner of the target contract.
        (bool success, ) = contractAddress.call(
            abi.encodeWithSignature("updateAIAgent(address)", newAgent)
        );
        require(success, "Failed to update AI agent on target contract");
        
        emit AIAgentUpdated(contractAddress, oldAgent, newAgent, block.timestamp);
    }
    
    /**
     * @notice Authorize an upgrade for a UUPS proxy contract
     * @param proxy Address of the proxy contract
     * @param newImplementation Address of the new implementation
     * @dev This function provides explicit on-chain record of upgrade authorization
     */
    function authorizeUpgrade(
        address proxy,
        address newImplementation
    ) external onlyOwner {
        if (!managedContracts[proxy]) revert ContractNotManaged(proxy);
        if (newImplementation == address(0)) revert InvalidContract(newImplementation);
        
        address sender = msg.sender; // Cache to save gas
        
        emit UpgradeAuthorized(proxy, newImplementation, sender, block.timestamp);
        
        // Note: The actual upgrade is performed using OpenZeppelin's upgrade plugin
        // This function serves as an on-chain authorization record and governance hook
    }
    
    // ============================================
    // OWNERSHIP TRANSFER (TIMELOCK)
    // ============================================
    
    /**
     * @notice Propose a new admin (for multisig or DAO takeover)
     * @param newAdmin Address of the proposed new admin
     */
    function proposeOwnershipTransfer(address newAdmin) external onlyOwner {
        if (newAdmin == address(0)) revert InvalidNewAdmin(newAdmin);
        
        proposedNewAdmin = newAdmin;
        ownershipTransferProposedAt = block.timestamp;
        
        emit OwnershipTransferProposed(
            owner(),
            newAdmin,
            block.timestamp,
            block.timestamp + OWNERSHIP_TRANSFER_DELAY
        );
    }
    
    /**
     * @notice Execute the ownership transfer after timelock period
     * @dev Can only be called after OWNERSHIP_TRANSFER_DELAY has passed
     */
    function executeOwnershipTransfer() external onlyOwner {
        address proposed = proposedNewAdmin; // Cache storage read
        if (proposed == address(0)) revert OwnershipTransferNotProposed();
        
        uint256 proposedAt = ownershipTransferProposedAt; // Cache storage read
        uint256 executeAfter = proposedAt + OWNERSHIP_TRANSFER_DELAY;
        
        if (block.timestamp < executeAfter) {
            revert OwnershipTransferTooEarly(block.timestamp, executeAfter);
        }
        
        address oldOwner = owner();
        
        // Reset proposal
        proposedNewAdmin = address(0);
        ownershipTransferProposedAt = 0;
        
        // Transfer ownership
        _transferOwnership(proposed);
        
        emit OwnershipTransferExecuted(oldOwner, proposed, block.timestamp);
    }
    
    /**
     * @notice Cancel a proposed ownership transfer
     */
    function cancelOwnershipTransfer() external onlyOwner {
        address proposed = proposedNewAdmin; // Cache storage read
        if (proposed == address(0)) revert OwnershipTransferNotProposed();
        
        proposedNewAdmin = address(0);
        ownershipTransferProposedAt = 0;
        
        emit OwnershipTransferCancelled(proposed, block.timestamp);
    }
    
    // ============================================
    // EMERGENCY CONTROLS
    // ============================================
    
    /**
     * @notice Emergency pause a managed contract
     * @param contractAddress Address of the contract to pause
     * @dev Calls pause() or ownerPause() on the target contract
     */
    function emergencyPause(address contractAddress) external onlyOwner {
        if (!managedContracts[contractAddress]) revert ContractNotManaged(contractAddress);
        
        // Try pause() first (for Vault), then ownerPause() (for GuardPausable)
        (bool success, ) = contractAddress.call(abi.encodeWithSignature("pause()"));

        if (!success) {
            (success, ) = contractAddress.call(abi.encodeWithSignature("ownerPause()"));
        }
        
        require(success, "Failed to pause contract");
        
        emit EmergencyActionExecuted(
            contractAddress,
            "EMERGENCY_PAUSE",
            msg.sender,
            block.timestamp
        );
    }
    
    /**
     * @notice Emergency unpause a managed contract
     * @param contractAddress Address of the contract to unpause
     * @dev Calls unpause() or ownerUnpause() on the target contract
     */
    function emergencyUnpause(address contractAddress) external onlyOwner {
        if (!managedContracts[contractAddress]) revert ContractNotManaged(contractAddress);
        
        // Try unpause() first (for Vault), then ownerUnpause() (for GuardPausable)
        (bool success, ) = contractAddress.call(abi.encodeWithSignature("unpause()"));

        if (!success) {
            (success, ) = contractAddress.call(abi.encodeWithSignature("ownerUnpause()"));
        }
        
        require(success, "Failed to unpause contract");
        
        emit EmergencyActionExecuted(
            contractAddress,
            "EMERGENCY_UNPAUSE",
            msg.sender,
            block.timestamp
        );
    }
    
    // ============================================
    // VIEW FUNCTIONS
    // ============================================
    
    /**
     * @notice Check if a contract is managed by this admin
     * @param contractAddress Address to check
     * @return bool True if managed, false otherwise
     */
    function isManaged(address contractAddress) external view returns (bool) {
        return managedContracts[contractAddress];
    }
    
    /**
     * @notice Get the AI agent for a managed contract
     * @param contractAddress Address of the contract
     * @return address Address of the AI agent
     */
    function getAIAgent(address contractAddress) external view returns (address) {
        return contractToAIAgent[contractAddress];
    }
    
    /**
     * @notice Get remaining time until ownership transfer can be executed
     * @return uint256 Seconds remaining (0 if ready or no transfer proposed)
     */
    function getOwnershipTransferDelay() external view returns (uint256) {
        if (proposedNewAdmin == address(0)) return 0;
        
        uint256 executeAfter = ownershipTransferProposedAt + OWNERSHIP_TRANSFER_DELAY;
        if (block.timestamp >= executeAfter) return 0;
        
        return executeAfter - block.timestamp;
    }
    
    // ============================================
    // UPGRADE AUTHORIZATION
    // ============================================
    
    /**
     * @notice Authorize upgrade of this contract
     * @param newImplementation Address of new implementation
     * @dev Required by UUPSUpgradeable, only owner can upgrade
     */
    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}
}
