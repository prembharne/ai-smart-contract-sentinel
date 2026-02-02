/**
 * Deploy SimpleVaultUpgradeable as a proper UUPS Proxy
 * 
 * This creates:
 * 1. Implementation contract (the logic)
 * 2. ERC1967 Proxy pointing to implementation
 * 
 * The proxy address is what users interact with.
 */

const { ethers, upgrades } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  console.log("\n═══════════════════════════════════════════════════════════════");
  console.log("  DEPLOYING SIMPLEVAULT AS UUPS PROXY");
  console.log("═══════════════════════════════════════════════════════════════\n");

  const [deployer] = await ethers.getSigners();
  
  console.log("Deployer:", deployer.address);
  console.log("Balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "ETH\n");

  // Deploy as UUPS proxy
  console.log("📦 Deploying SimpleVaultUpgradeable as UUPS proxy...\n");
  
  const SimpleVault = await ethers.getContractFactory("SimpleVaultUpgradeable");
  
  const vault = await upgrades.deployProxy(
    SimpleVault,
    [deployer.address],  // initialize(address initialOwner)
    { 
      initializer: "initialize",
      kind: "uups"
    }
  );
  
  await vault.waitForDeployment();
  
  const proxyAddress = await vault.getAddress();
  const implAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);
  
  console.log("✅ Deployment successful!\n");
  console.log("═══════════════════════════════════════════════════════════════");
  console.log("  DEPLOYMENT INFO");
  console.log("═══════════════════════════════════════════════════════════════");
  console.log("Proxy Address:          ", proxyAddress);
  console.log("Implementation Address: ", implAddress);
  console.log("Owner:                  ", await vault.owner());
  console.log("═══════════════════════════════════════════════════════════════\n");

  // Seed with initial funds
  console.log("💰 Seeding vault with 0.05 ETH...");
  const seedTx = await vault.deposit({ value: ethers.parseEther("0.05") });
  await seedTx.wait();
  console.log("✅ Vault seeded!\n");

  // Verify UUPS setup
  console.log("🔍 Verifying UUPS proxy setup...");
  try {
    const uuid = await vault.proxiableUUID();
    console.log("   proxiableUUID:", uuid);
    console.log("   ✅ UUPS verification passed!\n");
  } catch (e) {
    console.log("   ⚠️ proxiableUUID check failed:", e.message);
  }

  // Update .env.local files
  const envUpdates = [
    path.join(__dirname, "../../guardian_backend/.env.local"),
    path.join(__dirname, "../../.env"),
  ];

  for (const envPath of envUpdates) {
    try {
      if (fs.existsSync(envPath)) {
        let content = fs.readFileSync(envPath, "utf8");
        content = content.replace(/CONTRACT_ADDRESS=.*/g, `CONTRACT_ADDRESS=${proxyAddress}`);
        fs.writeFileSync(envPath, content);
        console.log(`✅ Updated ${envPath}`);
      }
    } catch (e) {
      console.log(`⚠️ Could not update ${envPath}:`, e.message);
    }
  }

  // Also export to frontend
  const frontendConfig = {
    proxyAddress,
    implementationAddress: implAddress,
    chainId: 11155111,
    network: "sepolia",
    deployedAt: new Date().toISOString(),
  };

  const frontendPath = path.join(__dirname, "../../walletlogin/my-react-app/src/contracts/deployment.json");
  try {
    fs.writeFileSync(frontendPath, JSON.stringify(frontendConfig, null, 2));
    console.log(`✅ Exported to frontend: ${frontendPath}`);
  } catch (e) {
    console.log(`⚠️ Could not export to frontend:`, e.message);
  }

  console.log("\n═══════════════════════════════════════════════════════════════");
  console.log("  🎉 READY FOR DEMO!");
  console.log("═══════════════════════════════════════════════════════════════");
  console.log(`\nUpdate your configs with:\n  CONTRACT_ADDRESS=${proxyAddress}\n`);

  return { proxyAddress, implAddress };
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
