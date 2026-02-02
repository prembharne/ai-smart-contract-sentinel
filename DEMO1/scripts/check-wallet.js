const { ethers } = require("hardhat");

async function main() {
    const [deployer, attacker] = await ethers.getSigners();
    
    console.log("=== Wallet Status ===");
    console.log("Deployer:", deployer.address);
    console.log("  Balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "ETH");
    console.log("  Nonce (pending):", await ethers.provider.getTransactionCount(deployer.address, "pending"));
    console.log("  Nonce (latest):", await ethers.provider.getTransactionCount(deployer.address, "latest"));
    
    if (attacker) {
        console.log("\nAttacker:", attacker.address);
        console.log("  Balance:", ethers.formatEther(await ethers.provider.getBalance(attacker.address)), "ETH");
        console.log("  Nonce (pending):", await ethers.provider.getTransactionCount(attacker.address, "pending"));
        console.log("  Nonce (latest):", await ethers.provider.getTransactionCount(attacker.address, "latest"));
    }
    
    // Check gas price
    const feeData = await ethers.provider.getFeeData();
    console.log("\n=== Network Gas Info ===");
    console.log("Gas Price:", ethers.formatUnits(feeData.gasPrice || 0, "gwei"), "gwei");
    console.log("Max Fee:", ethers.formatUnits(feeData.maxFeePerGas || 0, "gwei"), "gwei");
    console.log("Priority Fee:", ethers.formatUnits(feeData.maxPriorityFeePerGas || 0, "gwei"), "gwei");
}

main().catch(console.error);
