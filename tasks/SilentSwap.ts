import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

task("task:addresses", "Prints deployed token and pool addresses").setAction(async function (
  _taskArguments: TaskArguments,
  hre,
) {
  const { deployments } = hre;

  const usdt = await deployments.get("ConfidentialUSDT");
  const eth = await deployments.get("ConfidentialETH");
  const pool = await deployments.get("SilentSwap");

  console.log(`ConfidentialUSDT: ${usdt.address}`);
  console.log(`ConfidentialETH : ${eth.address}`);
  console.log(`SilentSwap pool : ${pool.address}`);
});

task("task:reserves", "Shows current pool reserves and total liquidity").setAction(async function (
  _taskArguments: TaskArguments,
  hre,
) {
  const { deployments, ethers } = hre;
  const poolDeployment = await deployments.get("SilentSwap");
  const pool = await ethers.getContractAt("SilentSwap", poolDeployment.address);

  const reserves = await pool.getReserves();
  const totalLiquidity = await pool.totalLiquidity();

  console.log(`Pool: ${poolDeployment.address}`);
  console.log(`cUSDT reserve: ${reserves[0].toString()}`);
  console.log(`cETH reserve : ${reserves[1].toString()}`);
  console.log(`Total LP     : ${totalLiquidity.toString()}`);
});

task("task:quote", "Previews a swap output").addParam("amount", "Input amount in token decimals").addFlag(
  "usdtToEth",
  "Swap cUSDT to cETH (defaults to cETH to cUSDT when omitted)",
).setAction(async function (taskArguments: TaskArguments, hre) {
  const { deployments, ethers } = hre;
  const poolDeployment = await deployments.get("SilentSwap");
  const pool = await ethers.getContractAt("SilentSwap", poolDeployment.address);

  const amountIn = BigInt(taskArguments.amount);
  const usdtToEth = Boolean(taskArguments.usdtToEth);

  const amountOut = await pool.getQuote(amountIn, usdtToEth);

  console.log(
    `${usdtToEth ? "cUSDT->cETH" : "cETH->cUSDT"} for ${amountIn.toString()} returns ${amountOut.toString()}`,
  );
});

task("task:liquidity", "Reads LP balance for an address")
  .addOptionalParam("account", "Account address (defaults to first signer)")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { deployments, ethers } = hre;
    const poolDeployment = await deployments.get("SilentSwap");
    const pool = await ethers.getContractAt("SilentSwap", poolDeployment.address);

    const signers = await ethers.getSigners();
    const account: string = taskArguments.account ?? signers[0].address;

    const balance = await pool.getLiquidity(account);
    console.log(`LP balance for ${account}: ${balance.toString()}`);
  });
