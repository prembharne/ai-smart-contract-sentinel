const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");

describe("GuardPausable — Edge Cases", function () {
  let guard;
  let owner;
  let ai;
  let user;

  beforeEach(async function () {
    [owner, ai, user] = await ethers.getSigners();

    const GuardPausable = await ethers.getContractFactory("GuardPausable");
    guard = await upgrades.deployProxy(GuardPausable, [owner.address, ai.address], {
      initializer: "initialize",
      kind: "uups",
    });
    await guard.waitForDeployment();
  });

  it("AI agent can aiAutoPause, others cannot", async function () {
    await guard.connect(ai).aiAutoPause();
    expect(await guard.paused()).to.equal(true);

    const GuardPausable = await ethers.getContractFactory("GuardPausable");
    // Fresh instance for second check
    const guard2 = await upgrades.deployProxy(GuardPausable, [owner.address, ai.address], {
      initializer: "initialize",
      kind: "uups",
    });
    await guard2.waitForDeployment();

    await expect(guard2.connect(user).aiAutoPause()).to.be.revertedWithCustomError(
      guard2,
      "UnauthorizedAIAgent"
    );
  });

  it("owner can pause/unpause; unpause requires paused", async function () {
    await expect(guard.connect(owner).ownerUnpause()).to.be.revertedWithCustomError(guard, "ExpectedPause");

    await guard.connect(owner).ownerPause();
    expect(await guard.paused()).to.equal(true);

    await guard.connect(owner).ownerUnpause();
    expect(await guard.paused()).to.equal(false);
  });

  it("updateAIAgent rejects zero address", async function () {
    await expect(guard.connect(owner).updateAIAgent(ethers.ZeroAddress)).to.be.revertedWithCustomError(
      guard,
      "InvalidAIAgent"
    );
  });

  it("non-owner cannot update AI agent", async function () {
    await expect(guard.connect(user).updateAIAgent(user.address)).to.be.reverted;
  });
});
