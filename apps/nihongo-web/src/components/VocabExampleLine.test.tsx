import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import VocabExampleLine from './VocabExampleLine';

vi.mock('./KanjiStructureButton', () => ({ default: () => null }));
vi.mock('./VocabPicture', () => ({ default: () => null }));
vi.mock('./StrokeOrder', () => ({
  default: ({ text }: { text: string }) => <div data-testid="stroke-order">{text}</div>,
}));
vi.mock('../api/hooks/use-vocab', () => ({
  useVocabAnalysisMeta: () => ({
    data: [
      {
        surface: '誰',
        kind: 'common',
        reading: 'だれ',
        romaji: 'dare',
        gloss: 'Ai? Người nào?',
        pos: 'Đại từ nghi vấn',
        detail: 'Ai? Người nào?',
      },
      {
        surface: 'おはようございます',
        kind: 'greeting',
        reading: 'おはようございます',
        romaji: 'ohayou gozaimasu',
        gloss: 'Lời chào buổi sáng lịch sự.',
        pos: 'Câu chào',
        detail: 'Good morning.',
      },
      {
        surface: 'へ',
        kind: 'particle',
        reading: 'へ',
        romaji: 'e',
        gloss: 'Trợ từ chỉ hướng đi.',
        pos: 'Trợ từ hướng',
        detail: 'Direction marker (e).',
      },
      {
        surface: 'は',
        kind: 'particle',
        reading: 'は',
        romaji: 'wa',
        gloss: 'Trợ từ chủ đề.',
        pos: 'Trợ từ chủ đề',
        detail: 'Topic marker.',
      },
    ],
  }),
}));
vi.mock('../api/hooks/use-grammar', () => ({
  useGrammarSearch: () => ({
    data: [
      {
        id: 7647,
        pattern: 'N（địa điểm）へ 行きます／来ます／帰ります',
        meaning: 'đi / đến / về N',
        lessonId: 5,
      },
    ],
  }),
}));

