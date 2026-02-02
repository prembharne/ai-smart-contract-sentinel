const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");

describe("VulnerableVault & ReentrancyAttacker", function () {
    let vault, vaultAddress;
    let attacker, attackerAddress;
    let owner, attackerSigner, user;

    beforeEach(async function () {
        [owner, attackerSigner, user] = await ethers.getSigners();

        // Deploy VulnerableVault as UUPS proxy
        const VulnerableVault = await ethers.getContractFactory("VulnerableVault");
        vault = await upgrades.deployProxy(VulnerableVault, [owner.address], {
            kind: 'uups',
            initializer: 'initialize'
        });
        await vault.waitForDeployment();
        vaultAddress = await vault.getAddress();

        // Deploy attacker contract
        const ReentrancyAttacker = await ethers.getContractFactory("ReentrancyAttacker", attackerSigner);
        attacker = await ReentrancyAttacker.deploy(vaultAddress);
        await attacker.waitForDeployment();
        attackerAddress = await attacker.getAddress();
    });

    describe("Vault Basic Functions", function () {
        it("should initialize correctly", async function () {
            expect(await vault.version()).to.equal("1.0.0-vulnerable");
            expect(await vault.owner()).to.equal(owner.address);
            expect(await vault.paused()).to.equal(false);
        });

        it("should accept deposits", async function () {
            const depositAmount = ethers.parseEther("1.0");
            
            await vault.connect(user).deposit({ value: depositAmount });
            
            expect(await vault.balances(user.address)).to.equal(depositAmount);
            expect(await vault.totalDeposits()).to.equal(depositAmount);
            expect(await vault.getVaultBalance()).to.equal(depositAmount);
        });

        it("should allow normal withdrawals", async function () {
            const depositAmount = ethers.parseEther("1.0");
            const withdrawAmount = ethers.parseEther("0.5");
            
            await vault.connect(user).deposit({ value: depositAmount });
            await vault.connect(user).withdraw(withdrawAmount);
            
            expect(await vault.balances(user.address)).to.equal(depositAmount - withdrawAmount);
        });

        it("should reject zero deposits", async function () {
            await expect(
                vault.connect(user).deposit({ value: 0 })
            ).to.be.revertedWithCustomError(vault, "ZeroAmount");
        });

        it("should reject withdrawals exceeding balance", async function () {
            await vault.connect(user).deposit({ value: ethers.parseEther("1.0") });
            
            await expect(
                vault.connect(user).withdraw(ethers.parseEther("2.0"))
            ).to.be.revertedWithCustomError(vault, "InsufficientBalance");
        });
    });

    describe("Pause Functionality", function () {
        it("should allow owner to pause", async function () {
            await vault.connect(owner).emergencyPause("Test pause");
            expect(await vault.paused()).to.equal(true);
        });

        it("should block deposits when paused", async function () {
            await vault.connect(owner).emergencyPause("Test");
            
            await expect(
                vault.connect(user).deposit({ value: ethers.parseEther("1.0") })
            ).to.be.revertedWithCustomError(vault, "EnforcedPause");
        });

        it("should block withdrawals when paused", async function () {
            await vault.connect(user).deposit({ value: ethers.parseEther("1.0") });
            await vault.connect(owner).emergencyPause("Test");
            
            await expect(
                vault.connect(user).withdraw(ethers.parseEther("0.5"))
            ).to.be.revertedWithCustomError(vault, "EnforcedPause");
        });

        it("should allow owner to unpause", async function () {
            await vault.connect(owner).emergencyPause("Test");
            await vault.connect(owner).unpause();
            expect(await vault.paused()).to.equal(false);
        });

        it("should emit GuardianPaused event", async function () {
            await expect(vault.connect(owner).emergencyPause("Attack detected"))
                .to.emit(vault, "GuardianPaused")
                .withArgs(owner.address, "Attack detected");
        });
    });

    describe("Reentrancy Attack", function () {
        it("should be vulnerable to reentrancy attack", async function () {
            // Owner deposits 5 ETH into vault
            const vaultDeposit = ethers.parseEther("5.0");
            await vault.connect(owner).deposit({ value: vaultDeposit });
            
            const vaultBalanceBefore = await vault.getVaultBalance();
            console.log("    Vault balance before attack:", ethers.formatEther(vaultBalanceBefore), "ETH");

            // Attacker uses 1 ETH to exploit
            const attackAmount = ethers.parseEther("1.0");
            
            // Set max attacks to prevent gas exhaustion
            await attacker.connect(attackerSigner).setMaxAttacks(5);

            // Execute attack
            await attacker.connect(attackerSigner).attack({ value: attackAmount });

            const vaultBalanceAfter = await vault.getVaultBalance();
            const attackerBalance = await attacker.getBalance();
            const attackCount = await attacker.attackCount();

            console.log("    Vault balance after attack:", ethers.formatEther(vaultBalanceAfter), "ETH");
            console.log("    Attacker contract balance:", ethers.formatEther(attackerBalance), "ETH");
            console.log("    Reentrancy iterations:", attackCount.toString());

            // Verify attack succeeded - attacker should have more than they deposited
            expect(attackerBalance).to.be.gt(attackAmount);
            console.log("    ✅ Attack successful - stole", ethers.formatEther(attackerBalance - attackAmount), "ETH extra");
        });

        it("should allow attacker to withdraw stolen funds", async function () {
            // Setup: deposit and attack
            await vault.connect(owner).deposit({ value: ethers.parseEther("5.0") });
            await attacker.connect(attackerSigner).setMaxAttacks(3);
            await attacker.connect(attackerSigner).attack({ value: ethers.parseEther("1.0") });

            const stolenAmount = await attacker.getBalance();
            const attackerBalanceBefore = await ethers.provider.getBalance(attackerSigner.address);

            // Withdraw stolen funds
            await attacker.connect(attackerSigner).withdrawFunds();

            const attackerBalanceAfter = await ethers.provider.getBalance(attackerSigner.address);
            
            // Attacker wallet should have more ETH (minus gas)
            expect(attackerBalanceAfter).to.be.gt(attackerBalanceBefore);
        });
    });

    describe("Guardian Protection Demo", function () {
        it("should demonstrate full protection flow", async function () {
            console.log("\n    === Guardian AI Protection Demo ===\n");

            // 1. Initial state
            await vault.connect(owner).deposit({ value: ethers.parseEther("10.0") });
            console.log("    1. Vault funded with 10 ETH");

            // 2. Attack succeeds
            await attacker.connect(attackerSigner).setMaxAttacks(3);
            await attacker.connect(attackerSigner).attack({ value: ethers.parseEther("1.0") });
            console.log("    2. ❌ First attack succeeded - vault drained partially");

            // 3. Guardian detects and pauses
            await vault.connect(owner).emergencyPause("Reentrancy attack detected by Guardian AI");
            console.log("    3. 🛡️ Guardian AI paused the contract");

            // 4. Second attack blocked
            const attacker2 = await (await ethers.getContractFactory("ReentrancyAttacker", attackerSigner))
                .deploy(vaultAddress);
            await attacker2.waitForDeployment();

            await expect(
                attacker2.connect(attackerSigner).attack({ value: ethers.parseEther("0.5") })
            ).to.be.reverted;
            console.log("    4. ✅ Second attack BLOCKED - contract is paused");

            // 5. Unpause after patching would happen here
            console.log("    5. Guardian AI would upgrade to patched version via UUPS");
            console.log("\n    === Demo Complete ===\n");
        });
    });
});
