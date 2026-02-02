const fs = require("fs");
const path = require("path");
const { ethers, upgrades, network } = require("hardhat");

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function writeText(p, content) {
  ensureDir(path.dirname(p));
  fs.writeFileSync(p, content, "utf8");
}

function findArtifact(contractName) {
  // Hardhat artifacts path is configured to ./artifacts
  const candidate = path.join(
    process.cwd(),
    "artifacts",
    "smartcontract",
    `${contractName}.sol`,
    `${contractName}.json`
  );
  if (!fs.existsSync(candidate)) {
    throw new Error(`Artifact not found: ${candidate}. Run: npm run compile`);
  }
  return candidate;
}

async function main() {
  console.log("\n🚀 Deploying + exporting Guardian Angel integration artifacts...\n");

  const signers = await ethers.getSigners();
  const deployer = signers[0];
  const aiAgent = signers[1] || signers[0]; // fallback to deployer if only one account
  const chainId = Number((await ethers.provider.getNetwork()).chainId);

  console.log("Network:", network.name, "chainId:", chainId);
  console.log("Deployer:", deployer.address);
  console.log("AI Agent:", aiAgent.address);

  // 1) Deploy GuardPausable (proxy)
  const GuardPausable = await ethers.getContractFactory("GuardPausable");
  const guard = await upgrades.deployProxy(
    GuardPausable,
    [deployer.address, aiAgent.address],
    { initializer: "initialize", kind: "uups" }
  );
  await guard.waitForDeployment();
  const guardAddress = await guard.getAddress();
  console.log("✅ GuardPausable proxy:", guardAddress);

  // 2) Deploy SimpleVaultUpgradeable (proxy)
  const SimpleVault = await ethers.getContractFactory("SimpleVaultUpgradeable");
  const vault = await upgrades.deployProxy(SimpleVault, [deployer.address], {
    initializer: "initialize",
    kind: "uups",
  });
  await vault.waitForDeployment();
  const vaultAddress = await vault.getAddress();
  console.log("✅ SimpleVaultUpgradeable proxy:", vaultAddress);

  // 3) Deploy AdminProxyManager (proxy)
  const AdminProxyManager = await ethers.getContractFactory("AdminProxyManager");
  const admin = await upgrades.deployProxy(AdminProxyManager, [deployer.address], {
    initializer: "initialize",
    kind: "uups",
  });
  await admin.waitForDeployment();
  const adminAddress = await admin.getAddress();
  console.log("✅ AdminProxyManager proxy:", adminAddress);

  // 4) Connect contracts (tracking)
  let tx = await admin.addManagedContract(guardAddress, aiAgent.address);
  await tx.wait();
  tx = await admin.addManagedContract(vaultAddress, aiAgent.address);
  await tx.wait();
  console.log("✅ Added guard+vault to AdminProxyManager");

  // NOTE: For AdminProxyManager emergency control, ownership transfers are required.
  // We do not force ownership transfers here to preserve your security model.

  // Export ABI for backend (listener + pause)
  const backendAbiDir = path.join(process.cwd(), "guardian_backend", "abi");
  const vaultArtifactPath = findArtifact("SimpleVaultUpgradeable");
  const vaultArtifact = readJson(vaultArtifactPath);
  const abi = vaultArtifact.abi;

  const backendAbiPath = path.join(backendAbiDir, "SimpleVaultUpgradeable.json");
  writeText(backendAbiPath, JSON.stringify(abi, null, 2) + "\n");
  console.log("✅ Exported backend ABI:", backendAbiPath);

  // Export backend env template (local override)
  // For remote testnets, provide RPC_URL via environment.
  const rpcUrl = process.env.RPC_URL || "http://127.0.0.1:8545";
  const backendEnvLocalPath = path.join(process.cwd(), "guardian_backend", ".env.local");
  const envLocal = [
    `RPC_URL=${rpcUrl}`,
    "# Use a funded deployer key from your target network",
    "# For sepolia: paste your MetaMask private key (testnet only)",
    "# For localhost hardhat node: paste one of the printed private keys",
    "PRIVATE_KEY=",
    `CONTRACT_ADDRESS=${vaultAddress}`,
    `CHAIN_ID=${chainId}`,
    "GEMINI_API_KEY=",
    "",
  ].join("\n");
  writeText(backendEnvLocalPath, envLocal);
  console.log("✅ Wrote backend env override:", backendEnvLocalPath);

  // Export frontend env template (local override)
  const frontendEnvLocalPath = path.join(
    process.cwd(),
    "walletlogin",
    "my-react-app",
    ".env.local"
  );
  const frontendEnvLocal = [`VITE_API_BASE_URL=http://127.0.0.1:8000`, ""].join("\n");
  writeText(frontendEnvLocalPath, frontendEnvLocal);
  console.log("✅ Wrote frontend env override:", frontendEnvLocalPath);

  console.log("\n📋 DEPLOYMENT SUMMARY");
  console.log("GuardPausable:", guardAddress);
  console.log("SimpleVaultUpgradeable:", vaultAddress);
  console.log("AdminProxyManager:", adminAddress);
  console.log("\nNext: set PRIVATE_KEY in guardian_backend/.env.local and run backend.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
