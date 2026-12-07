'use client';

import { useEffect, useState } from 'react';
import { erc20Abi, formatUnits, isAddress, type Address } from 'viem';
import { useAccount, useBalance, useReadContracts } from 'wagmi';

// 1. Словарь сопоставления тикера из блокчейна с ID в CoinGecko
const SYMBOL_TO_COINGECKO_ID: Record<string, string> = {
  ETH: 'ethereum',
  WETH: 'ethereum',
  USDC: 'usd-coin',
  USDT: 'tether',
  LINK: 'chainlink',
  DAI: 'dai',
  WBTC: 'wrapped-bitcoin',
};

// 2. Начальный список адресов контрактов
const INITIAL_TOKENS: Address[] = [
  '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238', // Тестовый USDC (Sepolia)
  '0x779877A7B0D9E8603169DdbD7836e478b4624789', // Тестовый LINK (Sepolia)
  '0xdAC17F958D2ee523a2206206994597C13D831ec7', // USDT (Mainnet)
  '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', // USDC (Mainnet)
  '0x6B175474E89094C44Da98b954EedeAC495271d0F', // DAI (Mainnet)
];

type PricesMap = Record<string, { usd: number }>;

// Хук для получения цен с вашего серверного маршрута /api/prices
function useTokenPrices(coinIds: string[]) {
  const [prices, setPrices] = useState<PricesMap>({});
  const [isLoading, setIsLoading] = useState(true);

  const uniqueIdsKey = Array.from(new Set(coinIds)).sort().join(',');

  useEffect(() => {
    if (!uniqueIdsKey) return;

    async function fetchPrices() {
      try {
        const res = await fetch(
          `/api/prices?ids=${encodeURIComponent(uniqueIdsKey)}&vs_currencies=usd`
        );
        if (!res.ok) throw new Error(`Ошибка ${res.status}`);

        const data: PricesMap = await res.json();
        setPrices(data);
      } catch (err) {
        console.error('Ошибка загрузки цен:', err);
      } finally {
        setIsLoading(false);
      }
    }

    fetchPrices();
  }, [uniqueIdsKey]);

  return { prices, isLoading };
}

