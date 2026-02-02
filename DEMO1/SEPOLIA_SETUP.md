# Sepolia Deployment Setup

## ⚠️ IMPORTANT: Configure Before Deploying

You need to set up the following in your `.env` file:

### 1. Get Sepolia RPC URL

Choose one of these providers (free tier available):

**Option A: Alchemy (Recommended)**
1. Go to https://www.alchemy.com/
2. Sign up and create a new app
3. Select "Sepolia" network
4. Copy your HTTPS URL
5. Example: `https://eth-sepolia.g.alchemy.com/v2/YOUR_API_KEY`

**Option B: Infura**
1. Go to https://www.infura.io/
2. Create a new project
3. Copy the Sepolia endpoint
4. Example: `https://sepolia.infura.io/v3/YOUR_PROJECT_ID`

### 2. Export MetaMask Private Key

⚠️ **NEVER SHARE THIS KEY - KEEP IT SECRET!**

1. Open MetaMask
2. Click on the account you want to use
3. Click the three dots (⋮) -> Account Details
4. Click "Export Private Key"
5. Enter your MetaMask password
6. Copy the private key (starts with 0x)

### 3. Get Sepolia Test ETH

You need Sepolia ETH to deploy (≈0.05 ETH should be enough):

**Sepolia Faucets:**
- Alchemy Faucet: https://sepoliafaucet.com/
- Infura Faucet: https://www.infura.io/faucet/sepolia
- Chainlink Faucet: https://faucets.chain.link/sepolia

### 4. Update .env File

Edit `d:\guardian angel\DEMO1\.env`:

```env
# Sepolia RPC URL (from Alchemy or Infura)
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_ACTUAL_API_KEY

# Your MetaMask Private Key (KEEP SECRET!)
DEPLOYER_PRIVATE_KEY=0xYOUR_ACTUAL_PRIVATE_KEY_HERE

# Optional: Attacker account (can be same as deployer for testing)
ATTACKER_PRIVATE_KEY=0xYOUR_ACTUAL_PRIVATE_KEY_HERE

# Optional: Etherscan API for verification
ETHERSCAN_API_KEY=YOUR_ETHERSCAN_API_KEY
```

### 5. Deploy to Sepolia

Once `.env` is configured:

```bash
npm run deploy
```

This will:
- Deploy VulnerableVault contract to Sepolia
- Save deployment info to `deployments/vault-deployment.json`
- Export ABI to `frontend/src/contracts/VulnerableVault.json`
- Show you the proxy address to use in frontend

### 6. Verify Contract (Optional)

Get Etherscan API key from https://etherscan.io/myapikey

Then verify:
```bash
npx hardhat verify --network sepolia PROXY_ADDRESS
```

### 7. Run Attack Demo

After deployment:
```bash
npm run attack
```

## Cost Estimate

Deploying to Sepolia requires gas fees:
- Deploy VulnerableVault: ~0.02-0.03 ETH
- Deploy Attacker: ~0.005-0.01 ETH
- Run Attack: ~0.001-0.005 ETH

**Total: ~0.03-0.05 Sepolia ETH**

## Security Reminders

- ✅ Only use Sepolia TESTNET (never mainnet!)
- ✅ Keep your private key secret
- ✅ Never commit .env to git
- ✅ Test locally first with `npm run deploy:local`
