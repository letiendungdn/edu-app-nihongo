'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { convertCurrencyAmount, japaneseYenReading, type ExchangeDirection } from '../utils/japanese-money';
import PronunciationHint from '../components/PronunciationHint';
import { playAudio } from '../utils/speech';
import './MoneyView.css';

const DENOMINATIONS = [
  { value: 1, label: '¥1', type: 'Xu' },
  { value: 5, label: '¥5', type: 'Xu' },
  { value: 10, label: '¥10', type: 'Xu' },
  { value: 50, label: '¥50', type: 'Xu' },
  { value: 100, label: '¥100', type: 'Xu' },
  { value: 500, label: '¥500', type: 'Xu' },
  { value: 1000, label: '¥1,000', type: 'Tiền giấy' },
  { value: 2000, label: '¥2,000', type: 'Tiền giấy · ít gặp' },
  { value: 5000, label: '¥5,000', type: 'Tiền giấy' },
  { value: 10_000, label: '¥10,000', type: 'Tiền giấy · 1万円 (いちまんえん)' },
] as const;

type ExchangeRateResponse = {
  jpyToVnd: number;
  updatedAt: string;
  provider: string;
  providerUrl: string;
};

function isExchangeRateResponse(value: unknown): value is ExchangeRateResponse {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Record<string, unknown>;
  return (
    typeof data.jpyToVnd === 'number' &&
    Number.isFinite(data.jpyToVnd) &&
    data.jpyToVnd > 0 &&
    typeof data.updatedAt === 'string' &&
    !Number.isNaN(Date.parse(data.updatedAt)) &&
    typeof data.provider === 'string' &&
    typeof data.providerUrl === 'string'
  );
}

