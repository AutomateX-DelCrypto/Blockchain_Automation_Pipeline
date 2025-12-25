import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { getChainName, isChainSupported } from "../../lib/chains.js";
import { getToken } from "../../lib/tokens.js";
import { createToolResponse, createJsonResponse } from "../../types/index.js";
import { parseUnits, formatUnits, isAddress } from "viem";

const LIFI_API_BASE = "https://li.quest/v1";

// ========================================
// Li.Fi API Helper
// ========================================

async function lifiFetch(endpoint: string, params?: Record<string, string | number>): Promise<unknown> {
  const url = new URL(`${LIFI_API_BASE}${endpoint}`);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      url.searchParams.append(key, String(value));
    });
  }

  const response = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Li.Fi API error: ${response.status} - ${error}`);
  }

  return response.json();
}

// ========================================
// Li.Fi Bridge Tools
// ========================================

const getBridgeQuote = tool(
  "lifi_quote",
  "Get a cross-chain bridge quote from Li.Fi aggregator - finds the best route across multiple bridges",
  {
    fromChainId: z.number().describe("Source chain ID"),
    toChainId: z.number().describe("Destination chain ID"),
    fromToken: z.string().describe("Source token address or symbol"),
    toToken: z.string().describe("Destination token address or symbol"),
    fromAmount: z.string().describe("Amount to bridge (human readable)"),
    fromAddress: z.string().describe("Sender wallet address"),
  },
  async ({ fromChainId, toChainId, fromToken, toToken, fromAmount, fromAddress }) => {
    try {
      if (!isAddress(fromAddress)) {
        return createToolResponse("Invalid wallet address", true);
      }

      // Resolve token addresses
      let fromTokenAddress = fromToken;
      let toTokenAddress = toToken;
      let fromDecimals = 18;
      let toDecimals = 18;

      const fromTokenInfo = getToken(fromChainId, fromToken);
      if (fromTokenInfo) {
        fromTokenAddress = fromTokenInfo.address;
        fromDecimals = fromTokenInfo.decimals;
      } else if (!isAddress(fromToken)) {
        return createToolResponse(`Unknown token: ${fromToken}`, true);
      }

      const toTokenInfo = getToken(toChainId, toToken);
      if (toTokenInfo) {
        toTokenAddress = toTokenInfo.address;
        toDecimals = toTokenInfo.decimals;
      } else if (!isAddress(toToken)) {
        return createToolResponse(`Unknown token: ${toToken}`, true);
      }

      const amountWei = parseUnits(fromAmount, fromDecimals);

      const quote = await lifiFetch("/quote", {
        fromChain: fromChainId,
        toChain: toChainId,
        fromToken: fromTokenAddress,
        toToken: toTokenAddress,
        fromAmount: amountWei.toString(),
        fromAddress,
      }) as {
        estimate: {
          toAmount: string;
          toAmountMin: string;
          executionDuration: number;
          gasCosts: Array<{ amountUSD: string }>;
          feeCosts: Array<{ amountUSD: string }>;
        };
        action: {
          fromToken: { symbol: string };
          toToken: { symbol: string };
        };
        toolDetails: {
          name: string;
          key: string;
        };
      };

      const toAmount = formatUnits(BigInt(quote.estimate.toAmount), toDecimals);
      const toAmountMin = formatUnits(BigInt(quote.estimate.toAmountMin), toDecimals);

      // Calculate total fees
      const gasCostUSD = quote.estimate.gasCosts.reduce(
        (sum, c) => sum + parseFloat(c.amountUSD || "0"),
        0
      );
      const feeCostUSD = quote.estimate.feeCosts.reduce(
        (sum, c) => sum + parseFloat(c.amountUSD || "0"),
        0
      );

      return createJsonResponse({
        route: {
          from: `${fromTokenInfo?.symbol || fromToken} on ${getChainName(fromChainId)}`,
          to: `${toTokenInfo?.symbol || toToken} on ${getChainName(toChainId)}`,
          amount: fromAmount,
        },
        estimate: {
          toAmount,
          minReceived: toAmountMin,
          estimatedTime: `${Math.ceil(quote.estimate.executionDuration / 60)} minutes`,
          gasCostUSD: `$${gasCostUSD.toFixed(2)}`,
          bridgeFeeUSD: `$${feeCostUSD.toFixed(2)}`,
          totalCostUSD: `$${(gasCostUSD + feeCostUSD).toFixed(2)}`,
        },
        bridge: {
          name: quote.toolDetails.name,
          provider: quote.toolDetails.key,
        },
      });
    } catch (error) {
      return createToolResponse(`Error getting bridge quote: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const getAllRoutes = tool(
  "lifi_routes",
  "Get all available bridge routes between two chains for comparison",
  {
    fromChainId: z.number().describe("Source chain ID"),
    toChainId: z.number().describe("Destination chain ID"),
    fromToken: z.string().describe("Source token address"),
    toToken: z.string().describe("Destination token address"),
    fromAmount: z.string().describe("Amount in wei"),
    fromAddress: z.string().describe("Sender wallet address"),
  },
  async ({ fromChainId, toChainId, fromToken, toToken, fromAmount, fromAddress }) => {
    try {
      const routes = await lifiFetch("/routes", {
        fromChainId,
        toChainId,
        fromTokenAddress: fromToken,
        toTokenAddress: toToken,
        fromAmount,
        fromAddress,
      }) as {
        routes: Array<{
          id: string;
          steps: Array<{
            tool: string;
            action: {
              fromAmount: string;
              toAmount: string;
            };
            estimate: {
              executionDuration: number;
            };
          }>;
          gasCostUSD: string;
          toAmount: string;
        }>;
      };

      return createJsonResponse({
        fromChain: getChainName(fromChainId),
        toChain: getChainName(toChainId),
        routeCount: routes.routes.length,
        routes: routes.routes.slice(0, 5).map((r, i) => ({
          rank: i + 1,
          routeId: r.id,
          steps: r.steps.length,
          bridges: r.steps.map((s) => s.tool),
          toAmount: r.toAmount,
          estimatedTime: `${Math.ceil(
            r.steps.reduce((sum, s) => sum + s.estimate.executionDuration, 0) / 60
          )} minutes`,
          gasCostUSD: r.gasCostUSD,
        })),
      });
    } catch (error) {
      return createToolResponse(`Error getting routes: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const getBridgeStatus = tool(
  "lifi_status",
  "Check the status of a cross-chain bridge transaction",
  {
    txHash: z.string().describe("Transaction hash on source chain"),
    fromChainId: z.number().describe("Source chain ID"),
    toChainId: z.number().describe("Destination chain ID"),
  },
  async ({ txHash, fromChainId, toChainId }) => {
    try {
      const status = await lifiFetch("/status", {
        txHash,
        fromChain: fromChainId,
        toChain: toChainId,
      }) as {
        status: string;
        substatus?: string;
        substatusMessage?: string;
        sending?: {
          txHash: string;
          amount: string;
        };
        receiving?: {
          txHash: string;
          amount: string;
        };
      };

      return createJsonResponse({
        txHash,
        fromChain: getChainName(fromChainId),
        toChain: getChainName(toChainId),
        status: status.status,
        substatus: status.substatus,
        message: status.substatusMessage,
        sending: status.sending
          ? {
              txHash: status.sending.txHash,
              amount: status.sending.amount,
            }
          : undefined,
        receiving: status.receiving
          ? {
              txHash: status.receiving.txHash,
              amount: status.receiving.amount,
            }
          : undefined,
      });
    } catch (error) {
      return createToolResponse(`Error getting status: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const getSupportedChains = tool(
  "lifi_chains",
  "Get all chains supported by Li.Fi for bridging",
  {},
  async () => {
    try {
      const chains = await lifiFetch("/chains") as {
        chains: Array<{
          id: number;
          name: string;
          key: string;
          nativeToken: {
            symbol: string;
          };
        }>;
      };

      return createJsonResponse({
        count: chains.chains.length,
        chains: chains.chains.map((c) => ({
          id: c.id,
          name: c.name,
          key: c.key,
          nativeToken: c.nativeToken.symbol,
        })),
      });
    } catch (error) {
      return createToolResponse(`Error getting chains: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

// ========================================
// Export MCP Server
// ========================================

export const lifiServer = createSdkMcpServer({
  name: "lifi-bridge",
  version: "1.0.0",
  tools: [getBridgeQuote, getAllRoutes, getBridgeStatus, getSupportedChains],
});
