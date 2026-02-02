const { ethers } = require("hardhat");

async function main() {
    const [deployer, attacker] = await ethers.getSigners();
    
    console.log("=== Funding Attacker Wallet ===");
    console.log("Deployer:", deployer.address);
    console.log("  Balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "ETH");
    console.log("\nAttacker:", attacker.address);
    console.log("  Balance:", ethers.formatEther(await ethers.provider.getBalance(attacker.address)), "ETH");
    
    // Send 0.3 ETH to attacker
    console.log("\n💸 Sending 0.3 ETH to attacker...");
    const tx = await deployer.sendTransaction({
        to: attacker.address,
        value: ethers.parseEther("0.3"),
        gasLimit: 21000
    });
    
    console.log("TX:", tx.hash);
    await tx.wait();
    
    console.log("\n✅ Transfer complete!");
    console.log("Attacker new balance:", ethers.formatEther(await ethers.provider.getBalance(attacker.address)), "ETH");
}

main().catch(console.error);
