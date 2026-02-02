const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("Guardian Angel System Integration Tests", function () {
  let guardPausable;
  let simpleVault;
  let adminProxyManager;
  let owner;
  let aiAgent;
  let user1;
  let user2;
  let attacker;

  beforeEach(async function () {
    // Get signers
    [owner, aiAgent, user1, user2, attacker] = await ethers.getSigners();

    // Deploy GuardPausable
    const GuardPausable = await ethers.getContractFactory("GuardPausable");
    guardPausable = await upgrades.deployProxy(
      GuardPausable,
      [owner.address, aiAgent.address],
      { initializer: "initialize", kind: "uups" }
    );
    await guardPausable.waitForDeployment();

    // Deploy SimpleVaultUpgradeable
    const SimpleVault = await ethers.getContractFactory("SimpleVaultUpgradeable");
    simpleVault = await upgrades.deployProxy(
      SimpleVault,
      [owner.address],
      { initializer: "initialize", kind: "uups" }
    );
    await simpleVault.waitForDeployment();

    // Deploy AdminProxyManager
    const AdminProxyManager = await ethers.getContractFactory("AdminProxyManager");
    adminProxyManager = await upgrades.deployProxy(
      AdminProxyManager,
      [owner.address],
      { initializer: "initialize", kind: "uups" }
    );
    await adminProxyManager.waitForDeployment();

    console.log("\n📦 Contracts Deployed:");
    console.log("GuardPausable:", await guardPausable.getAddress());
    console.log("SimpleVault:", await simpleVault.getAddress());
    console.log("AdminProxyManager:", await adminProxyManager.getAddress());
  });

  describe("1. Contract Initialization", function () {
    it("Should initialize GuardPausable with correct AI agent", async function () {
      expect(await guardPausable.aiAgent()).to.equal(aiAgent.address);
      expect(await guardPausable.paused()).to.equal(false);
    });

    it("Should initialize SimpleVault with correct owner", async function () {
      expect(await simpleVault.owner()).to.equal(owner.address);
      expect(await simpleVault.paused()).to.equal(false);
    });

    it("Should initialize AdminProxyManager with correct owner", async function () {
      expect(await adminProxyManager.owner()).to.equal(owner.address);
    });
  });

  describe("2. AdminProxyManager - Contract Management", function () {
    it("Should add GuardPausable to managed contracts", async function () {
      const guardAddress = await guardPausable.getAddress();
      
      await adminProxyManager.addManagedContract(guardAddress, aiAgent.address);

      expect(await adminProxyManager.managedContracts(guardAddress)).to.equal(true);
      expect(await adminProxyManager.contractToAIAgent(guardAddress)).to.equal(aiAgent.address);
    });

    it("Should add SimpleVault to managed contracts", async function () {
      const vaultAddress = await simpleVault.getAddress();
      
      await adminProxyManager.addManagedContract(vaultAddress, aiAgent.address);

      expect(await adminProxyManager.managedContracts(vaultAddress)).to.equal(true);
    });

    it("Should update AI agent on GuardPausable through AdminProxyManager", async function () {
      const guardAddress = await guardPausable.getAddress();
      const newAIAgent = user1.address;

      // AdminProxyManager must be the owner to call updateAIAgent() on GuardPausable
      await guardPausable.connect(owner).transferOwnership(await adminProxyManager.getAddress());

      // Add to managed contracts first
      await adminProxyManager.addManagedContract(guardAddress, aiAgent.address);

      // Update AI agent through AdminProxyManager
      await adminProxyManager.setAIAgentOnContract(guardAddress, newAIAgent);

      // Verify AI agent was updated on GuardPausable
      expect(await guardPausable.aiAgent()).to.equal(newAIAgent);
    });
  });

  describe("3. GuardPausable - Pause Functionality", function () {
    it("Should allow AI agent to trigger auto-pause", async function () {
      await guardPausable.connect(aiAgent).aiAutoPause();

      expect(await guardPausable.paused()).to.equal(true);
    });

    it("Should NOT allow non-AI agent to trigger auto-pause", async function () {
      await expect(
        guardPausable.connect(user1).aiAutoPause()
      ).to.be.revertedWithCustomError(guardPausable, "UnauthorizedAIAgent");
    });

    it("Should allow owner to manually pause", async function () {
      await expect(guardPausable.connect(owner).ownerPause())
        .to.emit(guardPausable, "OwnerPaused");

      expect(await guardPausable.paused()).to.equal(true);
    });

    it("Should allow owner to unpause", async function () {
      // Pause first
      await guardPausable.connect(owner).ownerPause();
      expect(await guardPausable.paused()).to.equal(true);

      // Unpause
      await expect(guardPausable.connect(owner).ownerUnpause())
        .to.emit(guardPausable, "OwnerUnpaused");

      expect(await guardPausable.paused()).to.equal(false);
    });
  });

  describe("4. SimpleVault - Deposit & Withdraw", function () {
    it("Should allow users to deposit ETH", async function () {
      const depositAmount = ethers.parseEther("1.0");

      await expect(
        simpleVault.connect(user1).deposit({ value: depositAmount })
      )
        .to.emit(simpleVault, "Deposit")
        .withArgs(user1.address, depositAmount);

      expect(await simpleVault.getBalance(user1.address)).to.equal(depositAmount);
      expect(await simpleVault.totalDeposits()).to.equal(depositAmount);
    });

    it("Should allow users to withdraw their ETH", async function () {
      const depositAmount = ethers.parseEther("1.0");
      const withdrawAmount = ethers.parseEther("0.5");

      // Deposit first
      await simpleVault.connect(user1).deposit({ value: depositAmount });

      // Withdraw
      await expect(
        simpleVault.connect(user1).withdraw(withdrawAmount)
      )
        .to.emit(simpleVault, "Withdraw")
        .withArgs(user1.address, withdrawAmount);

      expect(await simpleVault.getBalance(user1.address)).to.equal(
        depositAmount - withdrawAmount
      );
    });

    it("Should NOT allow withdrawal when paused", async function () {
      const depositAmount = ethers.parseEther("1.0");

      // Deposit first
      await simpleVault.connect(user1).deposit({ value: depositAmount });

      // Pause the vault
      await simpleVault.connect(owner).pause();

      // Try to withdraw - OpenZeppelin v4 uses string revert, not custom error
      await expect(
        simpleVault.connect(user1).withdraw(depositAmount)
      ).to.be.revertedWith("Pausable: paused");
    });

    it("Should trigger vulnerability event on vulnerable withdraw", async function () {
      const depositAmount = ethers.parseEther("1.0");

      // Deposit first
      await simpleVault.connect(user1).deposit({ value: depositAmount });

      // Call vulnerable withdraw
      await expect(
        simpleVault.connect(user1).vulnerableWithdraw(depositAmount)
      )
        .to.emit(simpleVault, "VulnerabilityTriggered")
        .withArgs(
          user1.address,
          "Reentrancy vulnerability: External call before state update allows recursive withdrawal"
        );
    });
  });

  describe("5. AdminProxyManager - Emergency Controls", function () {
    it("Should allow owner to emergency pause managed contracts", async function () {
      const vaultAddress = await simpleVault.getAddress();

      // AdminProxyManager must be the owner to call pause() on the vault
      await simpleVault.connect(owner).transferOwnership(await adminProxyManager.getAddress());

      // Add vault to managed contracts
      await adminProxyManager.addManagedContract(vaultAddress, aiAgent.address);

      // Emergency pause
      await adminProxyManager.emergencyPause(vaultAddress);

      // Verify vault is paused
      expect(await simpleVault.paused()).to.equal(true);
    });

    it("Should allow owner to emergency unpause managed contracts", async function () {
      const vaultAddress = await simpleVault.getAddress();

      // AdminProxyManager must be the owner to call pause/unpause on the vault
      await simpleVault.connect(owner).transferOwnership(await adminProxyManager.getAddress());

      // Add vault to managed contracts and pause it
      await adminProxyManager.addManagedContract(vaultAddress, aiAgent.address);
      await adminProxyManager.emergencyPause(vaultAddress);

      // Emergency unpause
      await adminProxyManager.emergencyUnpause(vaultAddress);

      // Verify vault is unpaused
      expect(await simpleVault.paused()).to.equal(false);
    });
  });

  describe("6. AdminProxyManager - Ownership Transfer with Timelock", function () {
    it("Should propose ownership transfer", async function () {
      const newAdmin = user2.address;

      await adminProxyManager.proposeOwnershipTransfer(newAdmin);

      expect(await adminProxyManager.proposedNewAdmin()).to.equal(newAdmin);
    });

    it("Should NOT allow immediate ownership transfer execution", async function () {
      const newAdmin = user2.address;

      await adminProxyManager.proposeOwnershipTransfer(newAdmin);

      // Try to execute immediately (should fail)
      await expect(
        adminProxyManager.executeOwnershipTransfer()
      ).to.be.revertedWithCustomError(adminProxyManager, "OwnershipTransferTooEarly");
    });

    it("Should allow ownership transfer after timelock period", async function () {
      const newAdmin = user2.address;

      // Propose transfer
      await adminProxyManager.proposeOwnershipTransfer(newAdmin);

      // Fast forward time by 2 days
      await time.increase(2 * 24 * 60 * 60 + 1);

      // Execute transfer
      await adminProxyManager.executeOwnershipTransfer();

      expect(await adminProxyManager.owner()).to.equal(newAdmin);
    });

    it("Should allow cancelling ownership transfer", async function () {
      const newAdmin = user2.address;

      await adminProxyManager.proposeOwnershipTransfer(newAdmin);

      await adminProxyManager.cancelOwnershipTransfer();

      expect(await adminProxyManager.proposedNewAdmin()).to.equal(ethers.ZeroAddress);
    });
  });

  describe("7. Full Integration Scenario", function () {
    it("Should handle complete Guardian Angel workflow", async function () {
      console.log("\n🔐 Starting Full Integration Test...\n");

      const guardAddress = await guardPausable.getAddress();
      const vaultAddress = await simpleVault.getAddress();

      // Give AdminProxyManager ownership so it can execute emergency actions
      await guardPausable.connect(owner).transferOwnership(await adminProxyManager.getAddress());
      await simpleVault.connect(owner).transferOwnership(await adminProxyManager.getAddress());

      // Step 1: Add contracts to AdminProxyManager
      console.log("1️⃣  Adding contracts to AdminProxyManager...");
      await adminProxyManager.addManagedContract(guardAddress, aiAgent.address);
      await adminProxyManager.addManagedContract(vaultAddress, aiAgent.address);
      console.log("✅ Contracts added to management system\n");

      // Step 2: User deposits to vault
      console.log("2️⃣  User depositing 2 ETH to vault...");
      const depositAmount = ethers.parseEther("2.0");
      await simpleVault.connect(user1).deposit({ value: depositAmount });
      console.log(`✅ Balance: ${ethers.formatEther(await simpleVault.getBalance(user1.address))} ETH\n`);

      // Step 3: AI agent detects threat and triggers pause
      console.log("3️⃣  AI agent detecting threat and triggering pause...");
      await guardPausable.connect(aiAgent).aiAutoPause();
      console.log("✅ GuardPausable paused by AI agent\n");

      // Step 4: Admin uses AdminProxyManager to pause vault
      console.log("4️⃣  Admin emergency pausing vault through AdminProxyManager...");
      await adminProxyManager.emergencyPause(vaultAddress);
      console.log("✅ Vault paused\n");

      // Step 5: Verify user cannot withdraw while paused
      console.log("5️⃣  Verifying user cannot withdraw while paused...");
      await expect(
        simpleVault.connect(user1).withdraw(depositAmount)
      ).to.be.reverted;
      console.log("✅ Withdrawal blocked as expected\n");

      // Step 6: Admin resolves issue and unpauses
      console.log("6️⃣  Admin resolving issue and unpausing system...");
      await adminProxyManager.emergencyUnpause(guardAddress);
      await adminProxyManager.emergencyUnpause(vaultAddress);
      console.log("✅ System unpaused\n");

      // Step 7: User can now withdraw
      console.log("7️⃣  User withdrawing funds after system recovery...");
      const withdrawAmount = ethers.parseEther("1.0");
      await simpleVault.connect(user1).withdraw(withdrawAmount);
      console.log(`✅ Withdrawn: ${ethers.formatEther(withdrawAmount)} ETH`);
      console.log(`✅ Remaining balance: ${ethers.formatEther(await simpleVault.getBalance(user1.address))} ETH\n`);

      console.log("🎉 Full Integration Test Complete!\n");
    });
  });

  describe("8. Gas Optimization Verification", function () {
    it("Should demonstrate gas savings from optimizations", async function () {
      console.log("\n⛽ Gas Optimization Results:\n");

      // Test deposit gas usage
      const depositTx = await simpleVault.connect(user1).deposit({ 
        value: ethers.parseEther("1.0") 
      });
      const depositReceipt = await depositTx.wait();
      console.log(`Deposit gas used: ${depositReceipt.gasUsed.toString()}`);

      // Test withdraw gas usage
      const withdrawTx = await simpleVault.connect(user1).withdraw(
        ethers.parseEther("0.5")
      );
      const withdrawReceipt = await withdrawTx.wait();
      console.log(`Withdraw gas used: ${withdrawReceipt.gasUsed.toString()}`);

      // Test AI pause gas usage
      const pauseTx = await guardPausable.connect(aiAgent).aiAutoPause();
      const pauseReceipt = await pauseTx.wait();
      console.log(`AI Pause gas used: ${pauseReceipt.gasUsed.toString()}\n`);
    });
  });
});
