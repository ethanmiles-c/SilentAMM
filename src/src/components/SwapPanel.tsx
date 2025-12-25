import { useMemo, useState } from 'react';
import { Contract } from 'ethers';
import { useAccount } from 'wagmi';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { formatToken, toTokenUnits } from '../utils/format';
import { POOL_ABI, POOL_ADDRESS } from '../config/contracts';
import '../styles/SwapPanel.css';

type Props = {
  reserves: { usdt: bigint; eth: bigint };
  onActionComplete: () => void;
  operatorReady: boolean;
};

const FEE_NUMERATOR = 997n;
const FEE_DENOMINATOR = 1000n;

function computeQuote(amountIn: bigint, reserveIn: bigint, reserveOut: bigint) {
  if (amountIn === 0n || reserveIn === 0n || reserveOut === 0n) return 0n;
  const amountInWithFee = amountIn * FEE_NUMERATOR;
  const numerator = amountInWithFee * reserveOut;
  const denominator = reserveIn * FEE_DENOMINATOR + amountInWithFee;
  return denominator === 0n ? 0n : numerator / denominator;
}

export function SwapPanel({ reserves, onActionComplete, operatorReady }: Props) {
  const { address } = useAccount();
  const signer = useEthersSigner();
  const [mode, setMode] = useState<'usdtToEth' | 'ethToUsdt'>('usdtToEth');
  const [amount, setAmount] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const amountUnits = useMemo(() => toTokenUnits(amount), [amount]);

  const quote = useMemo(() => {
    return mode === 'usdtToEth'
      ? computeQuote(amountUnits, reserves.usdt, reserves.eth)
      : computeQuote(amountUnits, reserves.eth, reserves.usdt);
  }, [amountUnits, mode, reserves.eth, reserves.usdt]);

  const price = useMemo(() => {
    if (reserves.usdt === 0n || reserves.eth === 0n) return '—';
    const implied = (reserves.usdt * 1_000_000n) / reserves.eth;
    return `${Number(implied) / 1_000_000} cUSDT / cETH`;
  }, [reserves]);

  const handleSwap = async () => {
    if (!address) {
      alert('Connect your wallet to swap.');
      return;
    }
    if (!POOL_ADDRESS) {
      alert('Pool address missing. Deploy contracts on Sepolia and set addresses.');
      return;
    }
    if (amountUnits === 0n) {
      alert('Enter an amount to swap.');
      return;
    }
    if (!operatorReady) {
      alert('Set the AMM as operator for both tokens before swapping.');
      return;
    }

    try {
      setIsSubmitting(true);
      const resolvedSigner = await signer;
      if (!resolvedSigner) {
        throw new Error('No signer available');
      }
      const contract = new Contract(POOL_ADDRESS, POOL_ABI, resolvedSigner);
      const minOut = quote > 0n ? (quote * 995n) / 1000n : 0n;
      const tx =
        mode === 'usdtToEth'
          ? await contract.swapUsdtForEth(amountUnits, minOut)
          : await contract.swapEthForUsdt(amountUnits, minOut);
      await tx.wait();
      setAmount('');
      onActionComplete();
    } catch (err) {
      console.error(err);
      alert('Swap failed. Check approvals, balances, and network.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Swap</p>
          <h2>Encrypted token swap</h2>
        </div>
        <div className="pill">Pool price: {price}</div>
      </div>

      <div className="swap-toggle">
        <button
          className={`swap-tab ${mode === 'usdtToEth' ? 'active' : ''}`}
          onClick={() => setMode('usdtToEth')}
        >
          cUSDT → cETH
        </button>
        <button
          className={`swap-tab ${mode === 'ethToUsdt' ? 'active' : ''}`}
          onClick={() => setMode('ethToUsdt')}
        >
          cETH → cUSDT
        </button>
      </div>

      <div className="input-stack">
        <label>Amount in</label>
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0.0"
          className="text-input"
        />
      </div>

      <div className="quote-box">
        <div>
          <p className="muted">Expected out</p>
          <p className="quote-value">
            {quote > 0n ? `${formatToken(quote)} ${mode === 'usdtToEth' ? 'cETH' : 'cUSDT'}` : '—'}
          </p>
        </div>
        <div className="helper-row">
          <span className="pill">Fee: 0.3%</span>
          <span className="pill">
            Reserves: {formatToken(reserves.usdt)} cUSDT / {formatToken(reserves.eth)} cETH
          </span>
        </div>
      </div>

      <button className="primary-button full-width" onClick={handleSwap} disabled={isSubmitting || !address}>
        {isSubmitting ? 'Processing...' : 'Execute swap'}
      </button>

      {!operatorReady && (
        <p className="helper-text">
          The AMM is not set as operator for your tokens. Approve both tokens before swapping.
        </p>
      )}
    </section>
  );
}
