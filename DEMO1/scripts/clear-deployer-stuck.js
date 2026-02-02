const { ethers } = require("hardhat");

async function main() {
    const [deployer] = await ethers.getSigners();
    
    console.log("=== Clearing Deployer Stuck Transactions ===");
    console.log("Deployer:", deployer.address);
    
    const latestNonce = await ethers.provider.getTransactionCount(deployer.address, "latest");
    const pendingNonce = await ethers.provider.getTransactionCount(deployer.address, "pending");
    
    console.log("Latest nonce:", latestNonce);
    console.log("Pending nonce:", pendingNonce);
    
    if (pendingNonce > latestNonce) {
        console.log(`\nClearing ${pendingNonce - latestNonce} stuck transactions...`);
        
        const ultraHighGas = ethers.parseUnits("20", "gwei");
        
        for (let nonce = latestNonce; nonce < pendingNonce; nonce++) {
            console.log(`  Clearing nonce ${nonce} with 20 gwei...`);
            try {
                const tx = await deployer.sendTransaction({
                    to: deployer.address,
                    value: 0,
                    nonce: nonce,
                    gasLimit: 21000,
                    gasPrice: ultraHighGas
                });
                console.log(`    TX: ${tx.hash}`);
                await tx.wait(1);
                console.log(`    ✅ Nonce ${nonce} cleared`);
            } catch (err) {
                console.log(`    ⚠️  Error: ${err.message.substring(0, 80)}`);
            }
        }
        console.log("\n✅ All stuck transactions cleared!");
    } else {
        console.log("\n✅ No stuck transactions");
    }
}

main().catch(console.error);
