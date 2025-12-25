import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { request, gql } from "graphql-request";
import { createToolResponse, createJsonResponse } from "../../types/index.js";

// ========================================
// Subgraph Endpoints
// ========================================

const SUBGRAPHS: Record<string, Record<number, string>> = {
  uniswap: {
    1: "https://api.thegraph.com/subgraphs/name/uniswap/uniswap-v3",
    42161: "https://api.thegraph.com/subgraphs/name/ianlapham/uniswap-arbitrum-one",
    10: "https://api.thegraph.com/subgraphs/name/ianlapham/optimism-post-regenesis",
    137: "https://api.thegraph.com/subgraphs/name/ianlapham/uniswap-v3-polygon",
  },
  aave: {
    1: "https://api.thegraph.com/subgraphs/name/aave/protocol-v3",
    42161: "https://api.thegraph.com/subgraphs/name/aave/protocol-v3-arbitrum",
    10: "https://api.thegraph.com/subgraphs/name/aave/protocol-v3-optimism",
    137: "https://api.thegraph.com/subgraphs/name/aave/protocol-v3-polygon",
  },
};

// ========================================
// The Graph Tools
// ========================================

const graphQuery = tool(
  "graph_query",
  "Execute a GraphQL query against any subgraph endpoint",
  {
    endpoint: z.string().describe("Subgraph endpoint URL"),
    query: z.string().describe("GraphQL query string"),
    variables: z.string().optional().describe("Query variables as JSON string"),
  },
  async ({ endpoint, query, variables }) => {
    try {
      const vars = variables ? JSON.parse(variables) : {};
      const result = await request(endpoint, query, vars);

      return createJsonResponse({
        endpoint,
        data: result,
      });
    } catch (error) {
      return createToolResponse(`GraphQL error: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const getUniswapPools = tool(
  "graph_uniswap_pools",
  "Query top Uniswap V3 pools by TVL on a chain",
  {
    chainId: z.number().default(1).describe("Chain ID"),
    limit: z.number().default(10).describe("Number of pools to return"),
  },
  async ({ chainId, limit }) => {
    try {
      const endpoint = SUBGRAPHS.uniswap[chainId];
      if (!endpoint) {
        return createToolResponse(`Uniswap subgraph not available for chain ${chainId}`, true);
      }

      const query = gql`
        query TopPools($limit: Int!) {
          pools(first: $limit, orderBy: totalValueLockedUSD, orderDirection: desc) {
            id
            token0 {
              symbol
              name
            }
            token1 {
              symbol
              name
            }
            feeTier
            liquidity
            totalValueLockedUSD
            volumeUSD
            token0Price
            token1Price
          }
        }
      `;

      const result = await request(endpoint, query, { limit }) as {
        pools: Array<{
          id: string;
          token0: { symbol: string; name: string };
          token1: { symbol: string; name: string };
          feeTier: string;
          totalValueLockedUSD: string;
          volumeUSD: string;
        }>;
      };

      return createJsonResponse({
        chainId,
        protocol: "Uniswap V3",
        pools: result.pools.map((p) => ({
          address: p.id,
          pair: `${p.token0.symbol}/${p.token1.symbol}`,
          feeTier: (parseInt(p.feeTier) / 10000).toFixed(2) + "%",
          tvl: "$" + parseFloat(p.totalValueLockedUSD).toLocaleString(undefined, { maximumFractionDigits: 0 }),
          volume: "$" + parseFloat(p.volumeUSD).toLocaleString(undefined, { maximumFractionDigits: 0 }),
        })),
      });
    } catch (error) {
      return createToolResponse(`Error querying Uniswap: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const getAaveMarkets = tool(
  "graph_aave_markets",
  "Query Aave V3 reserve markets on a chain",
  {
    chainId: z.number().default(1).describe("Chain ID"),
  },
  async ({ chainId }) => {
    try {
      const endpoint = SUBGRAPHS.aave[chainId];
      if (!endpoint) {
        return createToolResponse(`Aave subgraph not available for chain ${chainId}`, true);
      }

      const query = gql`
        query Markets {
          reserves(first: 20, orderBy: totalLiquidity, orderDirection: desc) {
            id
            symbol
            name
            decimals
            totalLiquidity
            totalCurrentVariableDebt
            liquidityRate
            variableBorrowRate
            utilizationRate
            price {
              priceInEth
            }
          }
        }
      `;

      const result = await request(endpoint, query) as {
        reserves: Array<{
          id: string;
          symbol: string;
          name: string;
          totalLiquidity: string;
          totalCurrentVariableDebt: string;
          liquidityRate: string;
          variableBorrowRate: string;
          utilizationRate: string;
        }>;
      };

      return createJsonResponse({
        chainId,
        protocol: "Aave V3",
        markets: result.reserves.map((r) => ({
          asset: r.symbol,
          name: r.name,
          totalLiquidity: r.totalLiquidity,
          totalBorrowed: r.totalCurrentVariableDebt,
          supplyAPY: (parseFloat(r.liquidityRate) / 1e25).toFixed(2) + "%",
          borrowAPY: (parseFloat(r.variableBorrowRate) / 1e25).toFixed(2) + "%",
          utilization: (parseFloat(r.utilizationRate) * 100).toFixed(2) + "%",
        })),
      });
    } catch (error) {
      return createToolResponse(`Error querying Aave: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const getTokenHolders = tool(
  "graph_token_holders",
  "Query top token holders from a token subgraph (if available)",
  {
    tokenAddress: z.string().describe("Token contract address"),
    chainId: z.number().default(1).describe("Chain ID"),
    limit: z.number().default(10).describe("Number of holders to return"),
  },
  async ({ tokenAddress, chainId, limit }) => {
    // Note: This is a simplified example - actual token holder data
    // would require a token-specific subgraph
    return createToolResponse(
      `Token holder queries require a token-specific subgraph. ` +
      `For ${tokenAddress} on chain ${chainId}, check Etherscan or use Moralis API instead.`,
      false
    );
  }
);

// ========================================
// Export MCP Server
// ========================================

export const graphServer = createSdkMcpServer({
  name: "the-graph",
  version: "1.0.0",
  tools: [graphQuery, getUniswapPools, getAaveMarkets, getTokenHolders],
});
