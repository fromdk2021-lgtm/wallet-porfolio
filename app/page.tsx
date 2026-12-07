import { ConnectButton } from "@rainbow-me/rainbowkit";
import { TokenPortfolio } from "./TokenPortfolio";

export default function Home() {
  return (
    <main className="min-h-screen bg-gray-50 dark:bg-zinc-950 text-gray-900 dark:text-zinc-100 transition-colors p-4 sm:p-8">
      <div className="max-w-xl mx-auto flex justify-between items-center mb-4">
        <span className="font-bold text-lg">Wallet Portfolio</span>
        <ConnectButton />
      </div>
      <TokenPortfolio />
    </main>
  );
}