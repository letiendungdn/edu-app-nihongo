import { afterEach, describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import VocabMnemonics from './VocabMnemonics';

afterEach(() => {
  window.localStorage.clear();
});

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

  it('ẩn/mở mẹo nhớ và ghi nhớ lựa chọn của người dùng', () => {
    const vocab = {
      mnemonicSound: 'Nghe «gakusei» hao hao «gà-cú-sĩ».',
      mnemonicSimilar: null,
      mnemonicHanViet: null,
    };
    const first = render(<VocabMnemonics vocab={vocab} />);

    expect(screen.getByText('Nghe «gakusei» hao hao «gà-cú-sĩ».')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn mẹo nhớ' }));
    expect(screen.queryByText('Nghe «gakusei» hao hao «gà-cú-sĩ».')).toBeNull();
    expect(window.localStorage.getItem('nihongo-vocab-mnemonics-open')).toBe('0');

    first.unmount();
    render(<VocabMnemonics vocab={vocab} />);
    expect(screen.queryByText('Nghe «gakusei» hao hao «gà-cú-sĩ».')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Mở mẹo nhớ' }));
    expect(screen.getByText('Nghe «gakusei» hao hao «gà-cú-sĩ».')).toBeTruthy();
    expect(window.localStorage.getItem('nihongo-vocab-mnemonics-open')).toBe('1');
  });
});
