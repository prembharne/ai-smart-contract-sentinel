const { ethers, upgrades } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
    console.log("═".repeat(60));
    console.log("🚀 Deploying VulnerableVault (UUPS Proxy)");
    console.log("═".repeat(60));

    // Get deployer from private key in .env
    const [deployer] = await ethers.getSigners();
    console.log("\n📍 Deployer address:", deployer.address);
    
    const balance = await ethers.provider.getBalance(deployer.address);
    console.log("💰 Deployer balance:", ethers.formatEther(balance), "ETH");

    // Deploy VulnerableVault as UUPS proxy
    console.log("\n📦 Deploying VulnerableVault...");
    const VulnerableVault = await ethers.getContractFactory("VulnerableVault");
    
    const vault = await upgrades.deployProxy(VulnerableVault, [deployer.address], {
        kind: 'uups',
        initializer: 'initialize'
    });
    
    await vault.waitForDeployment();
    const proxyAddress = await vault.getAddress();
    const implAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);

    console.log("\n✅ Deployment successful!");
    console.log("─".repeat(60));
    console.log("📍 Proxy Address:", proxyAddress);
    console.log("📍 Implementation:", implAddress);
    console.log("📍 Owner:", await vault.owner());
    console.log("📍 Version:", await vault.version());
    console.log("📍 Paused:", await vault.paused());
    console.log("─".repeat(60));

    // Save deployment info
    const deploymentInfo = {
        network: (await ethers.provider.getNetwork()).name,
        chainId: Number((await ethers.provider.getNetwork()).chainId),
        proxyAddress,
        implementationAddress: implAddress,
        owner: deployer.address,
        version: await vault.version(),
        deployedAt: new Date().toISOString(),
        abi: VulnerableVault.interface.format()
    };

    // Ensure deployments directory exists
    const deploymentsDir = path.join(__dirname, "..", "deployments");
    if (!fs.existsSync(deploymentsDir)) {
        fs.mkdirSync(deploymentsDir, { recursive: true });
    }

    fs.writeFileSync(
        path.join(deploymentsDir, "vault-deployment.json"),
        JSON.stringify(deploymentInfo, null, 2)
    );
    console.log("\n💾 Deployment info saved to deployments/vault-deployment.json");

    // Also export ABI for frontend
    const abiDir = path.join(__dirname, "..", "frontend", "src", "contracts");
    if (!fs.existsSync(abiDir)) {
        fs.mkdirSync(abiDir, { recursive: true });
    }

    const frontendContract = {
        address: proxyAddress,
        abi: JSON.parse(VulnerableVault.interface.formatJson())
    };

    fs.writeFileSync(
        path.join(abiDir, "VulnerableVault.json"),
        JSON.stringify(frontendContract, null, 2)
    );
    console.log("💾 Contract ABI exported for frontend");

    console.log("\n" + "═".repeat(60));
    console.log("🎉 Vault ready! Update frontend with proxy address:");
    console.log(`   ${proxyAddress}`);
    console.log("═".repeat(60) + "\n");

    return proxyAddress;
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ Deployment failed:", error);
        process.exit(1);
    });
