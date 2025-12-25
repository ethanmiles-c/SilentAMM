import { useState } from 'react';
import { Contract } from 'ethers';
import { useAccount } from 'wagmi';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { formatPercent, formatToken, toTokenUnits } from '../utils/format';
import { POOL_ABI, POOL_ADDRESS } from '../config/contracts';
import '../styles/LiquidityPanel.css';

type Props = {
  reserves: { usdt: bigint; eth: bigint };
  totalLiquidity: bigint;
  userLiquidity: bigint;
  onActionComplete: () => void;
  operatorReady: boolean;
};

export function LiquidityPanel({ reserves, totalLiquidity, userLiquidity, onActionComplete, operatorReady }: Props) {
  const { address } = useAccount();
  const signer = useEthersSigner();

  const [addUsdt, setAddUsdt] = useState('');
  const [addEth, setAddEth] = useState('');
  const [removePercent, setRemovePercent] = useState(25);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleAddLiquidity = async () => {
    if (!address) {
      alert('Connect your wallet to add liquidity.');
      return;
    }
    if (!POOL_ADDRESS) {
      alert('Pool address missing. Deploy contracts on Sepolia and set addresses.');
      return;
    }
    if (!operatorReady) {
      alert('Set the AMM as operator for both tokens first.');
      return;
    }

    const usdtAmount = toTokenUnits(addUsdt);
    const ethAmount = toTokenUnits(addEth);
    if (usdtAmount === 0n || ethAmount === 0n) {
      alert('Enter both token amounts.');
      return;
    }

    const hasLiquidity = reserves.usdt > 0n && reserves.eth > 0n;
    if (!hasLiquidity && usdtAmount !== ethAmount * 3000n) {
      alert('Initial deposit must follow the 3000 cUSDT : 1 cETH price.');
      return;
    }
    if (
      hasLiquidity &&
      reserves.eth > 0n &&
      reserves.usdt > 0n &&
      usdtAmount * reserves.eth !== ethAmount * reserves.usdt
    ) {
      alert('Add liquidity using the current pool ratio.');
      return;
    }

    try {
      setIsSubmitting(true);
      const resolvedSigner = await signer;
      if (!resolvedSigner) {
        throw new Error('No signer available');
      }
      const contract = new Contract(POOL_ADDRESS, POOL_ABI, resolvedSigner);
      const tx = await contract.addLiquidity(usdtAmount, ethAmount);
      await tx.wait();
      setAddUsdt('');
      setAddEth('');
      onActionComplete();
    } catch (err) {
      console.error(err);
      alert('Add liquidity failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveLiquidity = async () => {
    if (userLiquidity === 0n || totalLiquidity === 0n) {
      alert('No liquidity to remove.');
      return;
    }
    if (!POOL_ADDRESS) {
      alert('Pool address missing. Deploy contracts on Sepolia and set addresses.');
      return;
    }

    const amountToRemove = (userLiquidity * BigInt(removePercent)) / 100n;
    if (amountToRemove === 0n) {
      alert('Select a removal percentage above 0%.');
      return;
    }

    try {
      setIsSubmitting(true);
      const resolvedSigner = await signer;
      if (!resolvedSigner) {
        throw new Error('No signer available');
      }
      const contract = new Contract(POOL_ADDRESS, POOL_ABI, resolvedSigner);
      const tx = await contract.removeLiquidity(amountToRemove);
      await tx.wait();
      onActionComplete();
    } catch (err) {
      console.error(err);
      alert('Remove liquidity failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const reservesText =
    reserves.usdt === 0n && reserves.eth === 0n
      ? 'Pool empty'
      : `${formatToken(reserves.usdt)} cUSDT / ${formatToken(reserves.eth)} cETH`;

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Liquidity</p>
          <h2>Provide or remove liquidity</h2>
        </div>
        <div className="pill">Your LP: {formatToken(userLiquidity)} units</div>
      </div>

      <div className="stat-row">
        <span className="pill">Reserves: {reservesText}</span>
        <span className="pill">Total LP: {formatToken(totalLiquidity)} </span>
        <span className="pill">Pool share: {formatPercent(userLiquidity, totalLiquidity)}</span>
      </div>

      <div className="liquidity-grid">
        <div className="stacked-card">
          <div className="card-header">Add liquidity</div>
          <label>cUSDT amount</label>
          <input
            value={addUsdt}
            onChange={(e) => setAddUsdt(e.target.value)}
            placeholder="0.0"
            className="text-input"
          />
          <label>cETH amount</label>
          <input
            value={addEth}
            onChange={(e) => setAddEth(e.target.value)}
            placeholder="0.0"
            className="text-input"
          />
          <button className="primary-button full-width" onClick={handleAddLiquidity} disabled={isSubmitting || !address}>
            {isSubmitting ? 'Processing...' : 'Add liquidity'}
          </button>
        </div>

        <div className="stacked-card">
          <div className="card-header">Remove liquidity</div>
          <div className="remove-row">
            {[25, 50, 75, 100].map((pct) => (
              <button
                key={pct}
                className={`remove-chip ${removePercent === pct ? 'active' : ''}`}
                onClick={() => setRemovePercent(pct)}
              >
                {pct}%
              </button>
            ))}
          </div>
          <button className="secondary-button full-width" onClick={handleRemoveLiquidity} disabled={isSubmitting}>
            {isSubmitting ? 'Processing...' : 'Remove selected share'}
          </button>
          <p className="helper-text">
            Estimated withdrawal follows pool ratio and includes both tokens. Adjust percentage to choose how much to
            exit.
          </p>
        </div>
      </div>
    </section>
  );
}