function formatCurrency(value: number, currency: 'JPY' | 'VND') {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

export default function MoneyView() {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [direction, setDirection] = useState<ExchangeDirection>('JPY_TO_VND');
  const [amount, setAmount] = useState('10000');
  const [rate, setRate] = useState<ExchangeRateResponse | null>(null);
  const [rateLoading, setRateLoading] = useState(true);
  const [rateError, setRateError] = useState<string | null>(null);

  const totalYen = useMemo(
    () => DENOMINATIONS.reduce((total, item) => total + item.value * (counts[item.value] ?? 0), 0),
    [counts],
  );
  const totalPieces = useMemo(
    () => Object.values(counts).reduce((total, count) => total + count, 0),
    [counts],
  );
  const totalVnd = rate
    ? convertCurrencyAmount(totalYen, 'JPY_TO_VND', rate.jpyToVnd)
    : null;

  const loadRate = useCallback(async () => {
    setRateLoading(true);
    setRateError(null);
    try {
      const response = await fetch('/money/exchange-rate');
      const payload: unknown = await response.json();
      if (!response.ok || !isExchangeRateResponse(payload)) {
        throw new Error('The exchange-rate response was unavailable or invalid.');
      }
      setRate(payload);
    } catch (error) {
      console.error('Could not load JPY/VND exchange rate.', error);
      setRateError('Không tải được tỉ giá trực tuyến. Hãy thử tải lại.');
    } finally {
      setRateLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRate();
  }, [loadRate]);

  const numericAmount = Number(amount);
  const validAmount =
    amount.trim() !== '' && Number.isSafeInteger(numericAmount) && numericAmount >= 0;
  const invalidAmount = amount.trim() !== '' && !validAmount;
  const convertedAmount =
    rate && validAmount
      ? convertCurrencyAmount(numericAmount, direction, rate.jpyToVnd)
      : null;

  const changeCount = (denomination: number, delta: number) => {
    setCounts((current) => {
      const next = Math.max(0, Math.min(999, (current[denomination] ?? 0) + delta));
      return { ...current, [denomination]: next };
    });
  };

  const fromCurrency = direction === 'JPY_TO_VND' ? 'JPY' : 'VND';
  const toCurrency = direction === 'JPY_TO_VND' ? 'VND' : 'JPY';
  const updatedAt = rate ? new Date(rate.updatedAt).toLocaleString('vi-VN') : null;

  return (
    <main className="container money-view">
      <header className="money-header">
        <p className="money-eyebrow">にほんのお金 · TIỀN NHẬT</p>
        <h1 className="money-title">Đếm tiền &amp; quy đổi tỉ giá</h1>
        <p className="money-subtitle">
          Cộng các đồng xu, tờ tiền yên và đổi nhanh giữa JPY với VND theo tỉ giá trực tuyến.
        </p>
      </header>

      <section className="money-panel" aria-labelledby="money-count-title">
        <div className="money-section-heading">
          <div>
            <p className="money-eyebrow">ĐẾM TIỀN</p>
            <h2 id="money-count-title">Bạn có những mệnh giá nào?</h2>
          </div>
          <button type="button" className="money-clear" onClick={() => setCounts({})}>
            Xóa số lượng
          </button>
        </div>

        <div className="money-denominations">
          {DENOMINATIONS.map((item) => {
            const count = counts[item.value] ?? 0;
            return (
              <article className="money-denomination" key={item.value}>
                <div>
                  <strong className="money-denomination-value">{item.label}</strong>
                  <span className="money-denomination-type">{item.type}</span>
                </div>
                <div className="money-stepper" aria-label={`${item.label}: ${count} tờ/đồng`}>
                  <button
                    type="button"
                    aria-label={`Giảm số lượng ${item.label}`}
                    disabled={count === 0}
                    onClick={() => changeCount(item.value, -1)}
                  >
                    −
                  </button>
                  <output>{count}</output>
                  <button
                    type="button"
                    aria-label={`Tăng số lượng ${item.label}`}
                    disabled={count === 999}
                    onClick={() => changeCount(item.value, 1)}
                  >
                    +
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        <div className="money-total" aria-live="polite">
          <div>
            <span className="money-total-label">Tổng cộng · {totalPieces} tờ/đồng</span>
            <strong>{formatCurrency(totalYen, 'JPY')}</strong>
            <span className="money-reading">{japaneseYenReading(totalYen)}</span>
            <PronunciationHint
              kana={japaneseYenReading(totalYen)}
              className="money-reading-hint"
            />
            <span className="money-total-equivalent">
              {totalVnd === null
                ? 'Chưa có tỉ giá quy đổi'
                : `≈ ${formatCurrency(totalVnd, 'VND')}`}
            </span>
          </div>
          <button
            type="button"
            className="money-speak"
            disabled={totalPieces === 0}
            onClick={() => playAudio(japaneseYenReading(totalYen))}
          >
            🔊 Nghe cách đọc
          </button>
        </div>
      </section>

      <section className="money-panel" aria-labelledby="money-convert-title">
        <div className="money-section-heading">
          <div>
            <p className="money-eyebrow">QUY ĐỔI THAM KHẢO</p>
            <h2 id="money-convert-title">Yên Nhật ↔ Việt Nam đồng</h2>
          </div>
          <button
            type="button"
            className="money-swap"
            aria-label="Đổi chiều quy đổi"
            onClick={() =>
              setDirection((current) =>
                current === 'JPY_TO_VND' ? 'VND_TO_JPY' : 'JPY_TO_VND',
              )
            }
          >
            ⇄ Đổi chiều
          </button>
        </div>

        <div className="money-converter">
          <label className="money-amount-field">
            <span>{fromCurrency === 'JPY' ? 'Yên Nhật (JPY)' : 'Việt Nam đồng (VND)'}</span>
            <input
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              aria-label={`Số tiền ${fromCurrency}`}
              aria-invalid={invalidAmount}
            />
            {invalidAmount && <small className="money-input-error">Nhập số nguyên không âm.</small>}
          </label>
          <span className="money-convert-arrow" aria-hidden="true">→</span>
          <div className="money-converted" aria-live="polite">
            <span>{toCurrency === 'JPY' ? 'Yên Nhật (JPY)' : 'Việt Nam đồng (VND)'}</span>
            <strong>
              {convertedAmount === null
                ? '—'
                : formatCurrency(convertedAmount, toCurrency)}
            </strong>
          </div>
        </div>
        <div className="money-quick-amounts" aria-label="Chọn nhanh số tiền yên">
          <span>Chọn nhanh:</span>
          {[10_000, 50_000, 100_000].map((yen) => (
            <button
              type="button"
              key={yen}
              onClick={() => {
                setDirection('JPY_TO_VND');
                setAmount(String(yen));
              }}
            >
              {yen === 10_000 ? '1万円' : yen === 50_000 ? '5万円' : '10万円'}
            </button>
          ))}
        </div>

        <div className="money-rate-row">
          {rateLoading && <p role="status">Đang tải tỉ giá…</p>}
          {rateError && (
            <p className="money-rate-error" role="alert">
              {rateError}
            </p>
          )}
          {rate && (
            <p>
              {direction === 'JPY_TO_VND' ? (
                <>
                  1 JPY ≈{' '}
                  <strong>
                    {new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 }).format(rate.jpyToVnd)} VND
                  </strong>
                </>
              ) : (
                <>
                  1 VND ≈{' '}
                  <strong>
                    {new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 8 }).format(1 / rate.jpyToVnd)} JPY
                  </strong>
                </>
              )}
              {updatedAt && <span> · Cập nhật: {updatedAt}</span>}
            </p>
          )}
          <button type="button" className="money-refresh" onClick={() => void loadRate()} disabled={rateLoading}>
            Tải lại tỉ giá
          </button>
        </div>
        <p className="money-disclaimer">
          Tỉ giá tham khảo, được làm tròn đến đơn vị tiền; tỉ giá giao dịch thực tế có thể khác.
          {rate && (
            <> Nguồn: <a href={rate.providerUrl} target="_blank" rel="noreferrer">{rate.provider}</a>.</>
          )}
        </p>
      </section>
    </main>
  );
}
