import '../styles/BalancePanel.css';

type Props = {
  encryptedUsdt?: string;
  encryptedEth?: string;
  decrypted?: { usdt?: string; eth?: string };
  onDecrypt: () => void;
  decrypting: boolean;
  address?: string;
};

function shortenHandle(value?: string) {
  if (!value) return '—';
  if (value.length <= 12) return value;
  return `${value.slice(0, 10)}...${value.slice(-6)}`;
}

export function BalancePanel({ encryptedUsdt, encryptedEth, decrypted, onDecrypt, decrypting, address }: Props) {
  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Your balances</p>
          <h2>Encrypted holdings</h2>
        </div>
        <button className="ghost-button" onClick={onDecrypt} disabled={!address || decrypting}>
          {decrypting ? 'Decrypting...' : 'Decrypt balances'}
        </button>
      </div>

      {!address ? (
        <p className="muted">Connect your wallet to load cUSDT and cETH balances.</p>
      ) : (
        <div className="balance-grid">
          <div className="balance-card">
            <div className="balance-label">
              <span className="token-dot usdt" />
              <span>cUSDT</span>
            </div>
            <p className="balance-value">{decrypted?.usdt ?? '***'}</p>
            <p className="balance-encrypted">
              handle: <code>{shortenHandle(encryptedUsdt)}</code>
            </p>
          </div>

          <div className="balance-card">
            <div className="balance-label">
              <span className="token-dot eth" />
              <span>cETH</span>
            </div>
            <p className="balance-value">{decrypted?.eth ?? '***'}</p>
            <p className="balance-encrypted">
              handle: <code>{shortenHandle(encryptedEth)}</code>
            </p>
          </div>
        </div>
      )}

      <p className="helper-text">
        Balances stay encrypted on-chain. Use the decrypt action to re-encrypt them locally for your session only.
      </p>
    </section>
  );
}
