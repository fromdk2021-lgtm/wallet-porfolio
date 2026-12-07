import { NextResponse } from 'next/server';
import { cacheLife } from 'next/cache';

async function getCachedPrices(ids: string, vsCurrencies: string) {
  'use cache';
  cacheLife('minutes');

  const apiKey = process.env.COINGECKO_API_KEY?.trim();

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (apiKey) {
    headers['x-cg-demo-api-key'] = apiKey;
  }

  // Безопасная сборка URL через стандартный класс URL (без шаблонных строк)
  const targetUrl = new URL('https://api.coingecko.com/api/v3/simple/price');
  targetUrl.searchParams.set('ids', ids);
  targetUrl.searchParams.set('vs_currencies', vsCurrencies);

  const response = await fetch(targetUrl.toString(), { headers });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`CoinGecko API ${response.status}: ${text}`);
  }

  return response.json();
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ids = searchParams.get('ids') || 'ethereum,tether,usd-coin,chainlink';
  const vsCurrencies = searchParams.get('vs_currencies') || 'usd';

  try {
    const data = await getCachedPrices(ids, vsCurrencies);

    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=30',
      },
    });
  } catch (error: any) {
    console.error('Server fetch error:', error);

    return NextResponse.json(
      {
        error: 'Не удалось получить курсы валют',
        reason: error?.cause?.message || error?.message || String(error),
      },
      { status: 500 }
    );
  }
}
