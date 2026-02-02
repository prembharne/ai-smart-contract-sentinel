require("@nomicfoundation/hardhat-toolbox");
require("@openzeppelin/hardhat-upgrades");
require("dotenv").config();

const { SEPOLIA_RPC_URL, DEPLOYER_PRIVATE_KEY, ATTACKER_PRIVATE_KEY, ETHERSCAN_API_KEY } = process.env;

// Build accounts array from available keys
const getAccounts = () => {
  const accounts = [];
  if (DEPLOYER_PRIVATE_KEY) accounts.push(DEPLOYER_PRIVATE_KEY);
  if (ATTACKER_PRIVATE_KEY) accounts.push(ATTACKER_PRIVATE_KEY);
  return accounts.length > 0 ? accounts : undefined;
};

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.22",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200
      }
    }
  },
  networks: {
    localhost: {
      url: "http://127.0.0.1:8545"
    },
    hardhat: {
      chainId: 31337
    },
    sepolia: {
      url: SEPOLIA_RPC_URL || "https://sepolia.infura.io/v3/YOUR_PROJECT_ID",
      accounts: getAccounts(),
      chainId: 11155111,
      gasPrice: 10000000000, // 10 gwei - higher for faster confirmation
      gas: 3000000,
      timeout: 180000, // 3 minutes timeout
      // Account indices:
      // [0] = DEPLOYER (MetaMask) - owns vault, can pause/unpause/upgrade
      // [1] = ATTACKER - executes the reentrancy attack
    }
  },
  etherscan: {
    apiKey: ETHERSCAN_API_KEY
  },
  paths: {
    sources: "./contracts",
    tests: "./test",
    cache: "./cache",
    artifacts: "./artifacts"
  }
};
