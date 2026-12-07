# Wallet Portfolio

Веб-приложение, которое подключается к кошельку и показывает адрес, баланс и токены пользователя. Учебный проект на Next.js, TypeScript, wagmi, viem и RainbowKit. Продолжение моих проектов Wallet Dashboard (чистый TypeScript) - (https://github.com/fromdk2021-lgtm/wallet-dashboard.git) и Wallet Dashboard (React) - (https://github.com/fromdk2021-lgtm/wallet-dashboard-react.git)

**Демо:** https://wallet-porfolio.vercel.app/

![Скриншот](img/project.png)

## Что умеет

- Подключает кошелёк через RainbowKit: MetaMask, другие браузерные кошельки и подключение по QR-коду (WalletConnect)
- Показывает адрес, название сети и баланс нативной монеты
- ⚠️ Показывает балансы токенов ERC-20 (символ и сумма с учётом `decimals`)
- ⚠️ Работает с несколькими сетями, переключение идёт через кошелёк
- ⚠️ Получает цены через собственный API route (`/api/prices`) и считает общую стоимость в долларах
- ⚠️ Строит график распределения портфеля
- ⚠️ Показывает состояния: нет кошелька, загрузка, ошибка запроса, пустой портфель
- ⚠️ Адаптивный интерфейс и тёмная тема (Tailwind CSS)

## Как это устроено

Конфиг сетей и кошельков вынесен в `lib/wagmi.ts`, а провайдеры (`WagmiProvider`, `QueryClientProvider`, `RainbowKitProvider`) собраны в клиентском компоненте `providers.tsx`, который оборачивает приложение в `layout.tsx`. Данные из блокчейна читаются хуками wagmi: баланс нативной монеты через `useBalance`, токены через `useReadContracts` (вызовы `balanceOf`, `decimals`, `symbol`). Суммы приходят как `bigint` и форматируются через `formatUnits` из viem, поэтому точность не теряется.

⚠️ Цены запрашиваются не из браузера, а через серверный маршрут `/api/prices`: ключ CoinGecko остаётся на сервере, а ответ кешируется, чтобы не упираться в лимиты

## Стек

Next.js (App Router), TypeScript, wagmi, viem, RainbowKit, TanStack Query, Tailwind CSS, CoinGecko API

## Как запустить локально

Нужны Node.js 18+ и кошелёк (например, MetaMask).

    git clone https://github.com/fromdk2021-lgtm/wallet-porfolio.git
    cd wallet-portfolio
    npm install

Создайте файл `.env.local` в корне проекта:

    NEXT_PUBLIC_REOWN_PROJECT_ID=ваш_project_id
    ⚠️ COINGECKO_API_KEY=ваш_ключ   (если используете)

`projectId` можно получить бесплатно в панели Reown (dashboard.reown.com). Затем:

    npm run dev

Откройте http://localhost:3000.

##