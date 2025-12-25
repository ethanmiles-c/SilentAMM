# SilentAMM

SilentAMM is a privacy-preserving automated market maker (AMM) built on Zama FHEVM. It implements a Uniswap v2-style pool for a single pair, cUSDT and cETH, with an initial price ratio of 3000 cUSDT = 1 cETH. The dApp keeps balances and swap amounts encrypted on-chain and lets users decrypt their own balances on demand in the UI.

This repository contains the smart contracts, deployment scripts, tasks, tests, and the React + Vite frontend.

## Project Goals

- Provide a Uniswap v2-style AMM for cUSDT/cETH with encrypted state and swaps.
- Make privacy usable: show encrypted balances by default and allow a user to decrypt their own balance with a single action.
- Keep developer ergonomics strong with Hardhat tasks, tests, and repeatable deployment scripts.

## Problems This Project Solves

- Public AMM swaps leak intent, balances, and trading activity. SilentAMM hides sensitive values using FHE.
- Users cannot safely share on-chain balances without revealing them. SilentAMM supports user-triggered decryption only for the owner.
- Developers want a clear reference implementation that combines Uniswap v2 mechanics with Zama FHEVM primitives.

## Advantages

- On-chain privacy for balances and swap inputs using Zama FHEVM.
- Familiar Uniswap v2-style pricing model with deterministic reserves and liquidity math.
- Simple, focused scope for one pair to reduce complexity and improve auditability.
- Clear separation of concerns in the frontend: viem for reads, ethers for writes.
- No reliance on browser storage or frontend environment variables, which reduces leakage and complexity.

## Feature Summary

- Single cUSDT/cETH pool with initial price ratio of 3000 cUSDT = 1 cETH.
- Add liquidity, remove liquidity, and swap between cUSDT and cETH.
- Encrypted balances visible in the UI with a decrypt action for user-owned data.
- Hardhat tasks for addresses, reserves, quotes, and LP balances.
- Local and Sepolia deployment flows.

## Architecture Overview

Smart contracts
- Confidential ERC20 tokens for cUSDT and cETH.
- AMM pool contract that tracks encrypted reserves and liquidity.
- Uniswap v2-style swap math and LP accounting.

Frontend
- React + Vite application in `src/`.
- Wallet connection via RainbowKit.
- viem used for read-only contract calls.
- ethers used for write transactions and signing.
- Encrypted balances displayed by default, with a decrypt action for user visibility.

Relayer and FHE
- The frontend uses the Zama relayer SDK to handle encrypted inputs and user decryption.
- All sensitive values remain encrypted on-chain until a user initiates a decrypt flow.

## Tech Stack

- Contracts: Solidity, Hardhat, hardhat-deploy
- Privacy: Zama FHEVM, @fhevm/solidity, @zama-fhe/relayer-sdk
- Frontend: React, Vite, RainbowKit, wagmi, viem, ethers
- Tests and tooling: Mocha, Chai, TypeScript, ESLint, Prettier

## Repository Structure

```
contracts/           Smart contracts
deploy/              Deployment scripts
tasks/               Hardhat tasks
test/                Contract tests
docs/                Zama reference docs used during development
src/                 Frontend (React + Vite)
deployments/         Deployment artifacts (ABI and addresses)
```

## Setup and Usage

### Prerequisites

- Node.js 20+
- npm
- A funded Sepolia account for deployment
- INFURA_API_KEY for Sepolia RPC access
- PRIVATE_KEY for the deployer account (no mnemonic is used)

### Install dependencies

At the repository root:

```bash
npm install
```

For the frontend:

```bash
cd src
npm install
```

### Environment variables (root only)

Create a `.env` file in the repository root:

```bash
INFURA_API_KEY=your_infura_key
PRIVATE_KEY=your_private_key
ETHERSCAN_API_KEY=optional_key_for_verification
```

Notes:
- Do not use a mnemonic. Deployment uses `PRIVATE_KEY` only.
- The frontend does not use environment variables.

### Compile and test

```bash
npm run compile
npm run test
```

Optional Sepolia test run:

```bash
npm run test:sepolia
```

### Local deployment

Start a local node:

```bash
npm run chain
```

Deploy contracts to the local node:

```bash
npm run deploy:localhost
```

### Sepolia deployment

Deploy contracts to Sepolia:

```bash
npm run deploy:sepolia
```

Verify a contract (replace with the deployed address):

```bash
npm run verify:sepolia -- <CONTRACT_ADDRESS>
```

### Hardhat tasks

Print local accounts:

```bash
npx hardhat accounts
```

Print deployed contract addresses:

```bash
npx hardhat task:addresses --network sepolia
```

Show current reserves and total liquidity:

```bash
npx hardhat task:reserves --network sepolia
```

Preview swap output:

```bash
npx hardhat task:quote --amount 1000000 --usdt-to-eth --network sepolia
```

Read LP balance:

```bash
npx hardhat task:liquidity --account 0xYourAddress --network sepolia
```

### Frontend usage

The frontend runs from `src/` and is configured to target Sepolia only.

1. Copy the latest ABI files from `deployments/sepolia` into the frontend contract folder.
2. Update the frontend contract addresses to match the Sepolia deployment.
3. Start the dev server:

```bash
cd src
npm run dev
```

In the UI:
- Connect a wallet.
- View encrypted balances.
- Click decrypt to reveal the balance for the connected account.
- Add or remove liquidity and perform swaps between cUSDT and cETH.

## Conventions and Constraints

- No Tailwind CSS in the frontend.
- No frontend environment variables.
- No localhost network usage in the frontend.
- No localStorage usage in the frontend.
- Frontend contract reads use viem; writes use ethers.
- ABI files used by the frontend must come from `deployments/sepolia`.

## Limitations

- Single trading pair (cUSDT/cETH) for the initial release.
- Not audited. Use at your own risk.
- Intended for testnet experimentation and learning.

## Future Roadmap

- Multi-pool support and dynamic pair creation.
- Adjustable fees and fee distribution options.
- Better UX around slippage, deadlines, and transaction progress.
- Analytics dashboard for liquidity and volume.
- Formal verification and audit preparation.
- Expanded relayer configuration options and network selection.
- Improved error handling and recovery flows for decrypt operations.

## License

BSD-3-Clause-Clear. See `LICENSE`.
