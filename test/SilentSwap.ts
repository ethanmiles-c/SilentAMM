import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { ConfidentialETH, ConfidentialUSDT, SilentSwap } from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
};

const OPERATOR_EXPIRY = (1n << 48n) - 1n;

function sqrtBigInt(value: bigint): bigint {
  if (value < 2n) {
    return value;
  }
  let z = value;
  let x = value / 2n + 1n;
  while (x < z) {
    z = x;
    x = (value / x + x) / 2n;
  }
  return z;
}

async function decryptBalance(
  token: ConfidentialUSDT | ConfidentialETH,
  owner: HardhatEthersSigner,
): Promise<bigint> {
  const encrypted = await token.confidentialBalanceOf(owner.address);
  return fhevm.userDecryptEuint(FhevmType.euint64, encrypted, await token.getAddress(), owner);
}

describe("SilentSwap", function () {
  let signers: Signers;
  let cUsdt: ConfidentialUSDT;
  let cEth: ConfidentialETH;
  let pool: SilentSwap;

  const initialEth = 1_000_000n; // 1 cETH (6 decimals)
  const initialUsdt = 3_000_000_000n; // 3000 cUSDT (6 decimals)

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn("SilentSwap tests are intended for the mock FHEVM environment");
      this.skip();
    }

    const usdtFactory = await ethers.getContractFactory("ConfidentialUSDT");
    const ethFactory = await ethers.getContractFactory("ConfidentialETH");
    const poolFactory = await ethers.getContractFactory("SilentSwap");

    cUsdt = (await usdtFactory.deploy()) as ConfidentialUSDT;
    cEth = (await ethFactory.deploy()) as ConfidentialETH;
    pool = (await poolFactory.deploy(await cUsdt.getAddress(), await cEth.getAddress())) as SilentSwap;

    await cUsdt.mint(signers.deployer.address, 10_000_000_000n);
    await cEth.mint(signers.deployer.address, 5_000_000n);
    await cUsdt.mint(signers.alice.address, 5_000_000_000n);
    await cEth.mint(signers.alice.address, 2_000_000n);

    await cUsdt.connect(signers.deployer).setOperator(await pool.getAddress(), OPERATOR_EXPIRY);
    await cEth.connect(signers.deployer).setOperator(await pool.getAddress(), OPERATOR_EXPIRY);
    await cUsdt.connect(signers.alice).setOperator(await pool.getAddress(), OPERATOR_EXPIRY);
    await cEth.connect(signers.alice).setOperator(await pool.getAddress(), OPERATOR_EXPIRY);
  });

  it("adds initial liquidity at the 3000:1 price", async function () {
    const tx = await pool.connect(signers.deployer).addLiquidity(initialUsdt, initialEth);
    await tx.wait();

    const reserves = await pool.getReserves();
    expect(reserves[0]).to.equal(initialUsdt);
    expect(reserves[1]).to.equal(initialEth);

    const lpBalance = await pool.getLiquidity(signers.deployer.address);
    const expectedLp = sqrtBigInt(initialUsdt * initialEth);
    expect(lpBalance).to.equal(expectedLp);
  });

  it("swaps cUSDT for cETH and updates encrypted balances", async function () {
    await pool.connect(signers.deployer).addLiquidity(initialUsdt, initialEth);

    const usdtIn = 600_000_000n; // 600 cUSDT
    const aliceEthBefore = await decryptBalance(cEth, signers.alice);
    const aliceUsdtBefore = await decryptBalance(cUsdt, signers.alice);

    const swapTx = await pool.connect(signers.alice).swapUsdtForEth(usdtIn, 0);
    const receipt = await swapTx.wait();
    const swapEvent = receipt?.logs?.find((log) => log.fragment?.name === "Swap");

    const reserves = await pool.getReserves();
    expect(reserves[0]).to.equal(initialUsdt + usdtIn);

    const aliceEthAfter = await decryptBalance(cEth, signers.alice);
    const aliceUsdtAfter = await decryptBalance(cUsdt, signers.alice);

    expect(aliceEthAfter).to.be.greaterThan(aliceEthBefore);
    expect(aliceUsdtAfter).to.equal(aliceUsdtBefore - usdtIn);

    const emittedAmountOut = swapEvent?.args?.amountOut as bigint | undefined;
    if (emittedAmountOut) {
      expect(reserves[1]).to.equal(initialEth - emittedAmountOut);
    }
  });

  it("removes liquidity proportionally", async function () {
    await pool.connect(signers.deployer).addLiquidity(initialUsdt, initialEth);

    const lpBalance = await pool.getLiquidity(signers.deployer.address);
    const removePortion = lpBalance / 2n;

    const reservesBefore = await pool.getReserves();
    const tx = await pool.connect(signers.deployer).removeLiquidity(removePortion);
    await tx.wait();

    const reservesAfter = await pool.getReserves();
    expect(reservesAfter[0]).to.equal(reservesBefore[0] - (reservesBefore[0] * removePortion) / lpBalance);
    expect(reservesAfter[1]).to.equal(reservesBefore[1] - (reservesBefore[1] * removePortion) / lpBalance);
  });
});
