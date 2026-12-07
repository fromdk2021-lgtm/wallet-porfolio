'use client';

import { useEffect, useState } from 'react';
import { erc20Abi, formatUnits, isAddress, type Address } from 'viem';
import {
  useAccount,
  useBalance,
  useChains,
  useReadContracts,
  useSwitchChain,
} from 'wagmi';

const SYMBOL_TO_COINGECKO_ID: Record<string, string> = {
  ETH: 'ethereum',
  WETH: 'ethereum',
  USDC: 'usd-coin',
  USDT: 'tether',
  LINK: 'chainlink',
  DAI: 'dai',
  WBTC: 'wrapped-bitcoin',
};

const INITIAL_TOKENS: Address[] = [
  '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238', // Тестовый USDC (Sepolia)
  '0x779877A7B0D9E8603169DdbD7836e478b4624789', // Тестовый LINK (Sepolia)
  '0xdAC17F958D2ee523a2206206994597C13D831ec7', // USDT (Mainnet)
  '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', // USDC (Mainnet)
  '0x6B175474E89094C44Da98b954EedeAC495271d0F', // DAI (Mainnet)
];

type PricesMap = Record<string, { usd: number }>;

function useTokenPrices(coinIds: string[]) {
  const [prices, setPrices] = useState<PricesMap>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const uniqueIdsKey = Array.from(new Set(coinIds)).sort().join(',');

  const fetchPrices = async () => {
    if (!uniqueIdsKey) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/prices?ids=${encodeURIComponent(uniqueIdsKey)}&vs_currencies=usd`
      );
      if (!res.ok) throw new Error(`Ошибка ${res.status}`);
      const data: PricesMap = await res.json();
      setPrices(data);
    } catch (err: any) {
      setError(err?.message || 'Не удалось загрузить курсы валют');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPrices();
  }, [uniqueIdsKey]);

  return { prices, isLoading, error, refetch: fetchPrices };
}

export function TokenPortfolio() {
  const { address, isConnected, chainId } = useAccount();
  const supportedChains = useChains();
  const { switchChain, isPending: isSwitchingChain } = useSwitchChain();

  const [tokens, setTokens] = useState<Address[]>(INITIAL_TOKENS);
  const [inputAddress, setInputAddress] = useState('');
  const [error, setError] = useState('');
  const [darkMode, setDarkMode] = useState(false);

  // Безопасная синхронизация тёмной темы с localStorage и тегом <html>
  useEffect(() => {
    const saved = localStorage.getItem('theme') === 'dark';
    setDarkMode(saved);
    document.documentElement.classList.toggle('dark', saved);
  }, []);

  const toggleDarkMode = () => {
    const next = !darkMode;
    setDarkMode(next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', next);
  };

  const isWrongNetwork =
    isConnected &&
    chainId !== undefined &&
    !supportedChains.some((c) => c.id === chainId);

  // Получаем нативный баланс сети (ETH)
  const {
    data: ethBalance,
    isLoading: isEthLoading,
    isError: isEthError,
    error: ethError,
    refetch: refetchEth,
  } = useBalance({
    address,
    query: { enabled: Boolean(address) && !isWrongNetwork },
  });

  // Получаем курсы всех известных монет с нашего сервера
  const {
    prices,
    isLoading: isPricesLoading,
    error: pricesError,
    refetch: refetchPrices,
  } = useTokenPrices(Object.values(SYMBOL_TO_COINGECKO_ID));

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

  const {
    data: tokensData,
    isLoading: isTokensLoading,
    isError: isTokensError,
    error: tokensError,
    refetch: refetchTokens,
  } = useReadContracts({
    contracts,
    query: { enabled: Boolean(address) && !isWrongNetwork && tokens.length > 0 },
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
      isResolved: Boolean(symbol),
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

  // Проверка на пустой портфель
  const hasAnyPositiveBalance =
    ethNumericBalance > 0 || parsedTokens.some((t) => t.balance > 0);
  const isPortfolioEmpty =
    !isEthLoading &&
    !isTokensLoading &&
    (tokens.length === 0 || !hasAnyPositiveBalance);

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
      <div className="w-full max-w-xl mx-auto px-4 py-12">
        <div className="p-8 rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-zinc-100">
            Кошелёк не подключён
          </h2>
          <p className="mt-2 text-sm text-gray-500 dark:text-zinc-400">
            Подключите кошелёк, чтобы увидеть баланс и стоимость портфеля.
          </p>
        </div>
      </div>
    );
  }

  if (isWrongNetwork) {
    return (
      <div className="w-full max-w-xl mx-auto px-4 py-12">
        <div className="p-6 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-center">
          <h2 className="text-lg font-semibold text-amber-900 dark:text-amber-300">
            Неподдерживаемая сеть
          </h2>
          <p className="mt-2 text-sm text-amber-800 dark:text-amber-200/80">
            Переключитесь на одну из доступных сетей приложения:
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {supportedChains.map((chain) => (
              <button
                key={chain.id}
                onClick={() => switchChain({ chainId: chain.id })}
                disabled={isSwitchingChain}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-50 transition"
              >
                {isSwitchingChain ? 'Переключение...' : chain.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const isAnyLoading = isEthLoading || isTokensLoading;

  return (
    <div className="w-full max-w-xl mx-auto px-4 py-6 space-y-6 text-gray-900 dark:text-zinc-100">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={toggleDarkMode}
          className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium hover:bg-gray-100 dark:hover:bg-zinc-800 transition"
        >
          {darkMode ? '☀️ Светлая тема' : '🌙 Тёмная тема'}
        </button>
      </div>

      {(isEthError || isTokensError || pricesError) && (
        <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-semibold">Ошибка при загрузке данных</p>
            <p className="text-xs opacity-90 mt-0.5">
              {ethError?.message ||
                tokensError?.message ||
                pricesError ||
                'Проверьте подключение к сети'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              refetchEth();
              refetchTokens();
              refetchPrices();
            }}
            className="shrink-0 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium transition"
          >
            Повторить
          </button>
        </div>
      )}

      <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 dark:from-blue-700 dark:to-indigo-900 text-white shadow-md">
        <p className="text-sm text-blue-100">Общая стоимость портфеля</p>
        {isAnyLoading || isPricesLoading ? (
          <div className="h-9 w-36 mt-2 rounded-lg bg-white/20 animate-pulse" />
        ) : (
          <p className="text-3xl font-bold mt-1">
            ${totalPortfolioUsd.toFixed(2)}
          </p>
        )}
      </div>

      <div className="p-4 rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex justify-between items-center shadow-sm">
        <div>
          <span className="font-bold text-lg">
            {ethBalance?.symbol ?? 'ETH'}
          </span>
          <span className="block text-xs text-gray-500 dark:text-zinc-400">
            Курс: $
            {ethUsdPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </span>
        </div>
        <div className="text-right">
          {isEthLoading ? (
            <div className="space-y-1.5">
              <div className="h-5 w-20 rounded bg-gray-200 dark:bg-zinc-800 animate-pulse ml-auto" />
              <div className="h-4 w-14 rounded bg-gray-200 dark:bg-zinc-800 animate-pulse ml-auto" />
            </div>
          ) : (
            <>
              <span className="block font-mono font-semibold">
                {ethNumericBalance.toFixed(4)}
              </span>
              <span className="block text-sm text-emerald-600 dark:text-emerald-400 font-medium">
                ${ethUsdValue.toFixed(2)}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Форма добавления нового контракта */}
      <form
        onSubmit={handleAddToken}
        className="p-4 rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-2 shadow-sm"
      >
        <label className="block text-sm font-medium text-gray-700 dark:text-zinc-300">
          Добавить токен по адресу контракта
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
                     <input
            type="text"
            value={inputAddress}
            onChange={(e) => setInputAddress(e.target.value)}
            placeholder="0x..."
            className="flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-950 text-sm font-mono text-gray-900 dark:text-zinc-100 placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition shrink-0"
          >
            Добавить
          </button>
        </div>
        {error && (
          <p className="text-red-600 dark:text-red-400 text-xs">{error}</p>
        )}
      </form>

      {/* Состояние 4: Пустой портфель */}
      {isPortfolioEmpty && (
        <div className="p-6 rounded-xl border border-dashed border-gray-300 dark:border-zinc-700 bg-gray-50/50 dark:bg-zinc-900/50 text-center">
          <p className="text-sm font-medium text-gray-700 dark:text-zinc-300">
            В этом кошельке пока нет активов
          </p>
          <p className="text-xs text-gray-500 dark:text-zinc-400 mt-1">
            Балансы нативной монеты и отслеживаемых токенов равны нулю.
          </p>
        </div>
      )}

      <div>
        <h2 className="text-lg font-bold mb-3">Токены в кошельке</h2>

        {isTokensLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="p-4 rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex justify-between items-center animate-pulse"
              >
                <div className="space-y-2">
                  <div className="h-4 w-20 rounded bg-gray-200 dark:bg-zinc-800" />
                  <div className="h-3 w-28 rounded bg-gray-200 dark:bg-zinc-800" />
                </div>
                <div className="space-y-2">
                  <div className="h-4 w-16 rounded bg-gray-200 dark:bg-zinc-800 ml-auto" />
                  <div className="h-3 w-12 rounded bg-gray-200 dark:bg-zinc-800 ml-auto" />
                </div>
              </div>
            ))}
          </div>
        ) : parsedTokens.length === 0 ? (
          <div className="p-6 rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center text-sm text-gray-500 dark:text-zinc-400">
            Список отслеживаемых токенов пуст.
          </div>
        ) : (
          <ul className="space-y-2">
            {parsedTokens.map((token) => (
              <li
                key={token.address}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-gray-300 dark:hover:border-zinc-700 transition shadow-sm"
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold">{token.symbol}</span>
                    {token.usdPrice > 0 && (
                      <span className="text-xs px-1.5 py-0.5 bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-zinc-300 rounded">
                        ${token.usdPrice}
                      </span>
                    )}
                    {!token.isResolved && (
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400">
                        Другая сеть
                      </span>
                    )}
                  </div>
                  <span className="block text-xs text-gray-400 dark:text-zinc-500 font-mono mt-0.5">
                    {token.address.slice(0, 6)}...{token.address.slice(-4)}
                  </span>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 pt-2 sm:pt-0 border-t sm:border-t-0 border-gray-100 dark:border-zinc-800">
                  <div className="sm:text-right">
                    <span className="block font-mono font-medium">
                      {token.balance.toLocaleString('en-US', {
                        maximumFractionDigits: 4,
                      })}
                    </span>
                    <span className="block text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                      ${token.usdValue.toFixed(2)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveToken(token.address)}
                    className="text-xs text-red-600 dark:text-red-400 hover:underline"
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
