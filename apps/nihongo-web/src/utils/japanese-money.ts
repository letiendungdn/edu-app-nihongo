const DIGITS = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];

function readUnderTenThousand(value: number): string {
  const thousands = Math.floor(value / 1000);
  const hundreds = Math.floor((value % 1000) / 100);
  const tens = Math.floor((value % 100) / 10);
  const ones = value % 10;
  const parts: string[] = [];

  if (thousands > 0) {
    parts.push(
      thousands === 1
        ? 'せん'
        : thousands === 3
          ? 'さんぜん'
          : thousands === 8
            ? 'はっせん'
            : `${DIGITS[thousands]}せん`,
    );
  }
  if (hundreds > 0) {
    parts.push(
      hundreds === 1
        ? 'ひゃく'
        : hundreds === 3
          ? 'さんびゃく'
          : hundreds === 6
            ? 'ろっぴゃく'
            : hundreds === 8
              ? 'はっぴゃく'
              : `${DIGITS[hundreds]}ひゃく`,
    );
  }
  if (tens > 0) parts.push(tens === 1 ? 'じゅう' : `${DIGITS[tens]}じゅう`);
  if (ones > 0) parts.push(DIGITS[ones]);
  return parts.join('');
}

export function japaneseYenReading(amount: number): string {
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > 999_999_999) {
    throw new RangeError('Yen amount must be a whole number from 0 to 999,999,999.');
  }
  if (amount === 0) return 'ぜろえん';

  const oku = Math.floor(amount / 100_000_000);
  const man = Math.floor((amount % 100_000_000) / 10_000);
  const remainder = amount % 10_000;
  const parts: string[] = [];

  if (oku > 0) parts.push(`${readUnderTenThousand(oku)}おく`);
  if (man > 0) parts.push(`${readUnderTenThousand(man)}まん`);
  if (remainder > 0) parts.push(readUnderTenThousand(remainder));
  return `${parts.join('')}えん`;
}

export type ExchangeDirection = 'JPY_TO_VND' | 'VND_TO_JPY';

export function convertCurrencyAmount(
  amount: number,
  direction: ExchangeDirection,
  jpyToVndRate: number,
): number {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError('Amount must be a non-negative number.');
  }
  if (!Number.isFinite(jpyToVndRate) || jpyToVndRate <= 0) {
    throw new RangeError('JPY/VND exchange rate must be a positive number.');
  }
  return Math.round(
    direction === 'JPY_TO_VND' ? amount * jpyToVndRate : amount / jpyToVndRate,
  );
}
