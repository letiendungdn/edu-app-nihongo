import { describe, expect, it } from 'vitest';
import { convertCurrencyAmount, japaneseYenReading } from './japanese-money';

describe('japaneseYenReading', () => {
  it.each([
    [0, 'ぜろえん'],
    [1, 'いちえん'],
    [300, 'さんびゃくえん'],
    [600, 'ろっぴゃくえん'],
    [3000, 'さんぜんえん'],
    [10_000, 'いちまんえん'],
    [12_345, 'いちまんにせんさんびゃくよんじゅうごえん'],
    [100_000_000, 'いちおくえん'],
  ])('reads %s yen', (amount, reading) => {
    expect(japaneseYenReading(amount)).toBe(reading);
  });

  it('rejects fractional, negative, and unsafe amounts', () => {
    expect(() => japaneseYenReading(1.5)).toThrow(RangeError);
    expect(() => japaneseYenReading(-1)).toThrow(RangeError);
    expect(() => japaneseYenReading(1_000_000_000)).toThrow(RangeError);
  });
});

describe('convertCurrencyAmount', () => {
  it('converts JPY to VND and rounds to whole đồng', () => {
    expect(convertCurrencyAmount(1000, 'JPY_TO_VND', 160.75)).toBe(160_750);
    expect(convertCurrencyAmount(10_000, 'JPY_TO_VND', 160.75)).toBe(1_607_500);
  });

  it('converts VND to JPY and rounds to whole yen', () => {
    expect(convertCurrencyAmount(160_750, 'VND_TO_JPY', 160.75)).toBe(1000);
  });

  it('rejects invalid amount or exchange rate', () => {
    expect(() => convertCurrencyAmount(-1, 'JPY_TO_VND', 160)).toThrow(RangeError);
    expect(() => convertCurrencyAmount(1, 'JPY_TO_VND', 0)).toThrow(RangeError);
  });
});
