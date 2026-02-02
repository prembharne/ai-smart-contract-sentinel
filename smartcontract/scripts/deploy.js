const { ethers, upgrades } = require("hardhat");

async function main() {
  console.log("\n🚀 Deploying Guardian Angel System...\n");

  // Get signers
  const [deployer, aiAgent] = await ethers.getSigners();
  
  console.log("Deploying contracts with account:", deployer.address);
  console.log("AI Agent address:", aiAgent.address);
  console.log("Account balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "ETH\n");

  // 1. Deploy GuardPausable
  console.log("1️⃣  Deploying GuardPausable...");
  const GuardPausable = await ethers.getContractFactory("GuardPausable");
  const guardPausable = await upgrades.deployProxy(
    GuardPausable,
    [deployer.address, aiAgent.address],
    { initializer: "initialize", kind: "uups" }
  );
  await guardPausable.waitForDeployment();
  const guardAddress = await guardPausable.getAddress();
  console.log("✅ GuardPausable deployed to:", guardAddress, "\n");

  // 2. Deploy SimpleVaultUpgradeable
  console.log("2️⃣  Deploying SimpleVaultUpgradeable...");
  const SimpleVault = await ethers.getContractFactory("SimpleVaultUpgradeable");
  const simpleVault = await upgrades.deployProxy(
    SimpleVault,
    [deployer.address],
    { initializer: "initialize", kind: "uups" }
  );
  await simpleVault.waitForDeployment();
  const vaultAddress = await simpleVault.getAddress();
  console.log("✅ SimpleVault deployed to:", vaultAddress, "\n");

  // 3. Deploy AdminProxyManager
  console.log("3️⃣  Deploying AdminProxyManager...");
  const AdminProxyManager = await ethers.getContractFactory("AdminProxyManager");
  const adminProxyManager = await upgrades.deployProxy(
    AdminProxyManager,
    [deployer.address],
    { initializer: "initialize", kind: "uups" }
  );
  await adminProxyManager.waitForDeployment();
  const adminAddress = await adminProxyManager.getAddress();
  console.log("✅ AdminProxyManager deployed to:", adminAddress, "\n");

  // 4. Connect contracts
  console.log("4️⃣  Connecting contracts...");
  
  // Add GuardPausable to AdminProxyManager
  let tx = await adminProxyManager.addManagedContract(guardAddress, aiAgent.address);
  await tx.wait();
  console.log("✅ GuardPausable added to AdminProxyManager");

  // Add SimpleVault to AdminProxyManager
  tx = await adminProxyManager.addManagedContract(vaultAddress, aiAgent.address);
  await tx.wait();
  console.log("✅ SimpleVault added to AdminProxyManager\n");

  // 5. Summary
  console.log("=" .repeat(60));
  console.log("📋 DEPLOYMENT SUMMARY");
  console.log("=" .repeat(60));
  console.log("GuardPausable:      ", guardAddress);
  console.log("SimpleVault:        ", vaultAddress);
  console.log("AdminProxyManager:  ", adminAddress);
  console.log("=" .repeat(60));
  console.log("\n✅ All contracts deployed and connected successfully!\n");

  // Return addresses for verification
  return {
    guardPausable: guardAddress,
    simpleVault: vaultAddress,
    adminProxyManager: adminAddress,
  };
}

// Execute deployment
main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
