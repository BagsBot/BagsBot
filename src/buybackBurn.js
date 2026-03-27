require("dotenv").config();
const { ethers } = require("ethers");
const logger = require("./logger");
const BagsRouterABI = require("../abi/BagsRouter.json");
const ERC20ABI = require("../abi/ERC20.json");

const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

const BURN_ADDRESS = process.env.BURN_ADDRESS || "0x000000000000000000000000000000000000dEaD";
const WETH_ADDRESS = "0x4200000000000000000000000000000000000006"; // Base WETH

async function buybackAndBurn() {
  logger.info("🔥 Starting Clawidity Buyback & Burn...");

  const router = new ethers.Contract(
    process.env.BAGS_ROUTER_ADDRESS,
    BagsRouterABI,
    wallet
  );

  const token = new ethers.Contract(
    process.env.CLAWIDITY_TOKEN_ADDRESS,
    ERC20ABI,
    wallet
  );

  try {
    // Check ETH balance
    const ethBalance = await provider.getBalance(wallet.address);
    const ethBalanceFormatted = ethers.formatEther(ethBalance);
    logger.info(`💎 Agent ETH balance: ${ethBalanceFormatted} ETH`);

    // Keep some ETH for gas, use the rest for buyback
    const gasReserve = ethers.parseEther("0.001");
    if (ethBalance <= gasReserve) {
      logger.info("⚠️  Not enough ETH for buyback after gas reserve.");
      return null;
    }

    const buybackAmount = ethBalance - gasReserve;
    const buybackEth = ethers.formatEther(buybackAmount);
    logger.info(`🛒 Buying back with ${buybackEth} ETH...`);

    // Calculate expected output with slippage
    const path = [WETH_ADDRESS, process.env.CLAWIDITY_TOKEN_ADDRESS];
    const amounts = await router.getAmountsOut(buybackAmount, path);
    const expectedTokens = amounts[1];
    const slippage = parseInt(process.env.BUYBACK_SLIPPAGE_PERCENT || "5");
    const minOut = (expectedTokens * BigInt(100 - slippage)) / BigInt(100);

    logger.info(`📊 Expected tokens: ${ethers.formatUnits(expectedTokens, 18)} CLAWIDITY`);
    logger.info(`📊 Min tokens (${slippage}% slippage): ${ethers.formatUnits(minOut, 18)} CLAWIDITY`);

    // Execute swap — buy tokens, send directly to BURN address
    const deadline = Math.floor(Date.now() / 1000) + 300; // 5 min deadline
    const tx = await router.swapExactETHForTokens(
      minOut,
      path,
      BURN_ADDRESS, // ← tokens go DIRECTLY to burn address
      deadline,
      { value: buybackAmount }
    );

    logger.info(`⏳ Buyback tx submitted: ${tx.hash}`);
    const receipt = await tx.wait();
    logger.info(`✅ Buyback complete! Tx: ${receipt.hash}`);

    // Log how many tokens were burned
    const burnBalance = await token.balanceOf(BURN_ADDRESS);
    const totalSupply = await token.totalSupply();
    const decimals = await token.decimals();
    const burnedFormatted = ethers.formatUnits(burnBalance, decimals);
    const supplyFormatted = ethers.formatUnits(totalSupply, decimals);
    const burnPercent = ((Number(burnBalance) / Number(totalSupply)) * 100).toFixed(4);

    logger.info(`🔥 Total burned: ${burnedFormatted} CLAWIDITY (${burnPercent}% of supply)`);
    logger.info(`📦 Remaining supply: ${supplyFormatted} CLAWIDITY`);

    return {
      txHash: receipt.hash,
      ethSpent: buybackEth,
      totalBurned: burnedFormatted,
      burnPercent,
    };
  } catch (error) {
    logger.error(`❌ Buyback & Burn error: ${error.message}`);
    throw error;
  }
}

// Run standalone
if (require.main === module) {
  buybackAndBurn()
    .then((result) => {
      if (result) logger.info(`🎉 Buyback & burn complete: ${JSON.stringify(result)}`);
      process.exit(0);
    })
    .catch((err) => {
      logger.error(err.message);
      process.exit(1);
    });
}

module.exports = { buybackAndBurn };
