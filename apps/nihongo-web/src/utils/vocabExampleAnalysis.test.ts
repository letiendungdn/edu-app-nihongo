import { describe, expect, it } from 'vitest';
import { buildExampleAnalysis, type VocabAnalysisTokenMeta } from './vocabExampleAnalysis';

const ANALYSIS_META: VocabAnalysisTokenMeta[] = [
  {
    surface: 'です',
    kind: 'particle',
    reading: 'です',
    romaji: 'desu',
    gloss: 'Động từ copula thể lịch sự (là / thì).',
    pos: 'Hệ từ / đuôi lịch sự',
    detail: 'Polite copula — is / am / are.',
  },
  {
    surface: 'ます',
    kind: 'particle',
    reading: 'ます',
    romaji: 'masu',
    gloss: 'Hậu tố lịch sự của động từ nhóm I/II.',
    pos: 'Hậu tố lịch sự',
    detail: 'Polite verb ending.',
  },
  {
    surface: 'か',
    kind: 'particle',
    reading: 'か',
    romaji: 'ka',
    gloss: 'Trợ từ nghi vấn đặt cuối câu để tạo câu hỏi.',
    pos: 'Trợ từ nghi vấn',
    detail: 'Sentence-final question particle.',
  },
  {
    surface: 'は',
    kind: 'particle',
    reading: 'は',
    romaji: 'wa',
    gloss: 'Trợ từ chủ đề (wa), đánh dấu phần đang nói đến.',
    pos: 'Trợ từ chủ đề',
    detail: 'Topic marker — đánh dấu chủ đề của câu.',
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
    surface: '私',
    kind: 'common',
    reading: 'わたし',
    romaji: 'watashi',
    gloss: 'Từ đang học: tôi.',
    pos: 'Đại từ',
    detail: 'Tôi (I, me)',
  },
  {
    surface: '学生',
    kind: 'common',
    reading: 'がくせい',
    romaji: 'gakusei',
    gloss: 'Học sinh, sinh viên.',
    pos: 'Danh từ',
    detail: 'Học sinh, sinh viên.',
  },
  {
    surface: '方',
    kind: 'common',
    reading: 'かた',
    romaji: 'kata',
    gloss: 'Vị / người (kính ngữ).',
    pos: 'Danh từ kính ngữ',
    detail: 'Person (polite)',
  },
  {
    surface: '人',
    kind: 'common',
    reading: 'ひと',
    romaji: 'hito',
    gloss: 'Người.',
    pos: 'Danh từ',
    detail: 'Person / people',
  },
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
    surface: 'ねこ',
    kind: 'common',
    reading: 'ねこ',
    romaji: 'neko',
    gloss: 'Mèo.',
    pos: 'Danh từ',
    detail: 'Cat',
  },
  {
    surface: '木村',
    kind: 'common',
    reading: 'きむら',
    romaji: 'kimura',
    gloss: 'Họ Kimura.',
    pos: 'Tên riêng',
    detail: 'Family name: Kimura',
  },
  {
    surface: 'さん',
    kind: 'common',
    reading: 'さん',
    romaji: 'san',
    gloss: 'Số ba.',
    pos: 'Danh từ',
    detail: 'Number three.',
  },
];

function analyze(
  ja: string,
  kana: string,
  vi: string,
  focus?: { kanji?: string | null; meaning?: string | null },
) {
  return buildExampleAnalysis(ja, kana, vi, focus, ANALYSIS_META);
}

