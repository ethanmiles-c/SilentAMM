import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { sepolia } from 'wagmi/chains';

export const config = getDefaultConfig({
  appName: 'Silent AMM',
  projectId: '8f8bdeb6f5ea4b1984e9f6e4d2a8f3b9',
  chains: [sepolia],
  ssr: false,
});
