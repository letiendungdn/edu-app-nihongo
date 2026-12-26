import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import VocabMnemonics from './VocabMnemonics';

describe('VocabMnemonics', () => {
  it('hiện đủ 3 mẹo nhớ với nhãn tương ứng', () => {
    render(
      <VocabMnemonics
        vocab={{
          mnemonicSound: 'Nghe «gakusei» hao hao «gà-cú-sĩ».',
          mnemonicSimilar: 'Cùng chữ «学» với 学校.',
          mnemonicHanViet: 'Âm Hán Việt «HỌC SINH».',
        }}
      />,
    );
    expect(screen.getByRole('region', { name: 'Mẹo nhớ từ vựng' })).toBeTruthy();
    expect(screen.getByText('Âm thanh')).toBeTruthy();
    expect(screen.getByText('Từ giống nhau')).toBeTruthy();
    expect(screen.getByText('Hán Việt')).toBeTruthy();
    expect(screen.getByText('Nghe «gakusei» hao hao «gà-cú-sĩ».')).toBeTruthy();
    expect(screen.getByText('Cùng chữ «学» với 学校.')).toBeTruthy();
    expect(screen.getByText('Âm Hán Việt «HỌC SINH».')).toBeTruthy();
  });

  it('chỉ vẽ mẹo có nội dung và bỏ qua chuỗi trắng', () => {
    render(
      <VocabMnemonics
        vocab={{
          mnemonicSound: '   ',
          mnemonicSimilar: null,
          mnemonicHanViet: 'Âm Hán Việt «HỌC SINH».',
        }}
      />,
    );
    expect(screen.queryByText('Âm thanh')).toBeNull();
    expect(screen.queryByText('Từ giống nhau')).toBeNull();
    expect(screen.getByText('Hán Việt')).toBeTruthy();
  });

  it('trống hết thì không vẽ gì', () => {
    const { container } = render(
      <VocabMnemonics vocab={{ mnemonicSound: null, mnemonicSimilar: '', mnemonicHanViet: undefined }} />,
    );
    expect(container.innerHTML).toBe('');
  });
});
