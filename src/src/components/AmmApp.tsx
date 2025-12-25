import { useMemo, useState } from 'react';
import { Contract } from 'ethers';
import { useAccount, useReadContract } from 'wagmi';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { BalancePanel } from './BalancePanel';
import { LiquidityPanel } from './LiquidityPanel';
import { Header } from './Header';
import { OperatorPanel } from './OperatorPanel';
import { SwapPanel } from './SwapPanel';
import {
  CETH_ABI,
  CETH_ADDRESS,
  CUSDT_ABI,
  CUSDT_ADDRESS,
  POOL_ABI,
  POOL_ADDRESS
} from '../config/contracts';
import { formatToken } from '../utils/format';
import '../styles/AppLayout.css';

export function AmmApp() {
  const { address } = useAccount();
  const signer = useEthersSigner();
  const { instance, isLoading: zamaLoading } = useZamaInstance();

  const [isDecrypting, setIsDecrypting] = useState(false);
  const [decryptedBalances, setDecryptedBalances] = useState<{ usdt?: string; eth?: string }>({});
  const [isApproving, setIsApproving] = useState(false);

  const poolReady = true;
  const tokenReady = true
  const {
    data: reserves,
    refetch: refetchReserves,
  } = useReadContract({
    address: POOL_ADDRESS,
    abi: POOL_ABI,
    functionName: 'getReserves',
    query: { enabled: poolReady },
  });

  const {
    data: totalLiquidity,
    refetch: refetchTotalLiquidity,
  } = useReadContract({
    address: POOL_ADDRESS,
    abi: POOL_ABI,
    functionName: 'totalLiquidity',
    query: { enabled: poolReady },
  });

  const {
    data: userLiquidity,
    refetch: refetchUserLiquidity,
  } = useReadContract({
    address: POOL_ADDRESS,
    abi: POOL_ABI,
    functionName: 'getLiquidity',
    args: address && poolReady ? [address] : undefined,
    query: { enabled: !!address && poolReady },
  });

  const {
    data: encryptedUsdt,
    refetch: refetchUsdtBalance,
  } = useReadContract({
    address: CUSDT_ADDRESS,
    abi: CUSDT_ABI,
    functionName: 'confidentialBalanceOf',
    args: address && tokenReady ? [address] : undefined,
    query: { enabled: !!address && tokenReady },
  });

  const {
    data: encryptedEth,
    refetch: refetchEthBalance,
  } = useReadContract({
    address: CETH_ADDRESS,
    abi: CETH_ABI,
    functionName: 'confidentialBalanceOf',
    args: address && tokenReady ? [address] : undefined,
    query: { enabled: !!address && tokenReady },
  });

  const {
    data: usdtOperator,
    refetch: refetchUsdtOperator,
  } = useReadContract({
    address: CUSDT_ADDRESS,
    abi: CUSDT_ABI,
    functionName: 'isOperator',
    args: address && poolReady ? [address, POOL_ADDRESS] : undefined,
    query: { enabled: !!address && tokenReady && poolReady },
  });

  const {
    data: ethOperator,
    refetch: refetchEthOperator,
  } = useReadContract({
    address: CETH_ADDRESS,
    abi: CETH_ABI,
    functionName: 'isOperator',
    args: address && poolReady ? [address, POOL_ADDRESS] : undefined,
    query: { enabled: !!address && tokenReady && poolReady },
  });

  const operatorReady = Boolean(usdtOperator && ethOperator);

  const normalizedReserves = useMemo(() => {
    const tuple =
      Array.isArray(reserves) && reserves.length >= 2
        ? ([reserves[0] as bigint, reserves[1] as bigint] as const)
        : undefined;
    return {
      usdt: tuple?.[0] ?? 0n,
      eth: tuple?.[1] ?? 0n,
    };
  }, [reserves]);

  const liquidityTotals = {
    total: (totalLiquidity as bigint | undefined) ?? 0n,
    user: (userLiquidity as bigint | undefined) ?? 0n,
  };

  const refreshAll = async () => {
    await Promise.all([
      refetchReserves?.(),
      refetchTotalLiquidity?.(),
      refetchUserLiquidity?.(),
      refetchUsdtBalance?.(),
      refetchEthBalance?.(),
      refetchUsdtOperator?.(),
      refetchEthOperator?.(),
    ]);
  };

  const decryptBalances = async () => {
    if (!instance || !address) {
      alert('Wallet and relayer must be ready.');
      return;
    }
    if (!encryptedUsdt || !encryptedEth) {
      alert('No encrypted balances to decrypt yet.');
      return;
    }
    try {
      setIsDecrypting(true);
      const keypair = instance.generateKeypair();
      const contractAddresses = [CUSDT_ADDRESS, CETH_ADDRESS];
      const startTimeStamp = Math.floor(Date.now() / 1000).toString();
      const durationDays = '10';

      const eip712 = instance.createEIP712(keypair.publicKey, contractAddresses, startTimeStamp, durationDays);
      const resolvedSigner = await signer;
      if (!resolvedSigner) {
        throw new Error('No signer available');
      }

      const signature = await resolvedSigner.signTypedData(
        eip712.domain,
        { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
        eip712.message
      );

      const result = await instance.userDecrypt(
        [
          { handle: encryptedUsdt, contractAddress: CUSDT_ADDRESS },
          { handle: encryptedEth, contractAddress: CETH_ADDRESS },
        ],
        keypair.privateKey,
        keypair.publicKey,
        signature.replace('0x', ''),
        contractAddresses,
        address,
        startTimeStamp,
        durationDays
      );

      setDecryptedBalances({
        usdt: formatToken(BigInt(result[encryptedUsdt as string] || 0)),
        eth: formatToken(BigInt(result[encryptedEth as string] || 0)),
      });
    } catch (err) {
      console.error(err);
      alert('Failed to decrypt balances.');
    } finally {
      setIsDecrypting(false);
    }
  };

  const setOperator = async () => {
    if (!address) {
      alert('Connect your wallet first.');
      return;
    }
    if (!poolReady) {
      alert('Set pool address before approving.');
      return;
    }
    try {
      setIsApproving(true);
      const resolvedSigner = await signer;
      if (!resolvedSigner) {
        throw new Error('No signer available');
      }
      const expiry = BigInt(Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365);
      const usdtContract = new Contract(CUSDT_ADDRESS, CUSDT_ABI, resolvedSigner);
      const ethContract = new Contract(CETH_ADDRESS, CETH_ABI, resolvedSigner);

      const tx1 = await usdtContract.setOperator(POOL_ADDRESS, expiry);
      const tx2 = await ethContract.setOperator(POOL_ADDRESS, expiry);
      await Promise.all([tx1.wait(), tx2.wait()]);
      await refreshAll();
    } catch (err) {
      console.error(err);
      alert('Approval transaction failed.');
    } finally {
      setIsApproving(false);
    }
  };

  return (
    <div className="app-shell">
      <Header />
      <div className="page-grid">
        <div className="stack">
          <SwapPanel reserves={normalizedReserves} onActionComplete={refreshAll} operatorReady={operatorReady} />
          <LiquidityPanel
            reserves={normalizedReserves}
            totalLiquidity={liquidityTotals.total}
            userLiquidity={liquidityTotals.user}
            onActionComplete={refreshAll}
            operatorReady={operatorReady}
          />
        </div>
        <div className="stack">
          <OperatorPanel
            usdtReady={Boolean(usdtOperator)}
            ethReady={Boolean(ethOperator)}
            onSetOperator={setOperator}
            loading={isApproving}
          />
          <BalancePanel
            address={address}
            encryptedUsdt={encryptedUsdt as string | undefined}
            encryptedEth={encryptedEth as string | undefined}
            decrypted={decryptedBalances}
            decrypting={isDecrypting || zamaLoading}
            onDecrypt={decryptBalances}
          />
          <section className="panel">
            <div className="panel-header">
              <p className="eyebrow">Pool pulse</p>
              <h2>Latest numbers</h2>
            </div>
            <div className="stat-row">
              <span className="pill">cUSDT reserve: {formatToken(normalizedReserves.usdt)}</span>
              <span className="pill">cETH reserve: {formatToken(normalizedReserves.eth)}</span>
              <span className="pill">Total LP: {formatToken(liquidityTotals.total)}</span>
            </div>
            <p className="helper-text">
              All reads use viem and stay on-chain; swaps and liquidity actions rely on ethers writes with RainbowKit
              signer.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
