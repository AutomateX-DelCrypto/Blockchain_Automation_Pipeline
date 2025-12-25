import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { formatUnits, parseUnits, isAddress } from "viem";
import { getChainName, isChainSupported } from "../../lib/chains.js";
import { getToken } from "../../lib/tokens.js";
import { createToolResponse, createJsonResponse } from "../../types/index.js";

const ONEINCH_API_BASE = "https://api.1inch.dev/swap/v6.0";

// ========================================
// 1inch API Helper
// ========================================

async function oneInchFetch(endpoint: string, chainId: number): Promise<unknown> {
  const apiKey = process.env.ONEINCH_API_KEY;
  if (!apiKey) {
    throw new Error("ONEINCH_API_KEY environment variable is required");
  }

  const url = `${ONEINCH_API_BASE}/${chainId}${endpoint}`;
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`1inch API error: ${response.status} - ${error}`);
  }

  return response.json();
}

// ========================================
// 1inch Tools
// ========================================

const getQuote = tool(
  "oneinch_quote",
  "Get a swap quote from 1inch DEX aggregator - finds the best rate across multiple DEXs",
  {
    fromToken: z.string().describe("Source token address or symbol (e.g., 'ETH' or '0x...')"),
    toToken: z.string().describe("Destination token address or symbol"),
    amount: z.string().describe("Amount to swap in human-readable format (e.g., '1.5')"),
    chainId: z.number().default(1).describe("Chain ID (1=Ethereum, 42161=Arbitrum, etc.)"),
  },
  async ({ fromToken, toToken, amount, chainId }) => {
    try {
      if (!isChainSupported(chainId)) {
        return createToolResponse(`Unsupported chain ID: ${chainId}`, true);
      }

      // Resolve token symbols to addresses
      let fromAddress = fromToken;
      let toAddress = toToken;
      let fromDecimals = 18;
      let toDecimals = 18;

      const fromTokenInfo = getToken(chainId, fromToken);
      if (fromTokenInfo) {
        fromAddress = fromTokenInfo.address;
        fromDecimals = fromTokenInfo.decimals;
      } else if (!isAddress(fromToken)) {
        return createToolResponse(`Unknown token: ${fromToken}. Please use an address.`, true);
      }

      const toTokenInfo = getToken(chainId, toToken);
      if (toTokenInfo) {
        toAddress = toTokenInfo.address;
        toDecimals = toTokenInfo.decimals;
      } else if (!isAddress(toToken)) {
        return createToolResponse(`Unknown token: ${toToken}. Please use an address.`, true);
      }

      // Convert amount to wei
      const amountWei = parseUnits(amount, fromDecimals);

      // Get quote from 1inch
      const quote = await oneInchFetch(
        `/quote?src=${fromAddress}&dst=${toAddress}&amount=${amountWei.toString()}`,
        chainId
      ) as {
        dstAmount: string;
        gas: number;
        protocols: Array<Array<Array<{ name: string; part: number }>>>;
      };

      const toAmount = formatUnits(BigInt(quote.dstAmount), toDecimals);

      // Calculate exchange rate
      const rate = parseFloat(toAmount) / parseFloat(amount);

      // Extract protocol names
      const protocols = new Set<string>();
      for (const route of quote.protocols) {
        for (const hop of route) {
          for (const protocol of hop) {
            protocols.add(protocol.name);
          }
        }
      }

      return createJsonResponse({
        chain: getChainName(chainId),
        fromToken: fromTokenInfo?.symbol || fromToken,
        toToken: toTokenInfo?.symbol || toToken,
        fromAmount: amount,
        toAmount,
        rate: rate.toFixed(6),
        estimatedGas: quote.gas,
        protocols: Array.from(protocols),
      });
    } catch (error) {
      return createToolResponse(`Error getting quote: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const getSwapData = tool(
  "oneinch_swap",
  "Build a swap transaction using 1inch - returns calldata for execution",
  {
    fromToken: z.string().describe("Source token address or symbol"),
    toToken: z.string().describe("Destination token address or symbol"),
    amount: z.string().describe("Amount to swap in human-readable format"),
    fromAddress: z.string().describe("Wallet address executing the swap"),
    slippage: z.number().default(1).describe("Slippage tolerance in percent (e.g., 1 for 1%)"),
    chainId: z.number().default(1).describe("Chain ID"),
  },
  async ({ fromToken, toToken, amount, fromAddress, slippage, chainId }) => {
    try {
      if (!isAddress(fromAddress)) {
        return createToolResponse("Invalid wallet address", true);
      }

      // Resolve tokens
      let srcAddress = fromToken;
      let dstAddress = toToken;
      let fromDecimals = 18;

      const fromTokenInfo = getToken(chainId, fromToken);
      if (fromTokenInfo) {
        srcAddress = fromTokenInfo.address;
        fromDecimals = fromTokenInfo.decimals;
      }

      const toTokenInfo = getToken(chainId, toToken);
      if (toTokenInfo) {
        dstAddress = toTokenInfo.address;
      }

      const amountWei = parseUnits(amount, fromDecimals);

      const swapData = await oneInchFetch(
        `/swap?src=${srcAddress}&dst=${dstAddress}&amount=${amountWei.toString()}&from=${fromAddress}&slippage=${slippage}`,
        chainId
      ) as {
        tx: {
          to: string;
          data: string;
          value: string;
          gas: number;
        };
        dstAmount: string;
      };

      return createJsonResponse({
        chain: getChainName(chainId),
        swap: {
          from: fromTokenInfo?.symbol || fromToken,
          to: toTokenInfo?.symbol || toToken,
          amount,
          slippage: `${slippage}%`,
        },
        transaction: {
          to: swapData.tx.to,
          data: swapData.tx.data,
          value: swapData.tx.value,
          gasLimit: swapData.tx.gas,
        },
        warning: "Review transaction carefully before signing!",
      });
    } catch (error) {
      return createToolResponse(`Error building swap: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const getProtocols = tool(
  "oneinch_protocols",
  "List all DEX protocols supported by 1inch on a chain",
  {
    chainId: z.number().default(1).describe("Chain ID"),
  },
  async ({ chainId }) => {
    try {
      const data = await oneInchFetch("/liquidity-sources", chainId) as {
        protocols: Array<{ id: string; title: string; img: string }>;
      };

      return createJsonResponse({
        chain: getChainName(chainId),
        count: data.protocols.length,
        protocols: data.protocols.map((p) => ({
          id: p.id,
          name: p.title,
        })),
      });
    } catch (error) {
      return createToolResponse(`Error getting protocols: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const getTokens = tool(
  "oneinch_tokens",
  "List all tokens supported by 1inch on a chain",
  {
    chainId: z.number().default(1).describe("Chain ID"),
  },
  async ({ chainId }) => {
    try {
      const data = await oneInchFetch("/tokens", chainId) as {
        tokens: Record<string, { symbol: string; name: string; decimals: number; address: string }>;
      };

      const tokens = Object.values(data.tokens).slice(0, 50); // Limit to 50 for readability

      return createJsonResponse({
        chain: getChainName(chainId),
        totalTokens: Object.keys(data.tokens).length,
        sample: tokens.map((t) => ({
          symbol: t.symbol,
          name: t.name,
          decimals: t.decimals,
          address: t.address,
        })),
        note: "Showing first 50 tokens. Use token addresses for full list.",
      });
    } catch (error) {
      return createToolResponse(`Error getting tokens: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

// ========================================
// Export MCP Server
// ========================================

export const oneInchServer = createSdkMcpServer({
  name: "1inch-swap",
  version: "1.0.0",
  tools: [getQuote, getSwapData, getProtocols, getTokens],
});
