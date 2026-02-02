# Guardian Angel Backend

Autonomous AI sentinel that monitors smart contract activity, detects anomalies, pauses compromised contracts, and explains vulnerabilities using large language models.

## Features
- ⚡ **FastAPI** server with Swagger docs at `/docs`
- 🧠 **IsolationForest** anomaly detector trained on synthetic data
- 🤖 **LangChain + Gemini 1.5** code analysis pipeline
- 🔗 **web3.py** controller to pause upgradeable vault contracts on testnets
- 🔐 Secrets loaded from `.env` (never check real keys into version control)

## Project Structure
```
guardian_backend/
├── main.py
├── README.md
├── .env.example
├── requirements.txt
├── ai_engine/
│   ├── __init__.py
│   ├── anomaly_detector.py
│   └── langchain_analyzer.py
├── smart_contract/
│   ├── __init__.py
│   └── contract_control.py
├── models/
│   ├── .gitkeep                   # keeps folder in git
│   ├── isolation_model.pkl        # auto-generated on first run
│   └── scaler.pkl                 # auto-generated on first run
└── abi/
    └── SimpleVaultUpgradeable.json
```

## Setup
1. **Install dependencies**
   ```powershell
   cd guardian_backend
   python -m venv .venv
   .\.venv\Scripts\activate
   pip install -r requirements.txt
   ```
2. **Create your `.env`** (use Sepolia or another testnet)
   ```env
  GEMINI_API_KEY=your-gemini-api-key
   RPC_URL=https://sepolia.infura.io/v3/your-project-id
   PRIVATE_KEY=0xyourprivatekey
   CONTRACT_ADDRESS=0xYourContractAddress
   CHAIN_ID=11155111
   ```
3. **Run the server**
   ```powershell
   uvicorn main:app --reload
   ```

First boot automatically trains the IsolationForest and saves `models/isolation_model.pkl` plus `models/scaler.pkl`.

## API Reference
### Health Check
- `GET /`
- **Response:** `{ "message": "Guardian Angel backend is running" }`

### Anomaly Detection
- `POST /detect/`
- **Body:**
  ```json
  { "metrics": [0.12, -0.4, 1.7, 0.03, 2.1, -0.8] }
  ```
- **Response:** risk score, anomaly flag, auto-pause metadata.

### AI Code Analysis
- `POST /analyze/`
- **Body:**
  ```json
  {
    "code": "function withdraw(uint amount) public { ... }"
  }
  ```
- **Response:** LLM vulnerability report + patch guidance.

### Manual Pause
- `POST /pause/`
- Triggers the smart contract `ownerPause()` function using `web3.py`.

## Example cURL Commands
```bash
# Health
curl http://127.0.0.1:8000/

# Status (latest anomaly/event + current threshold)
curl http://127.0.0.1:8000/status

# Recent logs
curl "http://127.0.0.1:8000/logs?limit=25"

# Anomaly detection
curl -X POST http://127.0.0.1:8000/detect/ \
  -H "Content-Type: application/json" \
  -d '{"metrics": [0.5, -0.3, 1.2, 0.7, -0.1, 2.3]}'

# AI analyzer
curl -X POST http://127.0.0.1:8000/analyze/ \
  -H "Content-Type: application/json" \
  -d '{"code": "function withdraw(uint amount) public { ... }"}'

# Generate patch
curl -X POST http://127.0.0.1:8000/generate-patch \
  -H "Content-Type: application/json" \
  -d '{"code":"contract C { function withdraw(uint a) public {} }","context":"Reentrancy risk in withdraw"}'

# Manual pause
curl -X POST http://127.0.0.1:8000/pause/

# WebSocket live feed (browser console example)
# const ws = new WebSocket('ws://127.0.0.1:8000/ws/live');
# ws.onmessage = (e) => console.log(JSON.parse(e.data));
```

## Notes
- Use **testnets only** for RPC + contract interactions.
- Never commit your real `.env`.
- The anomaly detector uses synthetic data and should be retrained with production telemetry for live deployments.
