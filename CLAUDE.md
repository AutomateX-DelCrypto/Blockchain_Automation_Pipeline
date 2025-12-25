# Blockchain Automation Pipeline

## Overview

This is a **Minimal Killer Stack** blockchain automation pipeline using Claude Agent SDK orchestrator with specialized subagents.

## Stack

| Component | Purpose |
|-----------|---------|
| **Claude Agent SDK** | Brain (orchestration) |
| **Viem** | Wallet & transactions |
| **1inch** | DEX aggregation swaps |
| **Aave V3** | Lending/borrowing |
| **Tenderly** | Transaction simulation |
| **The Graph** | On-chain data queries |
| **Li.Fi** | Cross-chain bridging |

## Architecture

```
Orchestrator Agent
       │
       ├── defi-agent (1inch swaps, Aave lending)
       ├── data-agent (The Graph queries)
       ├── security-agent (Tenderly simulation)
       ├── bridge-agent (Li.Fi bridging)
       └── wallet-agent (Viem operations)
```

## Commands

```bash
# Install dependencies
bun install

# Run the CLI
bun start

# With options
bun start --verbose
bun start --chain 42161  # Arbitrum
bun start --dry-run

# Typecheck
bun run typecheck
```

## CLI Commands

| Command | Description |
|---------|-------------|
| `/agents` | List available subagents |
| `/agent <name>` | Show agent details |
| `/cost` | Show session cost summary |
| `/clear` | Clear the screen |
| `/exit` | Exit the CLI |

## Subagents

### defi
Token swaps via 1inch and lending/borrowing via Aave V3.

### data
On-chain data queries via The Graph subgraphs.

### security
Transaction simulation via Tenderly before execution.

### bridge
Cross-chain asset bridging via Li.Fi aggregator.

### wallet
Balance checks, gas estimation, and transaction building via Viem.

## Supported Chains

| Chain | ID | Native Token |
|-------|-----|--------------|
| Ethereum | 1 | ETH |
| Arbitrum | 42161 | ETH |
| Optimism | 10 | ETH |
| Base | 8453 | ETH |
| Polygon | 137 | MATIC |

## Environment Variables

Copy `.env.example` to `.env` and fill in:

```bash
# Required
ANTHROPIC_API_KEY=

# RPC URLs (get from Alchemy/Infura)
ETH_RPC_URL=
ARB_RPC_URL=
OP_RPC_URL=
BASE_RPC_URL=
POLYGON_RPC_URL=

# API Keys
ONEINCH_API_KEY=
TENDERLY_ACCESS_KEY=
TENDERLY_ACCOUNT=
TENDERLY_PROJECT=
GRAPH_API_KEY=
```

## Example Workflows

```
> Check my ETH balance on 0x1234...
> Swap 1 ETH to USDC on Arbitrum with best rate
> What are the current Aave interest rates?
> Bridge 100 USDC from Ethereum to Base
> Simulate this transaction before executing
```

## Directory Structure

```
src/
├── index.ts           # CLI entry point
├── orchestrator.ts    # Main orchestrator
├── agents/            # Subagent definitions
├── mcp/               # MCP tool servers
├── lib/               # Shared utilities
└── types/             # Type definitions
```
