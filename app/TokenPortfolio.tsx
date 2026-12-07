'use client';

import { erc20Abi, formatUnits, type Address } from 'viem';
import { useAccount, useReadContracts } from 'wagmi';
import { ConnectButton } from '@rainbow-me/rainbowkit';

// 1. Массив адресов контрактов (пример для сети Ethereum Mainnet)
const TOKENS: Address[] = [
    '0xdAC17F958D2ee523a2206206994597C13D831ec7'
];

export function TokenPortfolio() {
  const { address, isConnected } = useAccount();

  // 2. Формируем единый массив запросов для всех токенов сразу (по 3 запроса на токен)
  const contracts = TOKENS.flatMap((tokenAddress) => [
    {
      address: tokenAddress,
      abi: erc20Abi,
      functionName: 'decimals',
    } as const,
    {
      address: tokenAddress,
      abi: erc20Abi,
      functionName: 'symbol',
    } as const,
    {
      address: tokenAddress,
      abi: erc20Abi,
      functionName: 'balanceOf',
      args: address ? [address] : undefined,
    } as const,
  ]);

  // 3. Выполняем один пакетный запрос (Multicall)
  const { data, isLoading } = useReadContracts({
    contracts,
    query: {
      enabled: Boolean(address),
    },
  });

  // 4. Собираем удобный массив объектов для вывода в JSX
  const portfolio = TOKENS.map((tokenAddress, index) => {
    const baseIndex = index * 3; // Сдвиг на 3 элемента для каждого токена

    const decimals = data?.[baseIndex]?.result as number | undefined;
    const symbol = data?.[baseIndex + 1]?.result as string | undefined;
    const rawBalance = data?.[baseIndex + 2]?.result as bigint | undefined;

    const formattedBalance =
      rawBalance !== undefined && decimals !== undefined
        ? formatUnits(rawBalance, decimals)
        : '0';

    return {
      address: tokenAddress,
      symbol: symbol ?? '...',
      decimals: decimals ?? 18,
      balance: formattedBalance,
    };
  });

  return (
    <div className="p-6 max-w-xl">

      {isConnected && (
        <div className="mt-6">
          <h2 className="text-lg font-bold mb-3">Токены в кошельке</h2>

          {isLoading ? (
            <p>Загрузка портфеля...</p>
          ) : (
            <ul className="space-y-2">
              {portfolio.map((token) => (
                <li
                  key={token.address}
                  className="flex justify-between items-center p-3 border rounded-lg"
                >
                  <div>
                    <span className="font-semibold">{token.symbol}</span>
                    <span className="block text-xs text-gray-400">
                      {token.address.slice(0, 6)}...{token.address.slice(-4)}
                    </span>
                  </div>
                  <div className="font-mono font-medium">
                    {token.balance}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
