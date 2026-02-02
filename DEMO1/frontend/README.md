# Guardian Vault - DeFi Frontend

A modern React frontend for interacting with the Guardian Vault smart contract.

## Features

- 🔐 MetaMask wallet connection
- 💰 Deposit ETH into the vault
- 💸 Withdraw ETH from the vault
- 📊 Real-time balance display
- 🎨 Modern glassmorphic UI design
- 📱 Fully responsive

## Setup

1. Install dependencies:
```bash
cd frontend
npm install
```

2. Update vault address:
   - Open `src/utils/contract.js`
   - Replace `VAULT_ADDRESS` with your deployed vault proxy address

3. Start the development server:
```bash
npm run dev
```

4. Open your browser to `http://localhost:3000`

## Usage

1. **Connect Wallet**: Click "Connect MetaMask" to connect your wallet
2. **View Balances**: See vault balance, your wallet balance, and vault status
3. **Deposit**: Enter amount and click "Deposit" to add ETH to the vault
4. **Withdraw**: Enter amount and click "Withdraw" to remove ETH from the vault

## Configuration

### Vault Address
Update the vault address in `src/utils/contract.js`:
```javascript
const VAULT_ADDRESS = '0x...'; // Your vault proxy address
```

### Network
The default network is `http://127.0.0.1:8545` (local Hardhat).
To change, update `RPC_URL` in `src/utils/contract.js`.

## Tech Stack

- React 18
- Vite
- Ethers.js v6
- CSS3 with Glassmorphism

## Project Structure

```
frontend/
├── src/
│   ├── components/
│   │   ├── WalletConnect.jsx    # Wallet connection component
│   │   ├── VaultInfo.jsx        # Display vault information
│   │   ├── DepositForm.jsx      # Deposit form
│   │   └── WithdrawForm.jsx     # Withdraw form
│   ├── utils/
│   │   └── contract.js          # Contract interaction utilities
│   ├── App.jsx                  # Main app component
│   ├── App.css                  # App styles
│   ├── index.css                # Global styles
│   └── main.jsx                 # Entry point
├── index.html
├── package.json
└── vite.config.js
```

## Notes

- Ensure MetaMask is installed and configured
- Make sure you're connected to the correct network (localhost:8545 for Hardhat)
- The vault must be deployed and the address updated in contract.js
