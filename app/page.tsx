import { ConnectButton } from "@rainbow-me/rainbowkit";
import { TokenPortfolio } from "./TokenPortfolio";

export default function Home() {
  return (
    <main className="p-8">
      <ConnectButton />
      <TokenPortfolio />
    </main>
  );
}