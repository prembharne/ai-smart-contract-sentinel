const { ethers } = require("hardhat");

async function main() {
    const [deployer] = await ethers.getSigners();
    
    console.log("=== Verifying Account ===");
    console.log("Private key from .env loads as:", deployer.address);
    console.log("Balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "ETH");
    
    // Check the address user mentioned
    const userAddress = "0x97c7cb1F5d4F8741561C0c8E1997e287802C977B";
    const balance = await ethers.provider.getBalance(userAddress);
    console.log("\nUser's expected address:", userAddress);
    console.log("Balance:", ethers.formatEther(balance), "ETH");
    
    if (deployer.address.toLowerCase() === userAddress.toLowerCase()) {
        console.log("\n✅ Addresses MATCH!");
    } else {
        console.log("\n❌ Addresses DO NOT MATCH!");
        console.log("The private key in .env does NOT correspond to", userAddress);
        console.log("Please update DEPLOYER_PRIVATE_KEY in .env file");
    }
}

main().catch(console.error);
