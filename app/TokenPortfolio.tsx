'use client';

import { useState } from 'react';
import { erc20Abi, formatUnits, isAddress, type Address } from 'viem';
import { useAccount, useBalance, useReadContracts } from 'wagmi';
import { ConnectButton } from '@rainbow-me/rainbowkit';

const INITIAL_TOKENS: Address[] = [
    '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238', // Тестовый USDC
    '0x779877A7B0D9E8603169DdbD7836e478b4624789', // Тестовый LINK
    '0xdAC17F958D2ee523a2206206994597C13D831ec7', // USDT
    '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', // USDC
    '0x6B175474E89094C44Da98b954EedeAC495271d0F', // DAI
];

export function TokenPortfolio() {
    const { address, isConnected } = useAccount();

    const [tokens, setTokens] = useState<Address[]>(INITIAL_TOKENS);
    // Состояние для поля ввода и текста ошибки
    const [inputAddress, setInputAddress] = useState('');
    const [error, setError] = useState('');

    const { data: ethBalance } = useBalance({ address });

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

    const { data: tokensData, isLoading } = useReadContracts({
        contracts,
        query: { enabled: Boolean(address) },
    });

    const handleAddToken = (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        const trimmed = inputAddress.trim();

        if (!isAddress(trimmed)) {
        setError('Некорректный адрес контракта (должен начинаться с 0x)');
        return;
        }

        const isDuplicate = tokens.some(
        (t) => t.toLowerCase() === trimmed.toLowerCase()
        );
        if (isDuplicate) {
        setError('Этот токен уже есть в вашем списке');
        return;
        }

        setTokens((prev) => [...prev, trimmed]);
        setInputAddress('');
    };

    const handleRemoveToken = (addressToRemove: Address) => {
        setTokens((prev) => prev.filter((t) => t !== addressToRemove));
    };

    return (
        <div className="p-6 max-w-xl mx-auto">

        {isConnected && (
            <div className="mt-6 space-y-6">
            <div className="p-4 border rounded-lg bg-gray-50">
                <p className="text-sm text-gray-500">Баланс сети</p>
                <p className="text-xl font-bold">
                {ethBalance
                    ? `${formatUnits(ethBalance.value, ethBalance.decimals)} ${ethBalance.symbol}`
                    : 'Загрузка...'}
                </p>
            </div>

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

            <div>
                <h2 className="text-lg font-bold mb-3">Отслеживаемые токены</h2>

                {isLoading ? (
                <p className="text-sm text-gray-500">Обновление балансов...</p>
                ) : (
                <ul className="space-y-2">
                    {tokens.map((tokenAddress, index) => {
                    const base = index * 3;
                    const decimals = tokensData?.[base]?.result as number | undefined;
                    const symbol = tokensData?.[base + 1]?.result as string | undefined;
                    const rawBalance = tokensData?.[base + 2]?.result as bigint | undefined;

                    const formattedBalance =
                        rawBalance !== undefined && decimals !== undefined
                        ? formatUnits(rawBalance, decimals)
                        : '0';

                    return (
                        <li
                        key={tokenAddress}
                        className="flex justify-between items-center p-3 border rounded-lg"
                        >
                        <div>
                            <span className="font-semibold">
                            {symbol ?? 'Неизвестный контракт'}
                            </span>
                            <span className="block text-xs text-gray-400 font-mono">
                            {tokenAddress.slice(0, 6)}...{tokenAddress.slice(-4)}
                            </span>
                        </div>

                        <div className="flex items-center gap-4">
                            <span className="font-mono font-medium">
                            {formattedBalance}
                            </span>
                            <button
                            onClick={() => handleRemoveToken(tokenAddress)}
                            className="text-xs text-red-500 hover:underline"
                            title="Удалить из списка"
                            >
                            Удалить
                            </button>
                        </div>
                        </li>
                    );
                    })}
                </ul>
                )}
            </div>
            </div>
        )}
        </div>
    );
}
