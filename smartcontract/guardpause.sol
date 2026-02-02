// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";

/**
 * @title GuardPausable
 * @notice Centralized pause/unpause logic with AI agent integration
 * @dev Upgradeable contract using UUPS proxy pattern
 * @custom:security-contact your-email@example.com
 */
contract GuardPausable is Initializable, OwnableUpgradeable, UUPSUpgradeable {
    
    
    bool private _paused;
    
    /// AI agent authorized to trigger auto-pausew
    address public aiAgent;
    
    // ============ Events ============
    
    
    event AIPauseTriggered(address indexed agent, uint256 timestamp);
    event OwnerPaused(address indexed owner, uint256 timestamp);
    event OwnerUnpaused(address indexed owner, uint256 timestamp);
    event AIAgentUpdated(address indexed oldAgent, address indexed newAgent, address indexed updatedBy);
    
    
    ///  Throws error when attempting to call a function while paused
    error EnforcedPause();
    
    ///  Throws error when attempting to call a function while not paused
    error ExpectedPause();
    
    ///  Throws when unauthorized address attempts to call aiAutoPause
    error UnauthorizedAIAgent();
    
    ///  Throws when trying to set AI agent to zero address
    error InvalidAIAgent();
    

    
    /**
     modifier to ensure that Function tewha ch work hoil jewha pause nasel
     */
    modifier whenNotPaused() {
        if (_paused) revert EnforcedPause();
        _;
    }
    
    /**
     * @notice Modifier to make a function callable only when the contract is paused
     * @dev Use this modifier on admin-only maintenance functions
     */
    modifier whenPaused() {
        if (!_paused) revert ExpectedPause();
        _;
    }
    
    /**
     * @notice Modifier to restrict function access to the authorized AI agent only
     */
    modifier onlyAIAgent() {
        if (msg.sender != aiAgent) revert UnauthorizedAIAgent();
        _;
    }
    
    // ============ Constructor ============
    
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }
    
    // ============ Initializer ============
    
    /**
     * Initialize the contract with owner and AI agent
      _initialOwner Address that will own the contract
      _aiAgent Address of the AI agent authorized for auto-pause
     * @dev This replaces the constructor for upgradeable contracts
     */
    function initialize(address _initialOwner, address _aiAgent) public initializer {
        require(_initialOwner != address(0), "Invalid owner address");
        require(_aiAgent != address(0), "Invalid AI agent address");
        
        __Ownable_init();
        __UUPSUpgradeable_init();
        
        _transferOwnership(_initialOwner);
        aiAgent = _aiAgent;
        // _paused is already false by default, no need to set explicitly
    }
    
    
    
    /**
     * @notice Allows AI agent to automatically pause the system
     * @dev Can only be called by the authorized AI agent address
     * @dev Emits AIPauseTriggered event for audit trail
     */
    function aiAutoPause() external onlyAIAgent whenNotPaused {
        address sender = msg.sender; // Cache to save gas
        _paused = true;
        emit AIPauseTriggered(sender, block.timestamp);
    }
    
    /**
     * @notice Allows owner to manually pause the system
     * @dev Can only be called by contract owner
     * @dev Emits OwnerPaused event for audit trail
     */
    function ownerPause() external onlyOwner whenNotPaused {
        address sender = msg.sender; // Cache to save gas
        _paused = true;
        emit OwnerPaused(sender, block.timestamp);
    }
    
    /**
     * @notice Allows owner to unpause the system
     * @dev Can only be called by contract owner
     * @dev Emits OwnerUnpaused event for audit trail
     */
    function ownerUnpause() external onlyOwner whenPaused {
        address sender = msg.sender; // Cache to save gas
        _paused = false;
        emit OwnerUnpaused(sender, block.timestamp);
    }
    
    /**
     * @notice Updates the authorized AI agent address
     * @param newAgent New AI agent address to authorize
     * @dev Can only be called by contract owner
     * @dev Emits AIAgentUpdated event for audit trail
     */
    function updateAIAgent(address newAgent) external onlyOwner {
        if (newAgent == address(0)) {
            revert InvalidAIAgent();
        }
        
        address oldAgent = aiAgent;
        aiAgent = newAgent;
        
        emit AIAgentUpdated(oldAgent, newAgent, msg.sender);
    }
    

    
    /**
      Returns the current pause state
      bool True if paused, nahitr false 
     */
    function paused() external view returns (bool) {
        return _paused;
    }
    
    
    /**
     Authorizes contract upgrades
      newImplementation Address of the new implementation contract
      Required by UUPSUpgradeable - restricts upgrades to owner only
     */
    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}
}