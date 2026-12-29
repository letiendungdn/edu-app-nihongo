import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildIrregularReadingEntries } from '../utils/irregularReadings';

const sampleEntries = buildIrregularReadingEntries([
  {
    id: 38400,
    kanji: '二十歳',
    kana: 'はたち',
    romaji: 'hatachi',
    meaning: 'hai mươi tuổi',
    jlptLevel: 'N5',
    lessonId: 10,
  },
  {
    id: 43500,
    kanji: '今日',
    kana: 'きょう',
    romaji: 'kyou',
    meaning: 'hôm nay',
    jlptLevel: 'N5',
    lessonId: 11,
  },
  {
    id: 39264,
    kanji: '土産',
    kana: 'みやげ',
    romaji: 'miyage',
    meaning: 'quà lưu niệm, đặc sản',
    jlptLevel: 'N3',
    lessonId: 12,
  },
  {
    id: 27116,
    kanji: '煙草',
    kana: 'たばこ',
    romaji: 'tabako',
    meaning: 'thuốc lá',
    jlptLevel: 'N5',
    lessonId: 13,
  },
  {
    id: 43974,
    kanji: '怪我',
    kana: 'けが',
    romaji: 'kega',
    meaning: 'vết thương, bị thương',
    jlptLevel: 'N4',
    lessonId: 14,
  },
]);

const hooks = vi.hoisted(() => ({
  useIrregularReadingsQuery: vi.fn(),
  useLessons: vi.fn(),
}));
vi.mock('../hooks/queries', () => hooks);

const speech = vi.hoisted(() => ({ playAudio: vi.fn() }));
vi.mock('../utils/speech', () => speech);
vi.mock('../components/StrokeOrder', () => ({
  default: ({ text }: { text: string }) => <div data-testid="stroke-order">{text}</div>,
}));

import IrregularReadingsView from './IrregularReadingsView';

beforeEach(() => {
  vi.clearAllMocks();
  hooks.useIrregularReadingsQuery.mockReturnValue({
    data: sampleEntries,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  });
  hooks.useLessons.mockReturnValue({
    data: [
      { id: 10, lessonNumber: 16846, title: null },
      { id: 11, lessonNumber: 1, title: null },
    ],
  });
});

describe('IrregularReadingsView', () => {
  it('hiện từ đọc đặc biệt lấy từ CSDL, nghĩa, chú thích và link bài học', () => {
    render(<IrregularReadingsView />);

    expect(screen.getByRole('heading', { name: 'Từ có cách đọc đặc biệt' })).toBeTruthy();
    expect(screen.getByText('二十歳', { selector: '.irregular-card__kanji' })).toBeTruthy();
    expect(screen.getByText('はたち', { selector: '.irregular-card__kana' })).toBeTruthy();
    expect(screen.getByText('hai mươi tuổi', { selector: '.irregular-card__meaning' })).toBeTruthy();
    expect(screen.getByText('thuốc lá', { selector: '.irregular-card__meaning' })).toBeTruthy();
    expect(screen.getByText('5 từ')).toBeTruthy();
    expect(screen.getByText(/Nguồn dữ liệu:/)).toBeTruthy();

    const vocabLink = screen.getByRole('link', { name: 'Mở 二十歳 trong Từ vựng' });
    expect(vocabLink.getAttribute('href')).toBe('/vocab?lesson=16846&word=38400');
  });

  it('lọc theo nhóm, cấp JLPT, tìm kiếm và ẩn nghĩa', () => {
    render(<IrregularReadingsView />);
    const kanjiCard = (kanji: string) =>
      screen.queryByText(kanji, { selector: '.irregular-card__kanji' });

    fireEvent.click(screen.getByRole('button', { name: /Mượn chữ Hán/ }));
    expect(kanjiCard('煙草')).toBeTruthy();
    expect(kanjiCard('怪我')).toBeTruthy();
    expect(kanjiCard('二十歳')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Gồm cả 熟字訓/ }));
    expect(kanjiCard('二十歳')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'N4' }));
    expect(kanjiCard('怪我')).toBeTruthy();
    expect(kanjiCard('二十歳')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Tất cả' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm từ đọc đặc biệt' }), {
      target: { value: 'tabako' },
    });
    expect(kanjiCard('煙草')).toBeTruthy();
    expect(kanjiCard('二十歳')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }));
    expect(kanjiCard('二十歳')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Ẩn nghĩa/ }));
    expect(screen.getAllByText('Nghĩa đang ẩn')).toHaveLength(sampleEntries.length);
    expect(screen.queryByText('hai mươi tuổi', { selector: '.irregular-card__meaning' })).toBeNull();
  });

  it('nghe thường và nghe chậm từng từ', () => {
    render(<IrregularReadingsView />);

    fireEvent.click(screen.getByRole('button', { name: 'Nghe はたち' }));
    expect(speech.playAudio).toHaveBeenLastCalledWith('はたち', 'ja-JP');

    fireEvent.click(screen.getByRole('button', { name: 'Nghe chậm はたち' }));
    expect(speech.playAudio).toHaveBeenLastCalledWith('はたち', 'ja-JP', { rate: 0.55 });
  });

  it('bấm vào thân thẻ để mở cách viết, chuyển từ bằng nút và bàn phím, rồi đóng', () => {
    render(<IrregularReadingsView />);

    fireEvent.click(screen.getByRole('button', { name: 'Xem cách viết 二十歳' }));
    const dialog = screen.getByRole('dialog', { name: 'Cách viết 二十歳' });
    expect(dialog).toBeTruthy();
    expect(screen.getByTestId('stroke-order').textContent).toBe('二十歳');
    expect(dialog.querySelector('.irregular-writing-modal__level')?.textContent).toBe('N5');
    expect(screen.getByText('Nhấn vào từng chữ để xem lại nét viết.')).toBeTruthy();
    expect(screen.getByText(/← → đổi từ · phím cách nghe · Esc đóng/)).toBeTruthy();
    expect(speech.playAudio).toHaveBeenLastCalledWith('はたち', 'ja-JP');

    fireEvent.click(screen.getByRole('button', { name: 'Từ sau' }));
    expect(screen.getByRole('dialog', { name: 'Cách viết 今日' })).toBeTruthy();
    expect(screen.getByTestId('stroke-order').textContent).toBe('今日');
    expect(speech.playAudio).toHaveBeenLastCalledWith('きょう', 'ja-JP');

    fireEvent.click(screen.getByRole('button', { name: 'Từ trước' }));
    expect(screen.getByRole('dialog', { name: 'Cách viết 二十歳' })).toBeTruthy();
    expect(speech.playAudio).toHaveBeenLastCalledWith('はたち', 'ja-JP');

    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(screen.getByRole('dialog', { name: 'Cách viết 今日' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'ArrowLeft' });
    expect(screen.getByRole('dialog', { name: 'Cách viết 二十歳' })).toBeTruthy();

    fireEvent.keyDown(document, { key: ' ' });
    expect(speech.playAudio).toHaveBeenLastCalledWith('はたち', 'ja-JP');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Cách viết 二十歳' })).toBeNull();
  });

  it('báo lỗi và cho thử lại khi không tải được CSDL', () => {
    const refetch = vi.fn();
    hooks.useIrregularReadingsQuery.mockReturnValue({
      data: [],
      isLoading: false,
      isError: true,
      refetch,
    });

    render(<IrregularReadingsView />);
    expect(screen.getByText('Không tải được từ vựng từ CSDL.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(refetch).toHaveBeenCalled();
  });
});
