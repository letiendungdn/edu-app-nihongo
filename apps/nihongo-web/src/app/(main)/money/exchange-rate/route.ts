const EXCHANGE_RATE_URL = 'https://open.er-api.com/v6/latest/JPY';
const CACHE_SECONDS = 60 * 60;

type ExchangeRateFeed = {
  result: 'success';
  base_code: 'JPY';
  time_last_update_utc: string;
  rates: { VND: number };
};

function isExchangeRateFeed(value: unknown): value is ExchangeRateFeed {
  if (typeof value !== 'object' || value === null) return false;
  const feed = value as Record<string, unknown>;
  if (
    feed.result !== 'success' ||
    feed.base_code !== 'JPY' ||
    typeof feed.time_last_update_utc !== 'string' ||
    Number.isNaN(Date.parse(feed.time_last_update_utc))
  ) {
    return false;
  }
  if (typeof feed.rates !== 'object' || feed.rates === null) return false;
  const rates = feed.rates as Record<string, unknown>;
  return typeof rates.VND === 'number' && Number.isFinite(rates.VND) && rates.VND > 0;
}

export async function GET() {
  try {
    const response = await fetch(EXCHANGE_RATE_URL, {
      next: { revalidate: CACHE_SECONDS },
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      throw new Error(`Exchange-rate provider returned HTTP ${response.status}.`);
    }

    const feed: unknown = await response.json();
    if (!isExchangeRateFeed(feed)) {
      throw new Error('Exchange-rate provider returned an invalid JPY/VND rate.');
    }

    return Response.json(
      {
        jpyToVnd: feed.rates.VND,
        updatedAt: feed.time_last_update_utc,
        provider: 'ExchangeRate-API',
        providerUrl: 'https://www.exchangerate-api.com',
      },
      {
        headers: {
          'Cache-Control': `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=86400`,
        },
      },
    );
  } catch (error) {
    console.error('Unable to load the live JPY/VND exchange rate.', error);
    return Response.json(
      { message: 'Hiện chưa tải được tỉ giá JPY/VND. Vui lòng thử lại sau.' },
      {
        status: 502,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }
}
