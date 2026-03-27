/**
 * wallet.js
 * Loads the agent's Solana keypair and provides signing helpers.
 */

require("dotenv").config();
const { Keypair, Transaction, Connection, PublicKey } = require("@solana/web3.js");
const bs58 = require("bs58");
const logger = require("./logger");

let _keypair = null;

function getKeypair() {
  if (_keypair) return _keypair;
  const raw = process.env.AGENT_PRIVATE_KEY;
  if (!raw) throw new Error("AGENT_PRIVATE_KEY not set in .env");
  // Support both base58 and JSON array formats
  if (raw.startsWith("[")) {
    _keypair = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
  } else {
    _keypair = Keypair.fromSecretKey(bs58.decode(raw));
  }
  logger.info(`[wallet] Loaded keypair: ${_keypair.publicKey.toBase58()}`);
  return _keypair;
}

function getPublicKey() {
  return getKeypair().publicKey.toBase58();
}

function getConnection() {
  const rpc = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
  return new Connection(rpc, "confirmed");
}

/**
 * Sign a base64-encoded transaction and return it as base64.
 * @param {string} txBase64
 * @returns {string}  Signed base64 transaction
 */
async function signTransaction(txBase64) {
  const kp = getKeypair();
  const conn = getConnection();
  const txBuffer = Buffer.from(txBase64, "base64");
  const tx = Transaction.from(txBuffer);
  const { blockhash } = await conn.getLatestBlockhash();
  tx.recentBlockhash = blockhash;
  tx.feePayer = kp.publicKey;
  tx.sign(kp);
  return tx.serialize().toString("base64");
}

/**
 * Get the agent wallet's SOL balance in lamports.
 */
async function getSolBalance() {
  const conn = getConnection();
  const kp = getKeypair();
  return conn.getBalance(kp.publicKey);
}

/**
 * Burn tokens by sending them to the burn address (token account with 0 balance trick).
 * In practice on Solana: burn via spl-token burn instruction.
 */
async function burnTokens(tokenMint, tokenAccountPubkey, amount) {
  const { burnChecked, createBurnCheckedInstruction, getAccount, getMint } = require("@solana/spl-token");
  const conn = getConnection();
  const kp = getKeypair();

  const mintInfo = await getMint(conn, new PublicKey(tokenMint));
  const decimals = mintInfo.decimals;

  const ix = createBurnCheckedInstruction(
    new PublicKey(tokenAccountPubkey),
    new PublicKey(tokenMint),
    kp.publicKey,
    BigInt(amount),
    decimals
  );

  const tx = new Transaction().add(ix);
  const { blockhash } = await conn.getLatestBlockhash();
  tx.recentBlockhash = blockhash;
  tx.feePayer = kp.publicKey;
  tx.sign(kp);

  const sig = await conn.sendRawTransaction(tx.serialize());
  await conn.confirmTransaction(sig, "confirmed");
  logger.info(`[wallet] Burn tx confirmed: ${sig}`);
  return sig;
}

module.exports = { getKeypair, getPublicKey, getConnection, signTransaction, getSolBalance, burnTokens };
