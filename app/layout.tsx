import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Providers } from "./providers";

import { erc20Abi, parseUnits, formatUnits } from 'viem';
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt } from 'wagmi';


export const metadata: Metadata = {
  title: "Wallet Portfolio",
  description: "Мультисетевой трекер портфеля",
};

export default function RootLayout({ children }: { children: ReactNode }) {

  return (
    <html lang="ru">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}