describe('buildExampleAnalysis', () => {
  it('tách từ đang học và trợ từ は ngay cả khi metadata chưa tải', () => {
    const analysis = buildExampleAnalysis(
      'あれは銀行です。',
      'あれは ぎんこう です。',
      'Kia là ngân hàng.',
      { kanji: '彼れ', meaning: 'Cái kia.', reading: 'あれ', romaji: 'are' },
    );

    expect(analysis.cards.map((card) => card.surface)).toEqual([
      'あれ',
      'は',
      '銀行',
      'です。',
    ]);
    expect(analysis.cards.find((card) => card.surface === 'あれ')?.romaji).toBe('are');
    expect(analysis.cards.find((card) => card.surface === 'は')?.romaji).toBe('wa');
  });

  it('giữ cụm kana あれ là một thẻ thay vì tách thành あ và れ', () => {
    const analysis = buildExampleAnalysis(
      'あれは銀行です。',
      'あれは ぎんこう です。',
      'Kia là ngân hàng.',
      undefined,
      [
        ...ANALYSIS_META,
        {
          surface: 'は',
          kind: 'particle',
          reading: 'は',
          romaji: 'wa',
          gloss: 'Trợ từ chủ đề.',
          pos: 'Trợ từ',
          detail: 'Topic marker.',
        },
        {
          surface: 'あれ',
          kind: 'common',
          reading: 'あれ',
          romaji: 'are',
          gloss: 'Cái kia.',
          pos: 'Đại từ',
          detail: 'Cái kia.',
        },
      ],
    );

    expect(analysis.cards.map((card) => card.surface)).toEqual(
      expect.arrayContaining(['あれ', 'は']),
    );
    expect(analysis.cards.map((card) => card.surface)).not.toContain('あれは');
    expect(analysis.cards.find((card) => card.surface === 'あれ')?.romaji).toBe('are');
    expect(analysis.cards.find((card) => card.surface === 'は')?.romaji).toBe('wa');
  });

  it('tạo lede + cấu trúc cho 私は学生です。', () => {
    const analysis = analyze(
      '私は学生です。',
      'わたしはがくせいです。',
      'Tôi là học sinh.',
      { kanji: '学生', meaning: 'học sinh' },
    );

    expect(analysis.lede).toContain('私は学生です。');
    expect(analysis.typedRomaji).toMatch(/Wa-ta-shi wa ga-ku-sei de-su/i);
    expect(analysis.lede).toContain('Tôi là học sinh.');
    expect(analysis.kanjiChars).toEqual(expect.arrayContaining(['私', '学', '生']));
    expect(analysis.cards.map((c) => c.surface)).toEqual(['私', 'は', '学生', 'です']);

    const student = analysis.parts.find((p) => p.surface === '学生');
    expect(student?.reading).toBe('がくせい');
    expect(student?.pos).toBe('Danh từ');

    const wa = analysis.parts.find((p) => p.surface === 'は');
    expect(wa?.kind).toBe('particle');
    expect(wa?.romaji).toBe('wa');
    expect(wa?.gloss).toMatch(/chủ đề/i);
  });

  it('nhận diện か là trợ từ nghi vấn và hiển thị cách đọc ka trong 誰ですか。', () => {
    const analysis = buildExampleAnalysis(
      '誰ですか。',
      'だれですか。',
      'Đây là ai?',
      { kanji: '誰', meaning: 'ai', reading: 'だれ', romaji: 'dare' },
      ANALYSIS_META,
    );

    const questionParticle = analysis.parts.find((part) => part.surface === 'か');
    expect(questionParticle).toMatchObject({
      kind: 'particle',
      reading: 'か',
      romaji: 'ka',
      pos: 'Trợ từ nghi vấn',
    });
    expect(questionParticle?.gloss).toContain('câu hỏi');
  });

  it('keeps the geminated consonant in the alternate reading にじゅっさい', () => {
    const analysis = analyze(
      '二十歳になりました。',
      'にじゅっさいに なりました。',
      'Tôi đã tròn 20 tuổi.',
    );

    expect(analysis.typedRomaji).toContain('Ni-ju-ssai');
  });

  it('phân tích được câu có khoảng trắng trong kana CSDL', () => {
    const analysis = analyze(
      'あの方は木村さんです。',
      'あの かたは きむらさん です。',
      'Vị kia là chị Kimura.',
      { kanji: '方', meaning: 'người kia (kính ngữ)' },
    );

    expect(analysis.cards.map((c) => c.surface)).toEqual(
      expect.arrayContaining(['方', 'は', '木村', 'です']),
    );
    expect(analysis.typedRomaji.toLowerCase()).toMatch(/ka-?ta/);
    expect(analysis.typedRomaji.toLowerCase()).toMatch(/ki-?mu-?ra/);
    const kata = analysis.cards.find((c) => c.surface === '方');
    expect(kata?.reading).toBe('かた');
    expect(analysis.cards.length).toBeGreaterThanOrEqual(4);
  });

  it('xem さん sau tên là hậu tố xưng hô thay vì số ba', () => {
    const analysis = analyze(
      'あの方は木村さんです。',
      'あの かたは きむらさん です。',
      'Vị kia là chị Kimura.',
    );
    const san = analysis.cards.find((part) => part.surface === 'さん');

    expect(san).toMatchObject({
      gloss: 'Hậu tố xưng hô (đặt sau tên người để thể hiện sự lịch sự).',
      pos: 'Hậu tố xưng hô',
    });
  });

  it('giữ さん là số ba khi nó đứng trong cách đọc của số đếm', () => {
    const analysis = analyze(
      '今日はさん番です。',
      'きょうはさんばんです。',
      'Hôm nay là số ba.',
    );
    const san = analysis.cards.find((part) => part.surface === 'さん');

    expect(san).toMatchObject({
      gloss: 'Số ba.',
      pos: 'Danh từ',
    });
  });

  it('không coi は trong lời chào おはようございます là trợ từ chủ đề', () => {
    const analysis = analyze(
      '皆さん、おはようございます。',
      'みなさん、おはようございます。',
      'Chào buổi sáng mọi người.',
    );

    expect(analysis.cards.map((c) => c.surface)).not.toContain('は');
    expect(analysis.cards.map((c) => c.surface)).toContain('おはようございます');
    const greeting = analysis.cards.find((c) => c.surface === 'おはようございます');
    expect(greeting?.pos).toBe('Câu chào');
    expect(greeting?.romaji).toBe('ohayou gozaimasu');
    expect(analysis.typedRomaji).toContain('ohayou gozaimasu');
  });

  it('dùng nghĩa tiếng Việt cho từng kanji và ưu tiên nghĩa của từ đang học', () => {
    const analysis = analyze(
      '人は誰ですか。',
      'ひとはだれですか。',
      'Người đó là ai?',
      { kanji: '人', meaning: 'người' },
    );

    expect(analysis.cards.find((part) => part.surface === '人')?.gloss).toBe('người');
    expect(analysis.cards.find((part) => part.surface === '人')?.detail).toBe('người');
    expect(analysis.cards.find((part) => part.surface === '誰')?.reading).toBe('だれ');
    expect(analysis.cards.find((part) => part.surface === '誰')?.gloss).toBe('Ai? Người nào?');
  });

  it('dùng mẫu từ vựng －階 để hiển thị nghĩa của 三階', () => {
    const analysis = buildExampleAnalysis(
      '教室は三階です。',
      'きょうしつは さんがい です。',
      'Lớp học ở tầng ba.',
      { kanji: '教室', meaning: 'lớp học', reading: 'きょうしつ', romaji: 'kyoushitsu' },
      [
        ...ANALYSIS_META,
        {
          surface: '－階',
          kind: 'common',
          reading: '－かい',
          romaji: '-kai',
          gloss: 'tầng thứ –',
          pos: 'hậu tố',
          detail: 'tầng thứ –',
        },
      ],
    );

    expect(analysis.cards.find((part) => part.surface === '三階')).toMatchObject({
      reading: 'さんがい',
      gloss: 'tầng ba',
      pos: 'hậu tố',
    });
  });

  it('dùng nghĩa và cách đọc từ dữ liệu từ vựng cho từ kana-only và câu thiếu kana', () => {
    const kanaOnly = analyze('ねこです。', '', 'Là mèo.');
    const cat = kanaOnly.cards.find((part) => part.surface === 'ねこ');
    expect(cat?.gloss).toBe('Mèo.');
    expect(cat?.reading).toBe('ねこ');

    const kanjiOnly = analyze('誰', '', 'Ai?', { kanji: null, meaning: null });
    const who = kanjiOnly.cards.find((part) => part.surface === '誰');
    expect(who?.gloss).toBe('Ai? Người nào?');
    expect(who?.reading).toBe('だれ');
  });

  it('ghép okurigana vào từ kanji đã biết thay vì nhận nhầm thành từ kana riêng', () => {
    const analysis = buildExampleAnalysis(
      'この本は面白いです。',
      'このほんはおもしろいです。',
      'Quyển sách này thú vị.',
      { kanji: '本', meaning: 'sách' },
      [
        ...ANALYSIS_META,
        {
          surface: 'い',
          kind: 'common',
          reading: 'い',
          romaji: 'i',
          gloss: 'dạ dày',
          pos: 'Danh từ',
          detail: 'dạ dày',
        },
        {
          surface: '面白い',
          kind: 'common',
          reading: 'おもしろい',
          romaji: 'omoshiroi',
          gloss: 'thú vị',
          pos: 'Tính từ i',
          detail: 'thú vị',
        },
      ],
    );

    const interesting = analysis.cards.find((part) => part.surface === '面白い');
    expect(interesting).toMatchObject({
      reading: 'おもしろい',
      romaji: 'omoshiroi',
      gloss: 'thú vị',
      pos: 'Tính từ i',
    });
    expect(analysis.cards.some((part) => part.surface === 'い')).toBe(false);
  });

  it('không ghép trợ động từ です vào từ 何で trong câu 何ですか', () => {
    const analysis = buildExampleAnalysis(
      '何ですか。',
      'なんですか。',
      'Là gì?',
      undefined,
      [
        {
          surface: '何',
          kind: 'common',
          reading: 'なん',
          romaji: 'nan',
          gloss: 'Cái gì?',
          pos: 'Đại từ nghi vấn',
          detail: 'Cái gì?',
        },
        {
          surface: '何で',
          kind: 'common',
          reading: 'なんで',
          romaji: 'nande',
          gloss: 'Bằng cách nào?',
          pos: 'Từ nghi vấn',
          detail: 'Bằng cách nào?',
        },
        {
          surface: 'か',
          kind: 'common',
          reading: 'か',
          romaji: 'ka',
          gloss: 'Con muỗi.',
          pos: 'Danh từ',
          detail: 'Con muỗi.',
        },
      ],
    );

    expect(analysis.cards.map((part) => part.surface)).toEqual(['何', 'です', 'か']);
    expect(analysis.cards.find((part) => part.surface === '何')?.reading).toBe('なん');
  });

  it('ghép động từ thể て với từ điển gốc thay vì tách nhầm okurigana thành từ riêng', () => {
    const analysis = buildExampleAnalysis(
      '鉛筆で名前を書いてください。',
      'えんぴつでなまえをかいてください。',
      'Hãy viết tên bằng bút chì.',
      undefined,
      [
        {
          surface: '書きます',
          kind: 'common',
          reading: 'かきます',
          romaji: 'kakimasu',
          gloss: 'viết, vẽ',
          pos: 'động từ nhóm 1',
          detail: 'viết, vẽ',
        },
        {
          surface: 'い',
          kind: 'common',
          reading: 'い',
          romaji: 'i',
          gloss: 'dạ dày',
          pos: 'danh từ',
          detail: 'dạ dày',
        },
        {
          surface: 'て',
          kind: 'common',
          reading: 'て',
          romaji: 'te',
          gloss: 'tay',
          pos: 'danh từ',
          detail: 'tay',
        },
        {
          surface: 'ください',
          kind: 'common',
          reading: 'ください',
          romaji: 'kudasai',
          gloss: 'xin hãy cho, làm ơn',
          pos: 'cách nói lịch sự',
          detail: 'xin hãy cho, làm ơn',
        },
      ],
    );

    expect(analysis.cards.map((part) => part.surface)).toContain('書いて');
    expect(analysis.cards.map((part) => part.surface)).not.toContain('い');
    expect(analysis.cards.map((part) => part.surface)).not.toContain('て');
    expect(analysis.cards.find((part) => part.surface === '書いて')).toMatchObject({
      reading: 'かいて',
      gloss: 'viết, vẽ',
      pos: 'động từ nhóm 1',
    });
  });

  it('vẫn ghép từ đang học khi metadata từ điển chưa tải được', () => {
    const analysis = buildExampleAnalysis(
      'この本は面白いです。',
      'このほんはおもしろいです。',
      'Quyển sách này thú vị.',
      { kanji: '面白い', meaning: 'thú vị', reading: 'おもしろい', romaji: 'omoshiroi' },
    );

    expect(analysis.cards.map((part) => part.surface)).toContain('面白い');
    expect(analysis.cards.map((part) => part.surface)).not.toContain('い');
    expect(analysis.cards.find((part) => part.surface === '面白い')).toMatchObject({
      reading: 'おもしろい',
      romaji: 'omoshiroi',
      gloss: 'thú vị',
    });
  });

  it('ghép 面白い trong câu ví dụ kể cả khi chỉ có metadata nhầm cho い', () => {
    const analysis = buildExampleAnalysis(
      'この本は面白いです。',
      'このほんはおもしろいです。',
      'Quyển sách này thú vị.',
      { kanji: 'この～', meaning: '~ này' },
      [
        {
          surface: 'い',
          kind: 'common',
          reading: 'い',
          romaji: 'i',
          gloss: 'dạ dày',
          pos: 'Danh từ',
          detail: 'dạ dày',
        },
      ],
    );

    expect(analysis.cards.map((part) => part.surface)).toContain('面白い');
    expect(analysis.cards.map((part) => part.surface)).not.toContain('い');
    expect(analysis.cards.find((part) => part.surface === '面白い')).toMatchObject({
      reading: 'おもしろい',
      romaji: 'omoshiroi',
    });
    expect(analysis.cards.find((part) => part.surface === '面白い')?.gloss).not.toBe('dạ dày');
  });
});
