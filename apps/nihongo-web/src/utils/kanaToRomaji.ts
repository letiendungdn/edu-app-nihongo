/** Chuyển kana → romaji (Hepburn đơn giản) cho dòng phân tích câu ví dụ. */

const BASE: Record<string, string> = {
  あ: 'a',
  い: 'i',
  う: 'u',
  え: 'e',
  お: 'o',
  か: 'ka',
  き: 'ki',
  く: 'ku',
  け: 'ke',
  こ: 'ko',
  が: 'ga',
  ぎ: 'gi',
  ぐ: 'gu',
  げ: 'ge',
  ご: 'go',
  さ: 'sa',
  し: 'shi',
  す: 'su',
  せ: 'se',
  そ: 'so',
  ざ: 'za',
  じ: 'ji',
  ず: 'zu',
  ぜ: 'ze',
  ぞ: 'zo',
  た: 'ta',
  ち: 'chi',
  つ: 'tsu',
  て: 'te',
  と: 'to',
  だ: 'da',
  ぢ: 'ji',
  づ: 'zu',
  で: 'de',
  ど: 'do',
  な: 'na',
  に: 'ni',
  ぬ: 'nu',
  ね: 'ne',
  の: 'no',
  は: 'ha',
  ひ: 'hi',
  ふ: 'fu',
  へ: 'he',
  ほ: 'ho',
  ば: 'ba',
  び: 'bi',
  ぶ: 'bu',
  べ: 'be',
  ぼ: 'bo',
  ぱ: 'pa',
  ぴ: 'pi',
  ぷ: 'pu',
  ぺ: 'pe',
  ぽ: 'po',
  ま: 'ma',
  み: 'mi',
  む: 'mu',
  め: 'me',
  も: 'mo',
  や: 'ya',
  ゆ: 'yu',
  よ: 'yo',
  ら: 'ra',
  り: 'ri',
  る: 'ru',
  れ: 're',
  ろ: 'ro',
  わ: 'wa',
  ゐ: 'i',
  ゑ: 'e',
  を: 'o',
  ん: 'n',
  ぁ: 'a',
  ぃ: 'i',
  ぅ: 'u',
  ぇ: 'e',
  ぉ: 'o',
  ゔ: 'vu',
};

const DIGRAPH: Record<string, string> = {
  きゃ: 'kya',
  きゅ: 'kyu',
  きょ: 'kyo',
  ぎゃ: 'gya',
  ぎゅ: 'gyu',
  ぎょ: 'gyo',
  しゃ: 'sha',
  しゅ: 'shu',
  しょ: 'sho',
  しぇ: 'she',
  じゃ: 'ja',
  じゅ: 'ju',
  じょ: 'jo',
  じぇ: 'je',
  ちゃ: 'cha',
  ちゅ: 'chu',
  ちょ: 'cho',
  ちぇ: 'che',
  ぢゃ: 'ja',
  ぢゅ: 'ju',
  ぢょ: 'jo',
  にゃ: 'nya',
  にゅ: 'nyu',
  にょ: 'nyo',
  ひゃ: 'hya',
  ひゅ: 'hyu',
  ひょ: 'hyo',
  びゃ: 'bya',
  びゅ: 'byu',
  びょ: 'byo',
  ぴゃ: 'pya',
  ぴゅ: 'pyu',
  ぴょ: 'pyo',
  みゃ: 'mya',
  みゅ: 'myu',
  みょ: 'myo',
  りゃ: 'rya',
  りゅ: 'ryu',
  りょ: 'ryo',
  ふぁ: 'fa',
  ふぃ: 'fi',
  ふぇ: 'fe',
  ふぉ: 'fo',
  てぃ: 'ti',
  でぃ: 'di',
  とぅ: 'tu',
  どぅ: 'du',
  うぃ: 'wi',
  うぇ: 'we',
  うぉ: 'wo',
  ゔぁ: 'va',
  ゔぃ: 'vi',
  ゔぇ: 've',
  ゔぉ: 'vo',
};

