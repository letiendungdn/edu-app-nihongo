export type GrammarMatchInput = {
  id: number;
  pattern: string;
  meaning: string;
  lessonNumber?: number;
};

export type GrammarExampleMatch = GrammarMatchInput & {
  skeleton: string;
};

export type GrammarAnalysisToken = {
  surface: string;
  pos: string;
};

/**
 * Rút khung chữ Nhật từ mẫu (bỏ N1/N2/S/～), bung dạng （では） thành vài biến thể.
 * Ví dụ: "N1 は N2 です" → ["はです"]; "じゃ（では）ありません" → ["じゃありません","ではあります"…]
 */
export function patternSkeletons(pattern: string): string[] {
  const base = pattern
    .replace(/N\d*\s*[（(][^）)]*[）)]/gi, '')
    .replace(/N\d*/gi, '')
    .replace(/(^|[^A-Za-z])S(?=[^A-Za-z]|$)/g, '$1')
    .replace(/[〜～＋+\s　]/g, '')
    .trim();
  if (!base) return [];

  // じゃ（では）ありません → じゃありません | ではありません (giữ phần đứng trước, vd. は)
  const paren = base.match(/^(.*?)([\u3040-\u30FFー]+)（([^）]+)）(.*)$/);
  if (paren) {
    const [, prefix, primary, alt, suffix] = paren;
    return [`${prefix}${primary}${suffix}`, `${prefix}${alt}${suffix}`]
      .map((s) => s.replace(/[（）()]/g, ''))
      .filter(Boolean);
  }
  const slashAlternatives = base.split(/[／/]/);
  if (slashAlternatives.length > 1) {
    const first = slashAlternatives[0];
    const verb = first.match(/(行きます|来ます|帰ります)$/)?.[0];
    if (verb) {
      const prefix = first.slice(0, -verb.length);
      return [verb, ...slashAlternatives.slice(1)]
        .map((alternative) => `${prefix}${alternative}`)
        .map((s) => s.replace(/[（）()]/g, ''))
        .filter(Boolean);
    }
    return slashAlternatives.map((s) => s.replace(/[（）()]/g, '')).filter(Boolean);
  }
  return [base.replace(/[（）()]/g, '')].filter(Boolean);
}

/** Skeleton xuất hiện trong câu theo đúng thứ tự ký tự (cho phép chen chữ khác). */
export function skeletonInSentence(skeleton: string, ja: string): boolean {
  if (!skeleton) return false;
  const hay = ja.replace(/[\s　]/g, '');
  // Tránh khớp giả: の trong あの／この… không phải mẫu N1 の N2
  if (skeleton === 'の') {
    return /[\u4E00-\u9FFFァ-ヶー0-9]の[\u4E00-\u9FFFァ-ヶぁ-ん]/.test(hay);
  }
  // か nghi vấn: ưu tiên cuối câu
  if (skeleton === 'か') {
    return /か[。．？?\s]*$/.test(hay) || /ですか/.test(hay);
  }
  let idx = 0;
  for (const ch of skeleton) {
    const at = hay.indexOf(ch, idx);
    if (at < 0) return false;
    idx = at + 1;
  }
  return true;
}

function isNounCopulaPattern(pattern: string): boolean {
  const compact = pattern.replace(/[\s　]/g, '');
  return /^N\d*はN\d*です$/i.test(compact);
}

function hasIAdjectivePredicate(ja: string, metadata: GrammarAnalysisToken[]): boolean {
  const hay = ja.replace(/[\s　]/g, '');
  const desuIndex = hay.indexOf('です');
  if (desuIndex < 0) return false;
  const topicIndex = hay.lastIndexOf('は', desuIndex);
  if (topicIndex < 0) return false;
  const predicate = hay.slice(topicIndex + 1, desuIndex);
  return metadata.some((token) => {
    const pos = token.pos.toLocaleLowerCase();
    const isIAdjective =
      pos.includes('tính từ i') || pos.includes('i-adjective') || pos.includes('い形容詞');
    return isIAdjective && predicate.endsWith(token.surface);
  });
}

function grammarMatchesExample(
  ja: string,
  pattern: string,
  metadata: GrammarAnalysisToken[],
): string | undefined {
  const hay = ja.replace(/[\s　]/g, '');
  const cleanHay = hay.replace(/[。．！？?！]+$/u, '');
  const compactPattern = pattern.replace(/[\s　]/g, '');
  const suffix = compactPattern.match(/^[～〜~](.+)$/)?.[1];
  if (suffix) return hay.includes(suffix) ? suffix : undefined;

  // Mẫu động từ thể lịch sự không có một động từ cụ thể trong pattern.
  if (compactPattern.startsWith('V')) {
    const endings = compactPattern
      .split('／')
      .flatMap((part) => part.split('/'))
      .map((part) => part.replace(/^V/u, '').trim())
      .filter((part) => /^(?:ます|ません|ました|ませんでした)/u.test(part));
    if (endings.length) {
      const matched = endings.find((ending) => cleanHay.endsWith(ending));
      if (matched) return matched;
    }
  }

  // N（thời gian）に V: cần thời điểm có に và vị ngữ động từ, không so toàn bộ bằng N/V.
  if (/^N[（(].*[）)]にV$/u.test(compactPattern)) {
    const hasTimeMarker = hay.includes('に');
    const hasPoliteVerb = /(?:ます|ません|ました|ませんでした|られる|られます|できます|できます|します|そうです)/u.test(cleanHay);
    if (hasTimeMarker && hasPoliteVerb) return 'にV';
  }

  // 今 ～時～分です: ～ giờ ～ phút.
  if (/^今.*時.*分?です$/u.test(compactPattern) && hay.includes('今') && hay.includes('時')) {
    if (/です[。．！!?？]*$/u.test(hay)) return '時です';
  }

  if (isNounCopulaPattern(pattern) && hasIAdjectivePredicate(ja, metadata)) return undefined;
  return patternSkeletons(pattern).find((skeleton) => skeletonInSentence(skeleton, ja));
}

/** Câu ví dụ có dùng mẫu ngữ pháp này không. */
export function exampleMatchesGrammar(
  ja: string,
  pattern: string,
  metadata: GrammarAnalysisToken[] = [],
): boolean {
  return Boolean(grammarMatchesExample(ja, pattern, metadata));
}

/** Các mẫu ngữ pháp của bài khớp câu ví dụ — mẫu dài / cụ thể hơn đứng trước. */
export function matchGrammarsInExample(
  ja: string,
  grammars: GrammarMatchInput[],
  metadata: GrammarAnalysisToken[] = [],
): GrammarExampleMatch[] {
  if (!ja.trim() || !grammars.length) return [];
  const hits: GrammarExampleMatch[] = [];
  for (const g of grammars) {
    const hit = grammarMatchesExample(ja, g.pattern, metadata);
    if (!hit) continue;
    hits.push({ ...g, skeleton: hit });
  }
  hits.sort((a, b) => b.skeleton.length - a.skeleton.length || a.id - b.id);
  // Tránh trùng id
  const seen = new Set<number>();
  return hits.filter((h) => {
    if (seen.has(h.id)) return false;
    seen.add(h.id);
    return true;
  });
}

export function grammarLessonHref(lessonNumber: number, grammarId?: number): string {
  const base = `/grammar?lesson=${lessonNumber}`;
  return grammarId != null ? `${base}&g=${grammarId}` : base;
}
