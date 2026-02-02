const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");

describe("SimpleVaultUpgradeable — Edge Cases", function () {
  let vault;
  let owner;
  let user;

  beforeEach(async function () {
    [owner, user] = await ethers.getSigners();

    const SimpleVault = await ethers.getContractFactory("SimpleVaultUpgradeable");
    vault = await upgrades.deployProxy(SimpleVault, [owner.address], {
      initializer: "initialize",
      kind: "uups",
    });
    await vault.waitForDeployment();
  });

  it("reverts on deposit(0)", async function () {
    await expect(vault.connect(user).deposit({ value: 0n })).to.be.revertedWithCustomError(
      vault,
      "ZeroAmount"
    );
  });

  it("reverts on withdraw(0)", async function () {
    await expect(vault.connect(user).withdraw(0n)).to.be.revertedWithCustomError(vault, "ZeroAmount");
  });

  it("reverts on withdraw > balance", async function () {
    await vault.connect(user).deposit({ value: ethers.parseEther("0.1") });

    await expect(
      vault.connect(user).withdraw(ethers.parseEther("1"))
    ).to.be.revertedWithCustomError(vault, "InsufficientBalance");
  });

  it("only owner can pause/unpause", async function () {
    await expect(vault.connect(user).pause()).to.be.reverted;
    await vault.connect(owner).pause();

    await expect(vault.connect(user).unpause()).to.be.reverted;
    await vault.connect(owner).unpause();
  });

  it("deposit/withdraw revert when paused", async function () {
    await vault.connect(owner).pause();

    await expect(
      vault.connect(user).deposit({ value: ethers.parseEther("0.1") })
    ).to.be.revertedWith("Pausable: paused");

    await expect(vault.connect(user).withdraw(1n)).to.be.revertedWith("Pausable: paused");
  });

  it("receive() behaves like deposit and emits Deposit", async function () {
    const amount = ethers.parseEther("0.2");

    await expect(
      user.sendTransaction({ to: await vault.getAddress(), value: amount })
    )
      .to.emit(vault, "Deposit")
      .withArgs(user.address, amount);

    expect(await vault.getBalance(user.address)).to.equal(amount);
    expect(await vault.totalDeposits()).to.equal(amount);
  });

  it("receive() reverts on zero value", async function () {
    await expect(
      user.sendTransaction({ to: await vault.getAddress(), value: 0n })
    ).to.be.revertedWithCustomError(vault, "ZeroAmount");
  });

  it("vulnerableWithdraw emits VulnerabilityTriggered", async function () {
    const amount = ethers.parseEther("0.5");
    await vault.connect(user).deposit({ value: amount });

    await expect(vault.connect(user).vulnerableWithdraw(amount))
      .to.emit(vault, "VulnerabilityTriggered")
      .withArgs(
        user.address,
        "Reentrancy vulnerability: External call before state update allows recursive withdrawal"
      );
  });
});
