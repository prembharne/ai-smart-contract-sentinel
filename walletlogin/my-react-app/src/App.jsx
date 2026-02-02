import './App.css'
import React from 'react'
import { Routes, Route } from 'react-router-dom'
import HomePage from './pages/HomePage'
import Dashboard from './pages/Dashboard'
import DocsPage from './pages/Docs'
import RegisterContract from './pages/RegisterContract'
import { createAppKit } from '@reown/appkit/react'
import { WagmiProvider, useAccount } from 'wagmi'
import { arbitrum, mainnet, sepolia } from '@reown/appkit/networks'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi'

// 0. Setup queryClient
const queryClient = new QueryClient()

// 1. Get projectId from https://dashboard.reown.com
const projectId = '3f139c3090412322bc70d9d894dadb38'

// 2. Create a metadata object - optional
const metadata = {
  name: 'Guardian Angel',
  description: 'The AI Sentinel for Smart Contracts',
  url: 'https://example.com', // origin must match your domain & subdomain
  icons: ['https://avatars.githubusercontent.com/u/179229932']
}

// 3. Set the networks
const networks = [sepolia, mainnet, arbitrum]

// 4. Create Wagmi Adapter
const wagmiAdapter = new WagmiAdapter({
  networks,
  projectId,
  ssr: true
})

// 5. Create modal
createAppKit({
  adapters: [wagmiAdapter],
  networks,
  projectId,
  metadata,
  features: {
    analytics: true // Optional - defaults to your Cloud configuration
  }
})

function AppContent() {
  const { isConnected } = useAccount()
  
  return isConnected ? <Dashboard /> : <HomePage />
}

function App() {
  return (
    <WagmiProvider config={wagmiAdapter.wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <Routes>
          <Route path="/docs" element={<DocsPage />} />
          <Route path="/register" element={<RegisterContract />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="*" element={<AppContent />} />
        </Routes>
      </QueryClientProvider>
    </WagmiProvider>
  )
}

export default App;