describe('VocabExampleLine pronunciation cards', () => {
  it('links a へ grammar match to its actual lesson and grammar card', () => {
    const onSpeakJa = vi.fn();
    render(
      <VocabExampleLine
        example={{
          ja: '大学へ行きます。',
          kana: 'だいがくへいきます。',
          vi: 'Tôi đi đến trường đại học.',
          en: '',
          speak: 'だいがくへいきます。',
        }}
        lessonNumber={1}
        grammarLessonNumberById={{ 5: 5 }}
        onSpeakJa={onSpeakJa}
        onSpeakVi={vi.fn()}
        onSpeakBoth={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('button', { name: 'Ghi âm và chấm câu: 大学へ行きます。' }),
    ).toBeInTheDocument();
    expect(
      screen
        .getByRole('link', {
          name: 'N（địa điểm）へ 行きます／来ます／帰ります đi / đến / về N',
        })
        .getAttribute('href'),
    ).toBe('/grammar?lesson=5&g=7647');
    expect(screen.getByRole('link', { name: 'Bài 5 →' }).getAttribute('href')).toBe(
      '/grammar?lesson=5&g=7647',
    );

    const heCard = [...document.querySelectorAll('.vocab-example__word')].find(
      (item) => item.querySelector('.vocab-example__word-ja')?.textContent === 'へ',
    );
    expect(
      heCard?.querySelector('.vocab-example__word-reading')?.textContent,
    ).toContain('he; khi là trợ từ đọc là e');
    expect(
      heCard?.querySelector('a.vocab-example__word-action')?.getAttribute('href'),
    ).toBe('/grammar?lesson=5&g=7647');

    fireEvent.click(screen.getByRole('button', { name: 'Nghe phát âm trợ từ へ: e' }));
    expect(onSpeakJa).toHaveBeenCalledWith(expect.anything(), 'え');

    fireEvent.click(screen.getByRole('button', { name: 'Nghe tiếng Nhật: 大学へ行きます。' }));
    expect(onSpeakJa).toHaveBeenLastCalledWith(expect.anything(), 'だいがくえ、いきます');
  });

  it('pauses between the へ particle and a following い so TTS keeps both sounds', () => {
    const onSpeakBoth = vi.fn();
    render(
      <VocabExampleLine
        example={{
          ja: '病院へ行きます。',
          kana: 'びょういんへいきます。',
          vi: 'Tôi đi đến bệnh viện.',
          en: '',
          speak: 'びょういんへいきます。',
        }}
        onSpeakJa={vi.fn()}
        onSpeakVi={vi.fn()}
        onSpeakBoth={onSpeakBoth}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Nghe ví dụ (Nhật rồi Việt)' }));

    expect(onSpeakBoth).toHaveBeenCalledWith(
      expect.anything(),
      'びょういんえ、いきます',
      'Tôi đi đến bệnh viện.',
    );
  });

  it('separates the は particle from はたち so speech reads it as one wa and hatachi', () => {
    const onSpeakJa = vi.fn();
    const onSpeakBoth = vi.fn();
    render(
      <VocabExampleLine
        example={{
          ja: '私は二十歳です。',
          kana: 'わたしは はたち です。',
          vi: 'Tôi hai mươi tuổi.',
          en: '',
          speak: 'わたしは はたち です',
        }}
        onSpeakJa={onSpeakJa}
        onSpeakVi={vi.fn()}
        onSpeakBoth={onSpeakBoth}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Nghe tiếng Nhật: 私は二十歳です。' }));
    expect(onSpeakJa).toHaveBeenCalledWith(expect.anything(), 'わたしわ、はたちです');

    fireEvent.click(screen.getByRole('button', { name: 'Nghe ví dụ (Nhật rồi Việt)' }));
    expect(onSpeakBoth).toHaveBeenCalledWith(
      expect.anything(),
      'わたしわ、はたちです',
      'Tôi hai mươi tuổi.',
    );
  });

  it('keeps にじゅっさい as kana for the alternate 二十歳 reading', () => {
    const onSpeakJa = vi.fn();
    render(
      <VocabExampleLine
        example={{
          ja: '二十歳になりました。',
          kana: 'にじゅっさいに なりました。',
          vi: 'Tôi đã tròn 20 tuổi.',
          en: '',
          speak: 'にじゅっさいに なりました。',
        }}
        onSpeakJa={onSpeakJa}
        onSpeakVi={vi.fn()}
        onSpeakBoth={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Nghe tiếng Nhật: 二十歳になりました。' }),
    );
    expect(onSpeakJa).toHaveBeenCalledWith(expect.anything(), 'にじゅっさいになりました');
  });

  it('renders the Vietnamese gloss for greetings, not the English detail', () => {
    render(
      <VocabExampleLine
        example={{
          ja: 'おはようございます。',
          kana: 'おはようございます。',
          vi: 'Chào buổi sáng.',
          en: '',
          speak: 'おはようございます。',
        }}
        onSpeakJa={vi.fn()}
        onSpeakVi={vi.fn()}
        onSpeakBoth={vi.fn()}
      />,
    );

    expect(screen.getByText('Lời chào buổi sáng lịch sự.')).toBeTruthy();
    expect(screen.queryByText('Good morning.')).toBeNull();
  });

  it('shows Vietnamese card meanings instead of English metadata details', () => {
    const { container } = render(
      <VocabExampleLine
        example={{
          ja: '人は誰ですか。',
          kana: 'ひとはだれですか。',
          vi: 'Người đó là ai?',
          en: '',
          speak: '人は誰ですか。',
        }}
        focusKanji="人"
        focusMeaning="người"
        onSpeakJa={vi.fn()}
        onSpeakVi={vi.fn()}
        onSpeakBoth={vi.fn()}
      />,
    );

    expect(screen.getByText('người')).toBeTruthy();
    expect(screen.getByText('Ai? Người nào?')).toBeTruthy();
    const whoCard = [...container.querySelectorAll('.vocab-example__word')].find(
      (item) => item.querySelector('.vocab-example__word-ja')?.textContent === '誰',
    );
    expect(
      whoCard?.querySelector('.vocab-example__word-reading')?.textContent,
    ).toContain('だれ');
    expect(screen.queryByText('Person / people')).toBeNull();
  });

  it('speaks the reading from the analysis card speaker button', () => {
    const onSpeakJa = vi.fn();
    render(
      <VocabExampleLine
        example={{
          ja: '私は学生です。',
          kana: 'わたしはがくせいです。',
          vi: 'Tôi là học sinh.',
          en: '',
          speak: '私は学生です。',
        }}
        onSpeakJa={onSpeakJa}
        onSpeakVi={vi.fn()}
        onSpeakBoth={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Nghe phát âm: わたし' }));

    expect(onSpeakJa).toHaveBeenCalledWith(expect.anything(), 'わたし');
  });

  it('speaks the reading when clicking the Japanese word itself', () => {
    const onSpeakJa = vi.fn();
    render(
      <VocabExampleLine
        example={{
          ja: '人は誰ですか。',
          kana: 'ひとはだれですか。',
          vi: 'Người đó là ai?',
          en: '',
          speak: 'ひとはだれですか。',
        }}
        onSpeakJa={onSpeakJa}
        onSpeakVi={vi.fn()}
        onSpeakBoth={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Nghe cách đọc 誰: だれ' }));

    expect(onSpeakJa).toHaveBeenCalledWith(expect.anything(), 'だれ');
  });

  it('adds a pronunciation assessment microphone to each word using its written form', () => {
    const { container } = render(
      <VocabExampleLine
        example={{
          ja: '私は学生です。',
          kana: 'わたしはがくせいです。',
          vi: 'Tôi là học sinh.',
          en: '',
          speak: 'わたしはがくせいです。',
        }}
        onSpeakJa={vi.fn()}
        onSpeakVi={vi.fn()}
        onSpeakBoth={vi.fn()}
      />,
    );

    const wordCards = [...container.querySelectorAll('.vocab-example__word')];
    expect(wordCards.length).toBeGreaterThan(1);
    for (const card of wordCards) {
      expect(card.querySelector('button[aria-label^="Ghi âm và chấm phát âm"]')).not.toBeNull();
    }
    expect(
      screen.getByRole('button', { name: 'Ghi âm và chấm phát âm 私' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Ghi âm và chấm phát âm は' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Ghi âm và chấm phát âm 学生' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Ghi âm và chấm phát âm です' }),
    ).toBeInTheDocument();
  });

  it('opens and closes stroke order from the writing button', () => {
    render(
      <VocabExampleLine
        example={{
          ja: '私は学生です。',
          kana: 'わたしはがくせいです。',
          vi: 'Tôi là học sinh.',
          en: '',
          speak: '私は学生です。',
        }}
        onSpeakJa={vi.fn()}
        onSpeakVi={vi.fn()}
        onSpeakBoth={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Xem cách viết 私' }));
    expect(screen.getByTestId('stroke-order').textContent).toBe('私');

    fireEvent.click(screen.getByRole('button', { name: 'Ẩn cách viết' }));
    expect(screen.queryByTestId('stroke-order')).toBeNull();
  });

  it('speaks the full Japanese example from the speaker button', () => {
    const onSpeakJa = vi.fn();
    render(
      <VocabExampleLine
        example={{
          ja: '私は学生です。',
          kana: 'わたしはがくせいです。',
          vi: 'Tôi là học sinh.',
          en: '',
          speak: 'わたしはがくせいです。',
        }}
        onSpeakJa={onSpeakJa}
        onSpeakVi={vi.fn()}
        onSpeakBoth={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Nghe tiếng Nhật: 私は学生です。' }),
    );

    expect(onSpeakJa).toHaveBeenCalledWith(expect.anything(), 'わたしわがくせいです');
  });

  it('renders the sentence once and keeps no duplicated analysis tabs', () => {
    const { container } = render(
      <VocabExampleLine
        example={{
          ja: '私は学生です。',
          kana: 'わたしはがくせいです。',
          vi: 'Tôi là học sinh.',
          en: '',
          speak: 'わたしはがくせいです。',
        }}
        onSpeakJa={vi.fn()}
        onSpeakVi={vi.fn()}
        onSpeakBoth={vi.fn()}
      />,
    );

    expect(
      screen.getAllByRole('button', { name: 'Nghe tiếng Nhật: 私は学生です。' }),
    ).toHaveLength(1);
    expect(screen.queryByRole('tab')).toBeNull();
    expect(container.querySelectorAll('.vocab-example__word').length).toBeGreaterThan(1);
  });

  it('prints the part of speech once instead of repeating it inside the gloss', () => {
    const { container } = render(
      <VocabExampleLine
        example={{
          ja: '私は学生です。',
          kana: 'わたしはがくせいです。',
          vi: 'Tôi là học sinh.',
          en: '',
          speak: 'わたしはがくせいです。',
        }}
        onSpeakJa={vi.fn()}
        onSpeakVi={vi.fn()}
        onSpeakBoth={vi.fn()}
      />,
    );

    // Nghĩa trùng y với nhãn từ loại → chỉ in một lần (không có chip + câu lặp chữ)
    expect(screen.getAllByText(/Trợ từ chủ đề/)).toHaveLength(1);
    expect(container.querySelector('.vocab-example__word-pos')).toBeNull();
  });
});
