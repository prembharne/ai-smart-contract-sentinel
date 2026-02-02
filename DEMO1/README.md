# Guardian Angel Reentrancy Demo

Single vulnerable UUPS vault + attacker to demo Guardian pause/patch flow.

## Prereqs
- Node 18+
- MetaMask account with testnet ETH (for onchain demo)
- RPC endpoint (e.g., Sepolia Infura/Alchemy) for MetaMask deployment

## Install
```bash
cd demo-reentrancy-guardian
npm install
```

## Configure MetaMask deploy
Create `.env` in this folder:
```
RPC_URL=https://sepolia.infura.io/v3/YOUR_KEY
PRIVATE_KEY=0xYOUR_METAMASK_PRIVATE_KEY
```
- `PRIVATE_KEY` is the MetaMask account that will own/pause/upgrade the vault.
- This key signs deploy and pause/upgrade txs. Do NOT commit `.env`.

## Deploy with your MetaMask account (UUPS proxy)
```bash
npm run deploy:rpc       # uses network "demo" in hardhat.config.js
```
Outputs: proxy address and ABI saved to `deployments/local.json` and `abi/VulnerableVaultV1.json`.

## Local attack demo (Hardhat node)
```bash
npm run node             # in one terminal
npm run deploy:local     # deploy to localhost
npm run attack:success   # reentrancy succeeds
npm run attack:guarded   # simulates Guardian pause before attack
```

## Upgrade with a patched implementation (after you generate one)
Compile your patched contract (same storage layout) named `PatchedVault` or set `PATCHED_CONTRACT_NAME`:
```bash
PATCHED_CONTRACT_NAME=PatchedVault npm run upgrade -- --network demo
# or localhost if testing locally
```
Proxy address stays the same.

## Basic frontend (MetaMask)
Open `frontend/index.html` in a static server (e.g., `npx serve frontend`).
- Click **Connect Wallet** (uses MetaMask)
- Enter proxy contract address
- Deposit/Withdraw ETH
- View user balance and vault balance
- Pause/Unpause buttons (owner only)

## Key contracts
- `contracts/VulnerableVaultV1.sol` — vulnerable UUPS vault with pause/unpause
- `contracts/ReentrancyAttacker.sol` — attacker used by scripts

## Notes
- The contract intentionally allows reentrancy; Guardian should pause/patch after detection.
- When deploying to a public testnet, fund the deployer (MetaMask) with test ETH.
- Keep gas costs in mind on testnets; adjust `gasMultiplier` or `gasPrice` if needed.
