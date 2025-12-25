import { createPublicClient, http, type PublicClient, type Chain } from "viem";
import { SUPPORTED_CHAINS, getChainConfig } from "./chains.js";

// ========================================
// Client Cache
// ========================================

const clientCache = new Map<number, PublicClient>();

// ========================================
// Public Client Factory
// ========================================

export function getPublicClient(chainId: number): PublicClient {
  // Check cache first
  const cached = clientCache.get(chainId);
  if (cached) return cached;

  // Validate chain
  const chain = SUPPORTED_CHAINS[chainId];
  if (!chain) {
    throw new Error(`Unsupported chain ID: ${chainId}. Supported: ${Object.keys(SUPPORTED_CHAINS).join(", ")}`);
  }

  // Get RPC URL from config
  const config = getChainConfig(chainId);

  // Create client
  const client = createPublicClient({
    chain: chain as Chain,
    transport: http(config.rpcUrl),
    batch: {
      multicall: true, // Enable multicall batching
    },
  });

  // Cache it
  clientCache.set(chainId, client);

  return client;
}

// ========================================
// Multi-Chain Operations
// ========================================

export async function getBalanceOnChain(
  chainId: number,
  address: `0x${string}`
): Promise<bigint> {
  const client = getPublicClient(chainId);
  return client.getBalance({ address });
}

export async function getBlockNumber(chainId: number): Promise<bigint> {
  const client = getPublicClient(chainId);
  return client.getBlockNumber();
}

// ========================================
// Contract Reading
// ========================================

export async function readContract<T>(
  chainId: number,
  params: {
    address: `0x${string}`;
    abi: readonly unknown[];
    functionName: string;
    args?: readonly unknown[];
  }
): Promise<T> {
  const client = getPublicClient(chainId);
  return client.readContract(params) as Promise<T>;
}

// ========================================
// Multicall
// ========================================

export async function multicall(
  chainId: number,
  contracts: {
    address: `0x${string}`;
    abi: readonly unknown[];
    functionName: string;
    args?: readonly unknown[];
  }[]
): Promise<readonly unknown[]> {
  const client = getPublicClient(chainId);
  // Use type assertion to satisfy viem's strict Abi type requirement
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const results = await client.multicall({ contracts: contracts as any });
  return results;
}

// ========================================
// Gas Estimation
// ========================================

export async function estimateGas(
  chainId: number,
  params: {
    to: `0x${string}`;
    data?: `0x${string}`;
    value?: bigint;
    account?: `0x${string}`;
  }
): Promise<bigint> {
  const client = getPublicClient(chainId);
  return client.estimateGas(params);
}

export async function getGasPrice(chainId: number): Promise<bigint> {
  const client = getPublicClient(chainId);
  return client.getGasPrice();
}

// ========================================
// Clear Cache (for testing or reconnection)
// ========================================

export function clearClientCache(): void {
  clientCache.clear();
}
