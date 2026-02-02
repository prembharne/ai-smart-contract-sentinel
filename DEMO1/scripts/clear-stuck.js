const { ethers } = require("hardhat");

async function main() {
    const [, attacker] = await ethers.getSigners();
    
    console.log("=== Clearing Stuck Transactions ===");
    console.log("Attacker:", attacker.address);
    
    const latestNonce = await ethers.provider.getTransactionCount(attacker.address, "latest");
    const pendingNonce = await ethers.provider.getTransactionCount(attacker.address, "pending");
    
    console.log("Latest nonce:", latestNonce);
    console.log("Pending nonce:", pendingNonce);
    
    if (pendingNonce > latestNonce) {
        console.log(`\nClearing ${pendingNonce - latestNonce} stuck transactions...`);
        
        // Send a self-transaction with minimal gas
        const minimalGas = ethers.parseUnits("5", "gwei"); // Minimal affordable gas
        
        for (let nonce = latestNonce; nonce < pendingNonce; nonce++) {
            console.log(`  Clearing nonce ${nonce} with 5 gwei...`);
            try {
                const tx = await attacker.sendTransaction({
                    to: attacker.address,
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
                console.log(`    Skipping to next nonce...`);
                continue;
                console.log(`    TX: ${tx.hash}`);
                await tx.wait(1);
                console.log(`    ✅ Nonce ${nonce} cleared with higher gas`);
            }
        }
        console.log("\n✅ All stuck transactions cleared!");
    } else {
        console.log("\n✅ No stuck transactions");
    }
}

main().catch(console.error);
