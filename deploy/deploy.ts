import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy, execute } = hre.deployments;

  const confidentialUsdt = await deploy("ConfidentialUSDT", {
    from: deployer,
    log: true,
  });

  const confidentialEth = await deploy("ConfidentialETH", {
    from: deployer,
    log: true,
  });

  const silentSwap = await deploy("SilentSwap", {
    from: deployer,
    args: [confidentialUsdt.address, confidentialEth.address],
    log: true,
  });

  const operatorExpiry = (1n << 48n) - 1n;
  const initialUsdtSupply = 100_000_000_000n; // 100k cUSDT (6 decimals)
  const initialEthSupply = 50_000_000n; // 50 cETH (6 decimals)
  const initialEthLiquidity = 1_000_000n; // 1 cETH
  const initialUsdtLiquidity = 3_000_000_000n; // 3000 cUSDT

  await execute("ConfidentialUSDT", { from: deployer, log: true }, "mint", deployer, initialUsdtSupply);
  await execute("ConfidentialETH", { from: deployer, log: true }, "mint", deployer, initialEthSupply);

  await execute("ConfidentialUSDT", { from: deployer, log: true }, "setOperator", silentSwap.address, operatorExpiry);
  await execute("ConfidentialETH", { from: deployer, log: true }, "setOperator", silentSwap.address, operatorExpiry);

  await execute(
    "SilentSwap",
    { from: deployer, log: true },
    "addLiquidity",
    initialUsdtLiquidity,
    initialEthLiquidity,
  );

  console.log(`ConfidentialUSDT: ${confidentialUsdt.address}`);
  console.log(`ConfidentialETH: ${confidentialEth.address}`);
  console.log(`SilentSwap pool: ${silentSwap.address}`);
};
export default func;
func.id = "deploy_silent_swap"; // id required to prevent reexecution
func.tags = ["SilentSwap"];
