import { conjugateVerb } from './conjugate';
import { splitKanaIntoMora } from './kana';
import { kanaToRomaji } from './kanaToRomaji';
import { hasKanji, toFurigana, type FuriganaSegment } from './toFurigana';

export type VocabAnalysisTokenMeta = {
  surface: string;
  kind: 'particle' | 'common' | 'greeting';
  reading: string | null;
  romaji: string | null;
  gloss: string;
  pos: string;
  detail: string;
};

export type ExampleAnalysisPart = {
  surface: string;
  reading?: string;
  romaji?: string;
  /** Romaji tách mora: wa-ta-shi */
  moraRomaji?: string;
  gloss: string;
  pos: string;
  detail: string;
  kind: 'kanji' | 'particle' | 'other';
};

export type ExampleAnalysis = {
  lede: string;
  /** Romaji kiểu typography: Wa-ta-shi wa ga-ku-sei de-su. */
  typedRomaji: string;
  parts: ExampleAnalysisPart[];
  /** Phần dùng cho thẻ Clean Typography (bỏ dấu câu thuần). */
  cards: ExampleAnalysisPart[];
  kanjiChars: string[];
};

function capitalizeRomaji(s: string): string {
  const t = s.trim();
  if (!t) return t;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function particleRomaji(
  surface: string,
  particles: Record<string, VocabAnalysisTokenMeta>,
): string | undefined {
  const clean = surface.replace(/[。！？、．，\s]+/g, '');
  const known = particles[clean];
  if (!known?.reading || !known.romaji) return undefined;
  return known.romaji === kanaToRomaji(known.reading) ? undefined : known.romaji;
}

/**
 * Romaji tách nhịp kiểu typography: わたし → wa-ta-shi, がくせい → ga-ku-sei.
 * Gộp e+i / o+u (せい, こう) thành một khúc cho gần cách viết Hepburn trong ảnh.
 */
export function moraHyphenRomaji(kana: string): string {
  const morae = splitKanaIntoMora(kana);
  if (!morae.length) return kanaToRomaji(kana);
  const parts: string[] = [];
  let doubleNextConsonant = false;
  for (const m of morae) {
    if (m.kind === 'sokuon') {
      doubleNextConsonant = true;
      continue;
    }
    const r = kanaToRomaji(m.text);
    if (!r) continue;
    let rendered = r;
    if (doubleNextConsonant) {
      if (/^[bcdfghjklmnpqrstvwxyz]/.test(r)) {
        rendered = `${r.startsWith('ch') ? 't' : r[0]}${r}`;
      }
      doubleNextConsonant = false;
    }
    const prev = parts[parts.length - 1];
    if (
      prev &&
      ((prev.endsWith('e') && rendered === 'i') ||
        (prev.endsWith('o') && rendered === 'u') ||
        (prev.endsWith('a') && rendered === 'i'))
    ) {
      parts[parts.length - 1] = `${prev}${rendered}`;
    } else {
      parts.push(rendered);
    }
  }
  return parts.join('-');
}

function tokenRomaji(
  surface: string,
  reading: string | undefined,
  kind: ExampleAnalysisPart['kind'],
  metadata: Record<string, VocabAnalysisTokenMeta>,
): string | undefined {
  if (kind === 'particle') {
    const special = particleRomaji(surface, metadata);
    if (special) return special;
  }
  const known = metadata[surface];
  if (known?.romaji) return known.romaji;
  if (!reading) return undefined;
  return kanaToRomaji(reading);
}

function splitKanaRun(text: string, metadata: VocabAnalysisTokenMeta[]): string[] {
  const out: string[] = [];
  const particleKeys = metadata
    .filter((token) => token.kind === 'particle')
    .map((token) => token.surface)
    .sort((a, b) => b.length - a.length);
  const commonKeys = metadata
    .filter((token) => token.kind === 'common')
    .map((token) => token.surface)
    .sort((a, b) => b.length - a.length);
  const greetingKeys = metadata
    .filter((token) => token.kind === 'greeting')
    .map((token) => token.surface)
    .sort((a, b) => b.length - a.length);
  let i = 0;
  while (i < text.length) {
    const key =
      greetingKeys.find((candidate) => text.startsWith(candidate, i)) ||
      particleKeys.find((candidate) => text.startsWith(candidate, i)) ||
      commonKeys.find((candidate) => text.startsWith(candidate, i));

    if (key) {
      out.push(key);
      i += key.length;
      continue;
    }

    const nextMatch = [...greetingKeys, ...particleKeys, ...commonKeys]
      .map((candidate) => text.indexOf(candidate, i + 1))
      .filter((index) => index >= 0)
      .sort((a, b) => a - b)[0];
    if (nextMatch === undefined) {
      out.push(text.slice(i));
      break;
    }
    out.push(text.slice(i, nextMatch));
    i = nextMatch;
  }
  return out.filter(Boolean);
}

function findKnownTeForm(
  surface: string,
  reading: string,
  metadata: VocabAnalysisTokenMeta[],
): VocabAnalysisTokenMeta | undefined {
  const compactReading = reading.replace(/\s+/g, '');
  return metadata.find((token) => {
    if (token.kind !== 'common' || !token.reading) return false;
    const tokenSurface = token.surface.replace(/[\s　]/g, '');
    const kanjiStem = tokenSurface.replace(/[ぁ-んァ-ンー]+$/u, '');
    if (kanjiStem === tokenSurface || !surface.startsWith(kanjiStem)) return false;
    const teForm = conjugateVerb(token.reading, token.surface)?.te;
    return teForm?.replace(/\s+/g, '') === compactReading;
  });
}

function mergeKnownOkuriganaSegments(
  segments: FuriganaSegment[],
  metadata: VocabAnalysisTokenMeta[],
): FuriganaSegment[] {
  const metadataBySurface = Object.fromEntries(metadata.map((token) => [token.surface, token]));
  const merged: FuriganaSegment[] = [];

  for (let i = 0; i < segments.length; i += 1) {
    const [surface, ruby] = segments[i];
    const next = segments[i + 1];
    if (!hasKanji(surface) || !ruby || !next || hasKanji(next[0]) || next[1]) {
      merged.push(segments[i]);
      continue;
    }
    const startsWithParticle = metadata.some(
      (token) => token.kind === 'particle' && next[0].startsWith(token.surface),
    );
    if (startsWithParticle) {
      merged.push(segments[i]);
      continue;
    }

    let suffix = '';
    let match: { suffix: string; token?: VocabAnalysisTokenMeta; reading?: string } | undefined;
    for (const character of next[0]) {
      if (!/^[ぁ-んァ-ンー]$/.test(character)) break;
      suffix += character;
      const token = metadataBySurface[`${surface}${suffix}`];
      const remainder = next[0].slice(suffix.length);
      const inflectedToken = findKnownTeForm(
        surface + suffix,
        `${ruby}${suffix}`,
        metadata,
      );
      const knownWordMatchesReading =
        token?.kind === 'common' &&
        token.reading?.replace(/\s+/g, '') === `${ruby}${suffix}`.replace(/\s+/g, '')
      const wouldConsumeCopula =
        suffix === 'で' && /^(?:です|でした|でしょう|でございます)/u.test(next[0]);
      const isIAdjectiveEnding =
        suffix === 'い' && /^(?:です|だ|でした|だった|で|ね|よ|[。！？、]|$)/u.test(remainder);
      if ((knownWordMatchesReading && !wouldConsumeCopula) || inflectedToken || isIAdjectiveEnding) {
        match = {
          suffix,
          token: knownWordMatchesReading ? token : inflectedToken,
          reading: inflectedToken ? `${ruby}${suffix}` : undefined,
        };
        break;
      }
    }

    if (!match) {
      merged.push(segments[i]);
      continue;
    }

    merged.push([
      surface + match.suffix,
      match.reading || match.token?.reading || ruby + match.suffix,
    ]);
    const remainder = next[0].slice(match.suffix.length);
    if (remainder) merged.push([remainder, next[1]]);
    i += 1;
  }

  return merged;
}

function metaForFloorCounter(
  surface: string,
  metadata: Record<string, VocabAnalysisTokenMeta>,
): Pick<ExampleAnalysisPart, 'gloss' | 'pos' | 'detail'> | undefined {
  const numeral = surface.match(/^([一二三四五六七八九十])階$/u)?.[1];
  const ordinal = numeral
    ? {
        一: 'một',
        二: 'hai',
        三: 'ba',
        四: 'tư',
        五: 'năm',
        六: 'sáu',
        七: 'bảy',
        八: 'tám',
        九: 'chín',
        十: 'mười',
      }[numeral]
    : undefined;
  const template = metadata['－階'];
  if (!ordinal || !template) return undefined;

  const gloss = template.gloss.replace(/tầng\s+thứ\s*[-–－]/iu, `tầng ${ordinal}`);
  return { gloss, pos: template.pos, detail: gloss };
}

function metaForKanji(
  surface: string,
  reading: string | undefined,
  focusKanji: string | null | undefined,
  focusMeaning: string | null | undefined,
  metadata: Record<string, VocabAnalysisTokenMeta>,
): Pick<ExampleAnalysisPart, 'gloss' | 'pos' | 'detail'> {
  const known =
    metadata[surface] ||
    (reading
      ? Object.values(metadata).find(
          (token) =>
            token.kind === 'common' &&
            token.surface.startsWith(surface) &&
            /^[ぁ-んァ-ンー]+$/.test(token.surface.slice(surface.length)) &&
            token.reading?.startsWith(reading),
        )
      : undefined) ||
    (reading ? findKnownTeForm(surface, reading, Object.values(metadata)) : undefined);
  const focusMatchesSurface =
    Boolean(focusKanji) &&
    (surface === focusKanji ||
      surface.includes(focusKanji || '') ||
      (focusKanji || '').includes(surface) ||
      (focusKanji || '').startsWith(surface));
  if (focusMatchesSurface && focusMeaning?.trim()) {
    return {
      gloss: focusMeaning.trim(),
      pos: known?.pos || 'Từ vựng',
      detail: focusMeaning.trim(),
    };
  }
  if (known) {
    return { gloss: known.gloss, pos: known.pos, detail: known.detail };
  }
  const floorCounter = metaForFloorCounter(surface, metadata);
  if (floorCounter) return floorCounter;
  if (reading) {
    return {
      gloss: `Cụm kanji đọc ${reading}.`,
      pos: 'Cụm kanji',
      detail: `Cách đọc: ${reading}`,
    };
  }
  return { gloss: 'Cụm kanji trong câu.', pos: 'Cụm kanji', detail: 'Kanji trong câu ví dụ.' };
}

function metaForToken(
  surface: string,
  metadata: Record<string, VocabAnalysisTokenMeta>,
): Pick<ExampleAnalysisPart, 'gloss' | 'pos' | 'detail'> {
  const trimmed = surface.replace(/[。！？、．，\s]+$/g, '');
  const particle = metadata[trimmed] || metadata[surface];
  if (particle) return particle;
  if (/^[。！？、．，\s]+$/.test(surface)) {
    return {
      gloss: 'Dấu câu ngắt nhịp / kết thúc câu.',
      pos: 'Dấu câu',
      detail: 'Kết thúc câu.',
    };
  }
  const known = metadata[trimmed];
  if (known) return { gloss: known.gloss, pos: known.pos, detail: known.detail };
  return { gloss: 'Thành phần trong câu.', pos: 'Thành phần', detail: surface };
}

function partsFromSegments(
  segments: FuriganaSegment[],
  focusKanji?: string | null,
  focusMeaning?: string | null,
  metadata: VocabAnalysisTokenMeta[] = [],
): ExampleAnalysisPart[] {
  const metadataBySurface = Object.fromEntries(metadata.map((token) => [token.surface, token]));
  const parts: ExampleAnalysisPart[] = [];
  for (const [text, ruby] of mergeKnownOkuriganaSegments(segments, metadata)) {
    if (hasKanji(text)) {
      const reading = ruby || metadataBySurface[text]?.reading || undefined;
      const romaji = reading ? kanaToRomaji(reading) : undefined;
      const meta = metaForKanji(text, reading, focusKanji, focusMeaning, metadataBySurface);
      parts.push({
        surface: text,
        reading,
        romaji,
        moraRomaji: reading ? moraHyphenRomaji(reading) : undefined,
        ...meta,
        kind: 'kanji',
      });
      continue;
    }
    for (const token of splitKanaRun(text, metadata)) {
      const clean = token.replace(/[。！？、．，]+/g, '');
      const isParticle = Boolean(
        metadataBySurface[clean]?.kind === 'particle' ||
          metadataBySurface[token]?.kind === 'particle',
      );
      const kind: ExampleAnalysisPart['kind'] = isParticle ? 'particle' : 'other';
      const reading = /[ぁ-んァ-ンー]/.test(token)
        ? token.replace(/[。！？、．，\s]+/g, '')
        : undefined;
      const romaji = tokenRomaji(token, reading, kind, metadataBySurface);
      const specialParticle = particleRomaji(token, metadataBySurface);
      const known = metadataBySurface[token];
      const moraRomaji =
        known?.kind === 'greeting' && known.romaji
          ? known.romaji
          : specialParticle
            ? specialParticle
            : reading
              ? moraHyphenRomaji(reading)
              : romaji;
      parts.push({
        surface: token,
        reading: reading || undefined,
        romaji,
        moraRomaji,
        ...metaForToken(token, metadataBySurface),
        kind,
      });
    }
  }
  return parts.filter((p) => p.surface.trim().length > 0);
}

function markHonorificSan(parts: ExampleAnalysisPart[]): ExampleAnalysisPart[] {
  return parts.map((part, index) => {
    if (part.surface.replace(/[。！？、．，\s]+/g, '') !== 'さん') return part;

    const previous = parts[index - 1];
    const next = parts[index + 1];
    const followsPerson = Boolean(
      previous &&
        previous.kind !== 'particle' &&
        !/^[。！？、．，\s]+$/.test(previous.surface),
    );
    const endsAsHonorific =
      /[。！？、．，]/.test(part.surface) || !next || next.kind === 'particle';

    if (!followsPerson || !endsAsHonorific) return part;
    return {
      ...part,
      gloss: 'Hậu tố xưng hô (đặt sau tên người để thể hiện sự lịch sự).',
      pos: 'Hậu tố xưng hô',
      detail: 'Honorific suffix used after a name.',
    };
  });
}

function kanjiCharsOf(text: string): string[] {
  return [...new Set([...text].filter((ch) => hasKanji(ch)))];
}

function buildTypedRomaji(parts: ExampleAnalysisPart[]): string {
  const chunks = parts
    .filter((p) => !/^[。！？、．，\s]+$/.test(p.surface))
    .map((p) => p.moraRomaji || p.romaji)
    .filter((r): r is string => Boolean(r?.trim()));
  if (!chunks.length) return '';
  return `${capitalizeRomaji(chunks.join(' '))}.`;
}

/** Khi không ghép được furigana: vẫn tách trợ từ / cụm để có thẻ phân tích. */
function partsFromPlainJa(
  ja: string,
  focusKanji?: string | null,
  focusMeaning?: string | null,
  metadata: VocabAnalysisTokenMeta[] = [],
): ExampleAnalysisPart[] {
  const metadataBySurface = Object.fromEntries(metadata.map((token) => [token.surface, token]));
  const tokens = splitKanaRun(ja, metadata);
  return tokens
    .filter((t) => t.trim().length > 0)
    .map((token) => {
      if (hasKanji(token)) {
        const known = metadataBySurface[token];
        const meta = metaForKanji(token, undefined, focusKanji, focusMeaning, metadataBySurface);
        return {
          surface: token,
          reading: known?.reading || undefined,
          romaji: known?.romaji || undefined,
          moraRomaji: known?.reading ? moraHyphenRomaji(known.reading) : known?.romaji || undefined,
          ...meta,
          kind: 'kanji' as const,
        };
      }
      const clean = token.replace(/[。！？、．，\s]+/g, '');
      const isParticle = Boolean(
        metadataBySurface[clean]?.kind === 'particle' ||
          metadataBySurface[token]?.kind === 'particle',
      );
      const kind: ExampleAnalysisPart['kind'] = isParticle ? 'particle' : 'other';
      const reading = /[ぁ-んァ-ンー]/.test(token)
        ? token.replace(/[。！？、．，\s]+/g, '')
        : undefined;
      const romaji = tokenRomaji(token, reading, kind, metadataBySurface);
      const specialParticle = particleRomaji(token, metadataBySurface);
      const known = metadataBySurface[token];
      return {
        surface: token,
        reading: reading || undefined,
        romaji,
        moraRomaji:
          (known?.kind === 'greeting' ? known.romaji : null) ||
          specialParticle ||
          (reading ? moraHyphenRomaji(reading) : romaji),
        ...metaForToken(token, metadataBySurface),
        kind,
      };
    });
}

/**
 * Xây nội dung phân tích câu ví dụ từ ja + kana (+ nghĩa VI / từ đang học).
 */
export function buildExampleAnalysis(
  ja: string,
  kana: string | null | undefined,
  vi: string | null | undefined,
  focus?: {
    kanji?: string | null;
    meaning?: string | null;
    reading?: string | null;
    romaji?: string | null;
  },
  metadata: VocabAnalysisTokenMeta[] = [],
): ExampleAnalysis {
  const analysisMetadata = [...metadata];
  const focusReading = focus?.reading?.trim();
  const focusSurface =
    focus?.kanji?.trim() && ja.includes(focus.kanji.trim())
      ? focus.kanji.trim()
      : focusReading && ja.includes(focusReading)
        ? focusReading
        : undefined;
  if (
    focusReading &&
    focusSurface &&
    /^[ぁ-んァ-ンー]+$/.test(focusReading) &&
    !analysisMetadata.some((token) => token.surface === focusSurface)
  ) {
    analysisMetadata.push({
      surface: focusSurface,
      kind: 'common',
      reading: focusReading,
      romaji: focus?.romaji?.trim() || kanaToRomaji(focusReading),
      gloss: focus?.meaning?.trim() || 'Từ vựng trong câu.',
      pos: 'Từ vựng',
      detail: focus?.meaning?.trim() || 'Từ vựng trong câu.',
    });
  }
  if (
    focusReading &&
    ja.includes(`${focusReading}は`) &&
    !analysisMetadata.some((token) => token.surface === 'は' && token.kind === 'particle')
  ) {
    analysisMetadata.push({
      surface: 'は',
      kind: 'particle',
      reading: 'は',
      romaji: 'wa',
      gloss: 'Trợ từ chủ đề (wa), đánh dấu chủ đề của câu.',
      pos: 'Trợ từ chủ đề',
      detail: 'Topic marker — đánh dấu chủ đề của câu.',
    });
  }
  const segments = kana?.trim() ? toFurigana(ja, kana.trim()) : null;
  const parts = segments
    ? partsFromSegments(segments, focus?.kanji, focus?.meaning, analysisMetadata)
    : partsFromPlainJa(ja, focus?.kanji, focus?.meaning, analysisMetadata);
  const contextualParts = markHonorificSan(parts);
  const cards = contextualParts.filter((p) => !/^[。！？、．，\s]+$/.test(p.surface));
  const readingLine = kana?.trim().replace(/[\s　]+/g, '') || '';
  const typedRomaji = buildTypedRomaji(contextualParts);
  const romajiPlain = contextualParts
    .map((p) => p.romaji)
    .filter((r): r is string => Boolean(r?.trim()))
    .join(' ');
  const romaji = typedRomaji
    ? typedRomaji.replace(/\.$/, '')
    : romajiPlain
      ? capitalizeRomaji(romajiPlain)
      : readingLine
        ? capitalizeRomaji(kanaToRomaji(readingLine).replace(/[。！？]/g, '').trim())
        : '';
  const viText = vi?.trim() || '';
  const paren =
    romaji && viText ? `${romaji}. — ${viText}` : romaji || viText || readingLine;
  const lede = paren ? `${ja} (${paren})` : ja;

  return {
    lede,
    typedRomaji: typedRomaji || (romaji ? `${romaji}.` : ''),
    parts: contextualParts,
    cards,
    kanjiChars: kanjiCharsOf(ja),
  };
}

export function exampleFuriganaSegments(
  ja: string,
  kana: string | null | undefined,
): FuriganaSegment[] | null {
  if (!kana?.trim()) return null;
  return toFurigana(ja, kana.trim());
}
