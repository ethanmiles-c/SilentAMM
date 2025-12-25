// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ConfidentialUSDT} from "./ConfidentialUSDT.sol";
import {ConfidentialETH} from "./ConfidentialETH.sol";

contract SilentSwap is ZamaEthereumConfig {
    ConfidentialUSDT public immutable cUsdt;
    ConfidentialETH public immutable cEth;

    uint256 public reserveUsdt;
    uint256 public reserveEth;

    uint256 public totalLiquidity;
    mapping(address => uint256) public liquidityBalances;

    uint256 private constant FEE_NUMERATOR = 997;
    uint256 private constant FEE_DENOMINATOR = 1000;
    uint256 private constant INITIAL_PRICE = 3000;

    event LiquidityAdded(address indexed provider, uint256 usdtAmount, uint256 ethAmount, uint256 liquidityMinted);
    event LiquidityRemoved(address indexed provider, uint256 usdtAmount, uint256 ethAmount, uint256 liquidityBurned);
    event Swap(
        address indexed trader,
        address indexed tokenIn,
        uint256 amountIn,
        address indexed tokenOut,
        uint256 amountOut
    );

    constructor(address usdtAddress, address ethAddress) {
        cUsdt = ConfidentialUSDT(usdtAddress);
        cEth = ConfidentialETH(ethAddress);
    }

    function getReserves() external view returns (uint256 usdtReserve, uint256 ethReserve) {
        usdtReserve = reserveUsdt;
        ethReserve = reserveEth;
    }

    function getLiquidity(address user) external view returns (uint256) {
        return liquidityBalances[user];
    }

    function getQuote(uint64 amountIn, bool usdtForEth) external view returns (uint256) {
        (uint256 reserveIn, uint256 reserveOut) = usdtForEth
            ? (reserveUsdt, reserveEth)
            : (reserveEth, reserveUsdt);

        require(reserveIn > 0 && reserveOut > 0, "Pool has no liquidity");
        require(amountIn > 0, "Amount must be greater than zero");

        return _getAmountOut(amountIn, reserveIn, reserveOut);
    }

    function getUserBalances(address user) external view returns (euint64 usdtBalance, euint64 ethBalance) {
        usdtBalance = cUsdt.confidentialBalanceOf(user);
        ethBalance = cEth.confidentialBalanceOf(user);
    }

    function addLiquidity(uint64 usdtAmount, uint64 ethAmount) external returns (uint256 liquidityMinted) {
        require(usdtAmount > 0 && ethAmount > 0, "Amounts must be greater than zero");

        uint256 currentUsdt = reserveUsdt;
        uint256 currentEth = reserveEth;

        if (currentUsdt == 0 || currentEth == 0) {
            require(uint256(ethAmount) * INITIAL_PRICE == uint256(usdtAmount), "Initial price must be 3000:1");
            liquidityMinted = _sqrt(uint256(usdtAmount) * uint256(ethAmount));
        } else {
            require(
                uint256(usdtAmount) * currentEth == uint256(ethAmount) * currentUsdt,
                "Deposit amounts must match pool ratio"
            );
            liquidityMinted = _min(
                (uint256(usdtAmount) * totalLiquidity) / currentUsdt,
                (uint256(ethAmount) * totalLiquidity) / currentEth
            );
        }

        require(liquidityMinted > 0, "Liquidity too small");

        _pullTokens(msg.sender, usdtAmount, ethAmount);

        reserveUsdt = currentUsdt + usdtAmount;
        reserveEth = currentEth + ethAmount;
        totalLiquidity += liquidityMinted;
        liquidityBalances[msg.sender] += liquidityMinted;

        emit LiquidityAdded(msg.sender, usdtAmount, ethAmount, liquidityMinted);
    }

    function removeLiquidity(uint256 liquidity) external returns (uint64 usdtAmount, uint64 ethAmount) {
        require(liquidity > 0, "Liquidity must be greater than zero");
        require(liquidityBalances[msg.sender] >= liquidity, "Not enough liquidity");
        require(totalLiquidity > 0, "Pool is empty");

        uint256 usdtOut = (liquidity * reserveUsdt) / totalLiquidity;
        uint256 ethOut = (liquidity * reserveEth) / totalLiquidity;

        require(usdtOut > 0 && ethOut > 0, "Withdrawal too small");
        require(usdtOut <= type(uint64).max && ethOut <= type(uint64).max, "Output too large");

        usdtAmount = uint64(usdtOut);
        ethAmount = uint64(ethOut);

        liquidityBalances[msg.sender] -= liquidity;
        totalLiquidity -= liquidity;
        reserveUsdt -= usdtAmount;
        reserveEth -= ethAmount;

        euint64 usdtPayout = FHE.asEuint64(usdtAmount);
        euint64 ethPayout = FHE.asEuint64(ethAmount);
        FHE.allow(usdtPayout, address(cUsdt));
        FHE.allow(ethPayout, address(cEth));

        cUsdt.confidentialTransfer(msg.sender, usdtPayout);
        cEth.confidentialTransfer(msg.sender, ethPayout);

        emit LiquidityRemoved(msg.sender, usdtAmount, ethAmount, liquidity);
    }

    function swapUsdtForEth(uint64 amountIn, uint64 minAmountOut) external returns (uint256 amountOut) {
        require(amountIn > 0, "Amount must be greater than zero");
        require(reserveUsdt > 0 && reserveEth > 0, "Pool has no liquidity");

        amountOut = _getAmountOut(amountIn, reserveUsdt, reserveEth);
        require(amountOut >= minAmountOut, "Slippage check failed");
        require(amountOut <= reserveEth, "Not enough ETH liquidity");
        require(amountOut <= type(uint64).max, "Output too large");

        _pullTokens(msg.sender, amountIn, 0);

        reserveUsdt += amountIn;
        reserveEth -= amountOut;

        euint64 payout = FHE.asEuint64(uint64(amountOut));
        FHE.allow(payout, address(cEth));
        cEth.confidentialTransfer(msg.sender, payout);

        emit Swap(msg.sender, address(cUsdt), amountIn, address(cEth), amountOut);
    }

    function swapEthForUsdt(uint64 amountIn, uint64 minAmountOut) external returns (uint256 amountOut) {
        require(amountIn > 0, "Amount must be greater than zero");
        require(reserveUsdt > 0 && reserveEth > 0, "Pool has no liquidity");

        amountOut = _getAmountOut(amountIn, reserveEth, reserveUsdt);
        require(amountOut >= minAmountOut, "Slippage check failed");
        require(amountOut <= reserveUsdt, "Not enough USDT liquidity");
        require(amountOut <= type(uint64).max, "Output too large");

        _pullTokens(msg.sender, 0, amountIn);

        reserveEth += amountIn;
        reserveUsdt -= amountOut;

        euint64 payout = FHE.asEuint64(uint64(amountOut));
        FHE.allow(payout, address(cUsdt));
        cUsdt.confidentialTransfer(msg.sender, payout);

        emit Swap(msg.sender, address(cEth), amountIn, address(cUsdt), amountOut);
    }

    function _pullTokens(address from, uint64 usdtAmount, uint64 ethAmount) private {
        if (usdtAmount > 0) {
            euint64 encryptedUsdt = FHE.asEuint64(usdtAmount);
            FHE.allow(encryptedUsdt, address(cUsdt));
            cUsdt.confidentialTransferFrom(from, address(this), encryptedUsdt);
        }

        if (ethAmount > 0) {
            euint64 encryptedEth = FHE.asEuint64(ethAmount);
            FHE.allow(encryptedEth, address(cEth));
            cEth.confidentialTransferFrom(from, address(this), encryptedEth);
        }
    }

    function _getAmountOut(uint64 amountIn, uint256 reserveIn, uint256 reserveOut) private pure returns (uint256) {
        uint256 amountInWithFee = uint256(amountIn) * FEE_NUMERATOR;
        uint256 numerator = amountInWithFee * reserveOut;
        uint256 denominator = reserveIn * FEE_DENOMINATOR + amountInWithFee;
        return numerator / denominator;
    }

    function _sqrt(uint256 y) private pure returns (uint256 z) {
        if (y > 3) {
            z = y;
            uint256 x = y / 2 + 1;
            while (x < z) {
                z = x;
                x = (y / x + x) / 2;
            }
        } else if (y != 0) {
            z = 1;
        }
    }

    function _min(uint256 a, uint256 b) private pure returns (uint256) {
        return a < b ? a : b;
    }
}
