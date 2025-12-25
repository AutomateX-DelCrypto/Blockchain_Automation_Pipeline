import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { formatEther, formatUnits, parseUnits, isAddress, encodeFunctionData, type Abi } from "viem";
import { getPublicClient, getGasPrice, estimateGas } from "../../lib/clients.js";
import { getToken, getTokenByAddress, listTokens } from "../../lib/tokens.js";
import { getChainName, isChainSupported } from "../../lib/chains.js";
import { createToolResponse, createJsonResponse } from "../../types/index.js";

// ERC20 ABI for token operations
const ERC20_ABI = [
  {
    name: "balanceOf",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "decimals",
    type: "function",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
  },
  {
    name: "symbol",
    type: "function",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "string" }],
  },
  {
    name: "name",
    type: "function",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "string" }],
  },
] as const;

// ========================================
// Viem Wallet Tools
// ========================================

const getBalance = tool(
  "get_balance",
  "Get the native token balance (ETH, MATIC, etc.) for an address on a specific chain",
  {
    address: z.string().describe("Wallet address to check"),
    chainId: z.number().default(1).describe("Chain ID (1=Ethereum, 42161=Arbitrum, 10=Optimism, 8453=Base, 137=Polygon)"),
  },
  async ({ address, chainId }) => {
    try {
      if (!isAddress(address)) {
        return createToolResponse(`Invalid address: ${address}`, true);
      }
      if (!isChainSupported(chainId)) {
        return createToolResponse(`Unsupported chain ID: ${chainId}`, true);
      }

      const client = getPublicClient(chainId);
      const balance = await client.getBalance({ address: address as `0x${string}` });
      const formatted = formatEther(balance);

      const nativeSymbol = chainId === 137 ? "MATIC" : "ETH";

      return createJsonResponse({
        address,
        chain: getChainName(chainId),
        chainId,
        balance: formatted,
        symbol: nativeSymbol,
        raw: balance.toString(),
      });
    } catch (error) {
      return createToolResponse(`Error getting balance: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const getTokenBalance = tool(
  "get_token_balance",
  "Get the ERC20 token balance for an address",
  {
    address: z.string().describe("Wallet address to check"),
    tokenAddress: z.string().describe("Token contract address"),
    chainId: z.number().default(1).describe("Chain ID"),
  },
  async ({ address, tokenAddress, chainId }) => {
    try {
      if (!isAddress(address) || !isAddress(tokenAddress)) {
        return createToolResponse("Invalid address format", true);
      }

      const client = getPublicClient(chainId);

      // Get balance and token info
      const [balance, decimals, symbol] = await Promise.all([
        client.readContract({
          address: tokenAddress as `0x${string}`,
          abi: ERC20_ABI,
          functionName: "balanceOf",
          args: [address as `0x${string}`],
        }),
        client.readContract({
          address: tokenAddress as `0x${string}`,
          abi: ERC20_ABI,
          functionName: "decimals",
        }),
        client.readContract({
          address: tokenAddress as `0x${string}`,
          abi: ERC20_ABI,
          functionName: "symbol",
        }),
      ]);

      const formatted = formatUnits(balance as bigint, decimals as number);

      return createJsonResponse({
        address,
        chain: getChainName(chainId),
        token: {
          address: tokenAddress,
          symbol,
          decimals,
        },
        balance: formatted,
        raw: (balance as bigint).toString(),
      });
    } catch (error) {
      return createToolResponse(`Error getting token balance: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const getTokenInfo = tool(
  "get_token_info",
  "Get token metadata (symbol, name, decimals) for a token address or symbol",
  {
    token: z.string().describe("Token address or symbol (e.g., 'USDC' or '0x...')"),
    chainId: z.number().default(1).describe("Chain ID"),
  },
  async ({ token, chainId }) => {
    try {
      // First try to find in our registry
      let tokenInfo = getToken(chainId, token);

      if (!tokenInfo && isAddress(token)) {
        tokenInfo = getTokenByAddress(chainId, token as `0x${string}`);

        // If not in registry, fetch from chain
        if (!tokenInfo) {
          const client = getPublicClient(chainId);
          const [decimals, symbol, name] = await Promise.all([
            client.readContract({
              address: token as `0x${string}`,
              abi: ERC20_ABI,
              functionName: "decimals",
            }),
            client.readContract({
              address: token as `0x${string}`,
              abi: ERC20_ABI,
              functionName: "symbol",
            }),
            client.readContract({
              address: token as `0x${string}`,
              abi: ERC20_ABI,
              functionName: "name",
            }),
          ]);

          return createJsonResponse({
            address: token,
            symbol,
            name,
            decimals,
            chainId,
            source: "on-chain",
          });
        }
      }

      if (!tokenInfo) {
        return createToolResponse(`Token not found: ${token} on chain ${chainId}`, true);
      }

      return createJsonResponse({
        ...tokenInfo,
        source: "registry",
      });
    } catch (error) {
      return createToolResponse(`Error getting token info: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const listSupportedTokens = tool(
  "list_tokens",
  "List all supported tokens on a chain",
  {
    chainId: z.number().default(1).describe("Chain ID"),
  },
  async ({ chainId }) => {
    const tokens = listTokens(chainId);
    if (tokens.length === 0) {
      return createToolResponse(`No tokens registered for chain ${chainId}`, true);
    }

    return createJsonResponse({
      chain: getChainName(chainId),
      chainId,
      tokens: tokens.map((t) => ({
        symbol: t.symbol,
        name: t.name,
        address: t.address,
        decimals: t.decimals,
      })),
    });
  }
);

const estimateGasTool = tool(
  "estimate_gas",
  "Estimate gas for a transaction",
  {
    to: z.string().describe("Destination address"),
    data: z.string().optional().describe("Transaction calldata (hex)"),
    value: z.string().optional().describe("Value in ETH (e.g., '0.1')"),
    chainId: z.number().default(1).describe("Chain ID"),
  },
  async ({ to, data, value, chainId }) => {
    try {
      if (!isAddress(to)) {
        return createToolResponse("Invalid destination address", true);
      }

      const client = getPublicClient(chainId);

      const params: {
        to: `0x${string}`;
        data?: `0x${string}`;
        value?: bigint;
      } = {
        to: to as `0x${string}`,
      };

      if (data) {
        params.data = data as `0x${string}`;
      }
      if (value) {
        params.value = parseUnits(value, 18);
      }

      const [gasEstimate, gasPrice] = await Promise.all([
        estimateGas(chainId, params),
        getGasPrice(chainId),
      ]);

      const gasCostWei = gasEstimate * gasPrice;
      const gasCostEth = formatEther(gasCostWei);

      return createJsonResponse({
        chain: getChainName(chainId),
        gasLimit: gasEstimate.toString(),
        gasPrice: formatUnits(gasPrice, 9) + " gwei",
        estimatedCost: gasCostEth + " ETH",
        estimatedCostWei: gasCostWei.toString(),
      });
    } catch (error) {
      return createToolResponse(`Error estimating gas: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const encodeCalldata = tool(
  "encode_function_data",
  "Encode function calldata for a contract call",
  {
    abi: z.string().describe("Function ABI as JSON string"),
    functionName: z.string().describe("Function name to call"),
    args: z.string().optional().describe("Function arguments as JSON array"),
  },
  async ({ abi, functionName, args }) => {
    try {
      const parsedAbi = JSON.parse(abi) as Abi;
      const parsedArgs = args ? JSON.parse(args) : [];

      const calldata = encodeFunctionData({
        abi: parsedAbi,
        functionName,
        args: parsedArgs,
      });

      return createJsonResponse({
        functionName,
        args: parsedArgs,
        calldata,
      });
    } catch (error) {
      return createToolResponse(`Error encoding calldata: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

// ========================================
// Export MCP Server
// ========================================

export const viemServer = createSdkMcpServer({
  name: "viem-wallet",
  version: "1.0.0",
  tools: [
    getBalance,
    getTokenBalance,
    getTokenInfo,
    listSupportedTokens,
    estimateGasTool,
    encodeCalldata,
  ],
});