function toHiragana(text: string): string {
  return text.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

function convertKana(input: string, phonetic: boolean): string {
  const s = toHiragana(input.normalize('NFKC'));
  let out = '';
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    const pair = s.slice(i, i + 2);

    if (ch === 'っ') {
      const next = DIGRAPH[s.slice(i + 1, i + 3)] ?? BASE[s[i + 1]] ?? '';
      if (next.startsWith('ch')) out += phonetic ? 't-' : 't';
      else if (next && !/^[aeiou]/.test(next)) out += phonetic ? `${next[0]}-` : next[0];
      i += 1;
      continue;
    }
    if (ch === 'ー') {
      const lastVowel = /[aeiou](?=[^aeiou]*$)/.exec(out)?.[0] ?? '';
      out += lastVowel;
      i += 1;
      continue;
    }
    if (DIGRAPH[pair]) {
      out += DIGRAPH[pair];
      i += 2;
      continue;
    }
    if (ch === 'ん') {
      const next = DIGRAPH[s.slice(i + 1, i + 3)] ?? BASE[s[i + 1]] ?? '';
      if (phonetic && /^[bpm]/.test(next)) out += 'm-';
      else out += /^[aeiouy]/.test(next) ? "n'" : 'n';
      i += 1;
      continue;
    }
    if (BASE[ch] !== undefined) {
      out += BASE[ch];
      i += 1;
      continue;
    }
    out += ch === '　' ? ' ' : ch === '〜' ? '~' : ch;
    i += 1;
  }
  return out;
}

export function kanaToRomaji(input: string): string {
  return convertKana(input, false);
}

/**
 * Romaji gợi ý theo phát âm thực tế:
 * - ん trước b/p/m đọc thành [m] (さんびゃく → sam-byaku, しんぱい → shim-pai)
 * - っ ngắt nhịp trước phụ âm sau (がっこう → gak-kou, いっしょ → is-sho)
 */
export function kanaToPronunciation(input: string): string {
  return convertKana(input, true);
}

function extractReading(input: string | null | undefined): string | null {
  const trimmed = (input ?? '').trim();
  if (!trimmed) return null;
  const forms = trimmed.split('→');
  const reading = forms[forms.length - 1].trim();
  if (!reading || !/^[\u3040-\u309f\u30a0-\u30ffー・\s]+$/.test(reading)) return null;
  return reading;
}

/**
 * Gợi ý đọc gần đúng cho từ có biến âm (ん → [m], っ ngắt nhịp).
 * Trả về null nếu cách đọc thường đã đủ rõ hoặc chuỗi không phải kana đơn thuần.
 */
export function pronunciationHint(input: string | null | undefined): string | null {
  const reading = extractReading(input);
  if (!reading) return null;
  const standard = kanaToRomaji(reading);
  const phonetic = kanaToPronunciation(reading);
  return phonetic !== standard ? phonetic : null;
}

export interface PronunciationReason {
  kind: 'sokuon' | 'nasal-assimilation';
  text: string;
}

/**
 * Giải thích vì sao cách đọc gợi ý khác romaji chuẩn:
 * - っ (sokuon) gấp phụ âm sau và ngắt hơi ngắn: ざっし → zas-shi.
 * - ん trước b/p/m đồng hóa thành [m]: しんぶん → shim-bun.
 */
export function pronunciationReasons(
  input: string | null | undefined,
): PronunciationReason[] {
  const reading = extractReading(input);
  if (!reading) return [];

  const standard = kanaToRomaji(reading);
  const phonetic = kanaToPronunciation(reading);
  if (phonetic === standard) return [];

  const s = toHiragana(reading.normalize('NFKC'));
  const reasons: PronunciationReason[] = [];

  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === 'っ') {
      const nextKana = s[i + 1] ?? '';
      const next = DIGRAPH[s.slice(i + 1, i + 3)] ?? BASE[nextKana] ?? '';
      if (!next || /^[aeiou]/.test(next)) continue;
      const doubled = next.startsWith('ch') ? 't' : next[0];
      const shownNext = DIGRAPH[s.slice(i + 1, i + 3)] ? s.slice(i + 1, i + 3) : nextKana;
      reasons.push({
        kind: 'sokuon',
        text:
          `っ (sokuon) không đọc là “tsu” mà gấp phụ âm “${doubled}” của 「${shownNext}」 ` +
          `và ngắt hơi ngắn, nên ${reading} đọc là ${phonetic} (Hepburn: ${standard}). ` +
          'Trong từ Hán–Nhật, っ thường do âm cuối つ/ち/く/き của chữ trước bị đồng hóa theo phụ âm của chữ sau (促音化).',
      });
      continue;
    }
    if (ch === 'ん') {
      const nextKana = s[i + 1] ?? '';
      const next = DIGRAPH[s.slice(i + 1, i + 3)] ?? BASE[nextKana] ?? '';
      if (/^[bpm]/.test(next)) {
        reasons.push({
          kind: 'nasal-assimilation',
          text:
            `ん đứng trước 「${nextKana}」 (phụ âm ${next[0]}) bị đồng hóa thành âm mũi [m], ` +
            `nên ${reading} nghe như ${phonetic} (Hepburn vẫn viết ${standard}).`,
        });
      }
    }
  }

  return reasons;
}
