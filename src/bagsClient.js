/**
 * bagsClient.js
 * Thin wrapper around the Bags.fm REST API.
 */

require("dotenv").config();
const axios = require("axios");
const logger = require("./logger");

const BASE_URL = process.env.BAGS_BASE_URL || "https://public-api-v2.bags.fm/api/v1";
const API_KEY = process.env.BAGS_API_KEY;

const client = axios.create({
  baseURL: BASE_URL,
  headers: {
    "x-api-key": API_KEY,
    "Content-Type": "application/json",
  },
  timeout: 30_000,
});

// ─── Fee Claiming ─────────────────────────────────────────────────────────────

/**
 * Fetch all claimable positions for a given wallet (agent wallet).
 * @param {string} walletPublicKey  Base58 Solana public key
 * @returns {Promise<object[]>}
 */
async function getClaimablePositions(walletPublicKey) {
  logger.info(`[bags] Fetching claimable positions for ${walletPublicKey}`);
  const { data } = await client.post("/fee-claiming/claimable-positions", {
    wallet: walletPublicKey,
  });
  if (!data.success) throw new Error(`getClaimablePositions failed: ${data.error}`);
  return data.response;
}

/**
 * Build claim transactions for a list of positions.
 * @param {string} walletPublicKey
 * @param {object[]} positions  Array returned by getClaimablePositions
 * @returns {Promise<string[]>}  Array of base64-encoded, partially-signed transactions
 */
async function buildClaimTransactions(walletPublicKey, positions) {
  logger.info(`[bags] Building claim transactions (${positions.length} positions)`);
  const { data } = await client.post("/fee-claiming/claim-transactions-v3", {
    wallet: walletPublicKey,
    positions,
  });
  if (!data.success) throw new Error(`buildClaimTransactions failed: ${data.error}`);
  return data.response.transactions; // array of base64 strings
}

// ─── Trade (Swap / Buyback) ────────────────────────────────────────────────────

/**
 * Get a swap quote for buying CLAWIDITY with SOL.
 * @param {string} inputMint   SOL mint (wrapped SOL: So11111111111111111111111111111111111111112)
 * @param {string} outputMint  CLAWIDITY token mint
 * @param {number} amountLamports  Amount of SOL in lamports
 * @returns {Promise<object>}
 */
async function getTradeQuote(inputMint, outputMint, amountLamports) {
  logger.info(`[bags] Getting trade quote: ${amountLamports} lamports → ${outputMint}`);
  const { data } = await client.get("/trade/quote", {
    params: {
      inputMint,
      outputMint,
      amount: amountLamports,
    },
  });
  if (!data.success) throw new Error(`getTradeQuote failed: ${data.error}`);
  return data.response;
}

/**
 * Build a swap (buy) transaction.
 * @param {string} walletPublicKey
 * @param {string} inputMint
 * @param {string} outputMint
 * @param {number} amountLamports
 * @param {number} slippageBps  Slippage in basis points (e.g. 100 = 1%)
 * @returns {Promise<string>}  base64-encoded transaction
 */
async function buildSwapTransaction(walletPublicKey, inputMint, outputMint, amountLamports, slippageBps = 200) {
  logger.info(`[bags] Building swap transaction`);
  const { data } = await client.post("/trade/swap", {
    wallet: walletPublicKey,
    inputMint,
    outputMint,
    amount: amountLamports,
    slippageBps,
  });
  if (!data.success) throw new Error(`buildSwapTransaction failed: ${data.error}`);
  return data.response.transaction; // base64
}

// ─── Analytics ────────────────────────────────────────────────────────────────

/**
 * Get lifetime fees for a token.
 * @param {string} tokenMint
 */
async function getTokenLifetimeFees(tokenMint) {
  const { data } = await client.get(`/analytics/token-lifetime-fees/${tokenMint}`);
  if (!data.success) throw new Error(`getTokenLifetimeFees failed: ${data.error}`);
  return data.response;
}

/**
 * Get claim stats for a token.
 * @param {string} tokenMint
 */
async function getTokenClaimStats(tokenMint) {
  const { data } = await client.get(`/analytics/token-claim-stats/${tokenMint}`);
  if (!data.success) throw new Error(`getTokenClaimStats failed: ${data.error}`);
  return data.response;
}

// ─── Sending ──────────────────────────────────────────────────────────────────

/**
 * Broadcast a signed, base64-encoded transaction via Bags' relay.
 * @param {string} signedTxBase64
 * @returns {Promise<string>}  Transaction signature
 */
async function sendTransaction(signedTxBase64) {
  logger.info(`[bags] Broadcasting transaction via Bags relay`);
  const { data } = await client.post("/solana/send-transaction", {
    transaction: signedTxBase64,
  });
  if (!data.success) throw new Error(`sendTransaction failed: ${data.error}`);
  return data.response.signature;
}

module.exports = {
  getClaimablePositions,
  buildClaimTransactions,
  getTradeQuote,
  buildSwapTransaction,
  getTokenLifetimeFees,
  getTokenClaimStats,
  sendTransaction,
};