export function TokenPortfolio() {
  const { address, isConnected } = useAccount();

  const [tokens, setTokens] = useState<Address[]>(INITIAL_TOKENS);
  const [inputAddress, setInputAddress] = useState('');
  const [error, setError] = useState('');

  // Получаем нативный баланс сети (ETH)
  const { data: ethBalance } = useBalance({ address });

  // Получаем курсы всех известных монет с нашего сервера
  const { prices, isLoading: isPricesLoading } = useTokenPrices(
    Object.values(SYMBOL_TO_COINGECKO_ID)
  );

  // Читаем метаданные и балансы ERC-20 токенов
  const contracts = tokens.flatMap((tokenAddress) => [
    { address: tokenAddress, abi: erc20Abi, functionName: 'decimals' } as const,
    { address: tokenAddress, abi: erc20Abi, functionName: 'symbol' } as const,
    {
      address: tokenAddress,
      abi: erc20Abi,
      functionName: 'balanceOf',
      args: address ? [address] : undefined,
    } as const,
  ]);

  const { data: tokensData, isLoading: isTokensLoading } = useReadContracts({
    contracts,
    query: { enabled: Boolean(address) },
  });

  // Обрабатываем массив токенов и считаем их стоимость в долларах
  const parsedTokens = tokens.map((tokenAddress, index) => {
    const base = index * 3;
    const decimals = tokensData?.[base]?.result as number | undefined;
    const symbol = tokensData?.[base + 1]?.result as string | undefined;
    const rawBalance = tokensData?.[base + 2]?.result as bigint | undefined;

    const numericBalance =
      rawBalance !== undefined && decimals !== undefined
        ? Number(formatUnits(rawBalance, decimals))
        : 0;

    const coingeckoId = symbol
      ? SYMBOL_TO_COINGECKO_ID[symbol.toUpperCase()]
      : undefined;
    const usdPrice = coingeckoId ? prices[coingeckoId]?.usd ?? 0 : 0;
    const usdValue = numericBalance * usdPrice;

    return {
      address: tokenAddress,
      symbol: symbol ?? 'Неизвестный контракт',
      balance: numericBalance,
      usdPrice,
      usdValue,
    };
  });

  // Считаем стоимость нативного ETH
  const ethNumericBalance = ethBalance
    ? Number(formatUnits(ethBalance.value, ethBalance.decimals))
    : 0;
  const ethUsdPrice = prices['ethereum']?.usd ?? 0;
  const ethUsdValue = ethNumericBalance * ethUsdPrice;

  // Считаем общую сумму всего портфеля в $
  const tokensTotalUsd = parsedTokens.reduce((sum, t) => sum + t.usdValue, 0);
  const totalPortfolioUsd = ethUsdValue + tokensTotalUsd;

  // Добавление нового токена вручную
  const handleAddToken = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmed = inputAddress.trim();

    if (!isAddress(trimmed)) {
      setError('Некорректный адрес контракта (должен начинаться с 0x)');
      return;
    }

    if (tokens.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      setError('Этот токен уже есть в списке');
      return;
    }

    setTokens((prev) => [...prev, trimmed]);
    setInputAddress('');
  };

  // Удаление токена
  const handleRemoveToken = (addressToRemove: Address) => {
    setTokens((prev) => prev.filter((t) => t !== addressToRemove));
  };

  if (!isConnected) {
    return (
      <div className="p-6 max-w-xl mx-auto text-center text-gray-500">
        Подключите кошелек, чтобы увидеть баланс и стоимость портфеля.
      </div>
    );
  }

  return (
    <div className="p-6 max-w-xl mx-auto space-y-6">
      {/* Итоговая карточка всего портфеля */}
      <div className="p-5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow">
        <p className="text-sm opacity-80">Общая стоимость портфеля</p>
        <p className="text-3xl font-bold mt-1">
          {isPricesLoading ? 'Расчет...' : `$${totalPortfolioUsd.toFixed(2)}`}
        </p>
      </div>

      {/* Нативный баланс сети (ETH) */}
      <div className="p-4 border rounded-lg flex justify-between items-center bg-gray-50">
        <div>
          <span className="font-bold text-lg">{ethBalance?.symbol ?? 'ETH'}</span>
          <span className="block text-xs text-gray-500">
            Курс: ${ethUsdPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </span>
        </div>
        <div className="text-right">
          <span className="block font-mono font-semibold">
            {ethNumericBalance.toFixed(4)}
          </span>
          <span className="block text-sm text-green-600 font-medium">
            ${ethUsdValue.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Форма добавления нового контракта */}
      <form onSubmit={handleAddToken} className="space-y-2">
        <label className="block text-sm font-medium">
          Добавить токен по адресу контракта
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={inputAddress}
            onChange={(e) => setInputAddress(e.target.value)}
            placeholder="0x..."
            className="flex-1 p-2 border rounded-lg text-sm font-mono"
          />
          <button
            type="submit"
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
          >
            Добавить
          </button>
        </div>
        {error && <p className="text-red-500 text-xs">{error}</p>}
      </form>

      {/* Список ERC-20 токенов с ценами */}
      <div>
        <h2 className="text-lg font-bold mb-3">Токены в кошельке</h2>

        {isTokensLoading ? (
          <p className="text-sm text-gray-500">Загрузка балансов из сети...</p>
        ) : (
          <ul className="space-y-2">
            {parsedTokens.map((token) => (
              <li
                key={token.address}
                className="flex justify-between items-center p-3 border rounded-lg hover:bg-gray-50 transition"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{token.symbol}</span>
                    {token.usdPrice > 0 && (
                      <span className="text-xs px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded">
                        ${token.usdPrice}
                      </span>
                    )}
                  </div>
                  <span className="block text-xs text-gray-400 font-mono mt-0.5">
                    {token.address.slice(0, 6)}...{token.address.slice(-4)}
                  </span>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <span className="block font-mono font-medium">
                      {token.balance.toLocaleString('en-US', {
                        maximumFractionDigits: 4,
                      })}
                    </span>
                    <span className="block text-xs text-green-600 font-medium">
                      ${token.usdValue.toFixed(2)}
                    </span>
                  </div>

                  <button
                    onClick={() => handleRemoveToken(token.address)}
                    className="text-xs text-red-500 hover:underline"
                    title="Удалить из списка"
                  >
                    Удалить
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
