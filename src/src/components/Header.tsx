import { ConnectButton } from '@rainbow-me/rainbowkit';
import '../styles/Header.css';

export function Header() {
  return (
    <header className="header">
      <div className="header-container">
        <div className="header-content">
          <div className="header-left">
            <div>
              <h1 className="header-title">Silent AMM</h1>
              <p className="header-subtitle">Encrypted swaps for cUSDT and cETH</p>
            </div>
            <span className="header-badge">Uniswap v2 flow</span>
          </div>
          <ConnectButton />
        </div>
      </div>
    </header>
  );
}
