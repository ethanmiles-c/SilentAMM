import '../styles/OperatorPanel.css';

type Props = {
  usdtReady: boolean;
  ethReady: boolean;
  onSetOperator: () => void;
  loading: boolean;
};

export function OperatorPanel({ usdtReady, ethReady, onSetOperator, loading }: Props) {
  const allReady = usdtReady && ethReady;

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Access</p>
          <h2>Allow the pool to move your tokens</h2>
        </div>
        <span className={`status-pill ${allReady ? 'ok' : 'warn'}`}>
          {allReady ? 'Ready' : 'Needs approval'}
        </span>
      </div>

      <div className="operator-row">
        <div className="status-block">
          <div className="dot ok" aria-hidden />
          <div>
            <p className="status-title">cUSDT operator</p>
            <p className="muted">{usdtReady ? 'Pool can move your cUSDT' : 'Approval required'}</p>
          </div>
        </div>
        <div className="status-block">
          <div className="dot eth" aria-hidden />
          <div>
            <p className="status-title">cETH operator</p>
            <p className="muted">{ethReady ? 'Pool can move your cETH' : 'Approval required'}</p>
          </div>
        </div>
      </div>

      <button className="primary-button full-width" onClick={onSetOperator} disabled={loading}>
        {loading ? 'Setting operator...' : 'Approve pool for both tokens'}
      </button>
      <p className="helper-text">
        We set the pool contract as an operator for your cUSDT and cETH using a long-lived allowance. You can revoke it
        anytime from your wallet.
      </p>
    </section>
  );
}
