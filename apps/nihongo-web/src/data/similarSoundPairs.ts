import type { JlptLevel } from './japaneseSoundChanges';

/**
 * Các cặp từ chỉ khác nhau một nét âm nhỏ (hữu thanh/vô thanh, っ, trường âm, âm ghép)
 * dùng cho trang luyện nghe phân biệt. Nghĩa tiếng Việt đã đối chiếu với bộ từ vựng của app.
 */

export type SimilarSoundCategoryId = 'voicing' | 'handakuon' | 'sokuon' | 'long-vowel' | 'yoon';

export interface SimilarSoundCategoryMeta {
  id: SimilarSoundCategoryId;
  label: string;
  ja: string;
  description: string;
}

export interface SimilarSoundWord {
  kana: string;
  kanji?: string;
  meaning: string;
  level: JlptLevel;
  emoji?: string;
}

export interface SimilarSoundPair {
  id: string;
  category: SimilarSoundCategoryId;
  /** Điểm khác biệt ngắn gọn, ví dụ "t ↔ d", "b ↔ p", "っ". */
  contrast: string;
  /** Giải thích cách nghe/phân biệt cho cặp này. */
  tip: string;
  a: SimilarSoundWord;
  b: SimilarSoundWord;
}

export const SIMILAR_SOUND_CATEGORIES: SimilarSoundCategoryMeta[] = [
  {
    id: 'voicing',
    label: 'Hữu thanh ↔ vô thanh',
    ja: '清濁',
    description: 'k/g, s/z, t/d, h/b: một bên không rung cổ họng, một bên có rung.',
  },
  {
    id: 'handakuon',
    label: 'Bán đục b ↔ p',
    ja: '半濁音',
    description: 'Cặp b/p trong từ thường và cách đếm びゃく / ぴゃく, ぼん / ぽん.',
  },
  {
    id: 'sokuon',
    label: 'Âm ngắt っ',
    ja: '促音',
    description: 'Có っ thì giữ hơi thêm một nhịp trước phụ âm sau; bỏ っ thành từ khác.',
  },
  {
    id: 'long-vowel',
    label: 'Trường âm',
    ja: '長音',
    description: 'Kéo dài nguyên âm thêm một nhịp: おばさん khác おばあさん.',
  },
  {
    id: 'yoon',
    label: 'Âm ghép ゃ/ゅ/ょ',
    ja: '拗音',
    description: 'Kana nhỏ ghép thành một nhịp; kana lớn thường tách thành hai nhịp.',
  },
];

export const SIMILAR_SOUND_CATEGORY_MAP: Record<SimilarSoundCategoryId, SimilarSoundCategoryMeta> =
  SIMILAR_SOUND_CATEGORIES.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<SimilarSoundCategoryId, SimilarSoundCategoryMeta>,
  );

export const SIMILAR_SOUND_PAIRS: SimilarSoundPair[] = [
  // ── Hữu thanh ↔ vô thanh ──
  {
    id: 'tenki-denki',
    category: 'voicing',
    contrast: 't ↔ d',
    tip: 'てんき (tenki) bật t nhẹ không rung; でんき (denki) rung cổ họng ngay từ đầu.',
    a: { kana: 'てんき', kanji: '天気', meaning: 'thời tiết', level: 'N5', emoji: '☀️' },
    b: { kana: 'でんき', kanji: '電気', meaning: 'điện', level: 'N5', emoji: '💡' },
  },
  {
    id: 'nishi-niji',
    category: 'voicing',
    contrast: 'sh ↔ j',
    tip: 'し (shi) không rung, gió nhẹ; じ (ji) rung cổ họng.',
    a: { kana: 'にし', kanji: '西', meaning: 'phía tây', level: 'N5', emoji: '🧭' },
    b: { kana: 'にじ', kanji: '虹', meaning: 'cầu vồng', level: 'N5', emoji: '🌈' },
  },
  {
    id: 'tsuki-tsugi',
    category: 'voicing',
    contrast: 'k ↔ g',
    tip: 'つき (tsuki) có k bật nhẹ; つぎ (tsugi) có g rung cổ họng.',
    a: { kana: 'つき', kanji: '月', meaning: 'mặt trăng', level: 'N5', emoji: '🌙' },
    b: { kana: 'つぎ', kanji: '次', meaning: 'tiếp theo, kế tiếp', level: 'N5', emoji: '➡️' },
  },
  {
    id: 'ashi-aji',
    category: 'voicing',
    contrast: 'sh ↔ j',
    tip: 'あし (ashi) không rung; あじ (aji) rung ở じ.',
    a: { kana: 'あし', kanji: '足', meaning: 'chân', level: 'N5', emoji: '🦶' },
    b: { kana: 'あじ', kanji: '味', meaning: 'vị', level: 'N4', emoji: '👅' },
  },
  {
    id: 'shiken-jiken',
    category: 'voicing',
    contrast: 'sh ↔ j',
    tip: 'しけん (shiken) bắt đầu bằng sh; じけん (jiken) bắt đầu bằng j rung.',
    a: { kana: 'しけん', kanji: '試験', meaning: 'kỳ thi', level: 'N5', emoji: '📝' },
    b: { kana: 'じけん', kanji: '事件', meaning: 'vụ án', level: 'N4', emoji: '🚨' },
  },
  {
    id: 'kaku-kagu',
    category: 'voicing',
    contrast: 'k ↔ g',
    tip: 'かく (kaku) nghe k rõ; かぐ (kagu) chuyển sang g rung ở nhịp cuối.',
    a: { kana: 'かく', kanji: '書く', meaning: 'viết', level: 'N5', emoji: '✍️' },
    b: { kana: 'かぐ', kanji: '家具', meaning: 'đồ nội thất', level: 'N4', emoji: '🪑' },
  },
  {
    id: 'han-ban',
    category: 'voicing',
    contrast: 'h ↔ b',
    tip: 'はん (han) bật h từ cổ họng; ばん (ban) rung cổ họng, môi bật ra.',
    a: { kana: 'はん', kanji: '半', meaning: 'một nửa, rưỡi', level: 'N5', emoji: '➗' },
    b: { kana: 'ばん', kanji: '晩', meaning: 'buổi tối', level: 'N5', emoji: '🌆' },
  },
  {
    id: 'kiken-kigen',
    category: 'voicing',
    contrast: 'k ↔ g',
    tip: 'きけん (kiken) có k; きげん (kigen) có g rung ở giữa.',
    a: { kana: 'きけん', kanji: '危険', meaning: 'nguy hiểm', level: 'N4', emoji: '⚠️' },
    b: { kana: 'きげん', kanji: '機嫌', meaning: 'tâm trạng', level: 'N4', emoji: '🙂' },
  },
  {
    id: 'kakkou-gakkou',
    category: 'voicing',
    contrast: 'k ↔ g',
    tip: 'Cả hai đều có nhịp ngắt っ; chỉ khác か (k) và が (g) ở ngay đầu.',
    a: { kana: 'かっこう', kanji: '格好', meaning: 'dáng vẻ, hình dáng', level: 'N4', emoji: '💃' },
    b: { kana: 'がっこう', kanji: '学校', meaning: 'trường học', level: 'N5', emoji: '🏫' },
  },
  {
    id: 'katai-kadai',
    category: 'voicing',
    contrast: 't ↔ d',
    tip: 'かたい (katai) có t không rung; かだい (kadai) có d rung.',
    a: { kana: 'かたい', kanji: '硬い', meaning: 'cứng', level: 'N4', emoji: '🪨' },
    b: { kana: 'かだい', kanji: '課題', meaning: 'bài tập, nhiệm vụ', level: 'N3', emoji: '📚' },
  },
  {
    id: 'kakaku-kagaku',
    category: 'voicing',
    contrast: 'k ↔ g',
    tip: 'かかく (kakaku) hai lần k; かがく (kagaku) nhịp giữa là g rung.',
    a: { kana: 'かかく', kanji: '価格', meaning: 'giá', level: 'N3', emoji: '💰' },
    b: { kana: 'かがく', kanji: '科学', meaning: 'khoa học', level: 'N4', emoji: '🔬' },
  },
  {
    id: 'kasoku-kazoku',
    category: 'voicing',
    contrast: 's ↔ z',
    tip: 'かそく (kasoku) có s thoát hơi; かぞく (kazoku) có z rung.',
    a: { kana: 'かそく', kanji: '加速', meaning: 'sự tăng tốc', level: 'N2', emoji: '🚀' },
    b: { kana: 'かぞく', kanji: '家族', meaning: 'gia đình', level: 'N5', emoji: '👨‍👩‍👧' },
  },
  {
    id: 'shiki-jiki',
    category: 'voicing',
    contrast: 'sh ↔ j',
    tip: 'しき (shiki) bắt đầu bằng sh; じき (jiki) bắt đầu bằng j rung.',
    a: { kana: 'しき', kanji: '式', meaning: 'buổi lễ', level: 'N4', emoji: '🎌' },
    b: { kana: 'じき', kanji: '時期', meaning: 'thời kỳ', level: 'N3', emoji: '📅' },
  },
  {
    id: 'seito-seido',
    category: 'voicing',
    contrast: 't ↔ d',
    tip: 'せいと (seito) kết bằng t; せいど (seido) kết bằng d rung.',
    a: { kana: 'せいと', kanji: '生徒', meaning: 'học sinh', level: 'N4', emoji: '🎒' },
    b: { kana: 'せいど', kanji: '制度', meaning: 'chế độ', level: 'N3', emoji: '📜' },
  },
  {
    id: 'hashi-haji',
    category: 'voicing',
    contrast: 'sh ↔ j',
    tip: 'はし (hashi) có sh; はじ (haji) có j rung. はし còn có 橋 (cầu) cùng cách đọc.',
    a: { kana: 'はし', kanji: '箸', meaning: 'đũa', level: 'N5', emoji: '🥢' },
    b: { kana: 'はじ', kanji: '恥', meaning: 'sự xấu hổ', level: 'N1', emoji: '😳' },
  },
  {
    id: 'shinkou-shingou',
    category: 'voicing',
    contrast: 'k ↔ g',
    tip: 'しんこう (shinkou) có k; しんごう (shingou) có g, ん trước g đọc mũi nghe như [ŋ].',
    a: { kana: 'しんこう', kanji: '進行', meaning: 'tiến hành', level: 'N2', emoji: '➡️' },
    b: { kana: 'しんごう', kanji: '信号', meaning: 'đèn tín hiệu', level: 'N5', emoji: '🚦' },
  },
  {
    id: 'akeru-ageru',
    category: 'voicing',
    contrast: 'k ↔ g',
    tip: 'あける (akeru) có k; あげる (ageru) có g rung ở giữa.',
    a: { kana: 'あける', kanji: '開ける', meaning: 'mở', level: 'N5', emoji: '🚪' },
    b: { kana: 'あげる', kanji: '上げる', meaning: 'cho, tặng', level: 'N5', emoji: '🎁' },
  },
  {
    id: 'kin-gin',
    category: 'voicing',
    contrast: 'k ↔ g',
    tip: 'きん (kin) bật k nhẹ; ぎん (gin) rung ở g.',
    a: { kana: 'きん', kanji: '金', meaning: 'vàng', level: 'N4', emoji: '🥇' },
    b: { kana: 'ぎん', kanji: '銀', meaning: 'bạc', level: 'N3', emoji: '🥈' },
  },
  {
    id: 'satou-sadou',
    category: 'voicing',
    contrast: 't ↔ d',
    tip: 'さとう (satou) có t; さどう (sadou) có d rung ở giữa.',
    a: { kana: 'さとう', kanji: '砂糖', meaning: 'đường', level: 'N5', emoji: '🍬' },
    b: { kana: 'さどう', kanji: '茶道', meaning: 'trà đạo', level: 'N4', emoji: '🍵' },
  },

  // ── Bán đục b ↔ p ──
  {
    id: 'pan-ban',
    category: 'handakuon',
    contrast: 'p ↔ b',
    tip: 'パン (pan): môi khép rồi bật p nhẹ, không rung; ばん (ban): b rung cổ họng.',
    a: { kana: 'パン', meaning: 'bánh mì', level: 'N5', emoji: '🍞' },
    b: { kana: 'ばん', kanji: '晩', meaning: 'buổi tối', level: 'N5', emoji: '🌆' },
  },
  {
    id: 'pin-bin',
    category: 'handakuon',
    contrast: 'p ↔ b',
    tip: 'ピン (pin) bắt đầu bằng p không rung; びん (bin) bắt đầu bằng b rung.',
    a: { kana: 'ピン', meaning: 'cái ghim', level: 'N3', emoji: '📌' },
    b: { kana: 'びん', kanji: '瓶', meaning: 'cái chai', level: 'N4', emoji: '🍾' },
  },
  {
    id: 'sanbyaku-roppyaku',
    category: 'handakuon',
    contrast: 'びゃく ↔ ぴゃく',
    tip: '300 là さんびゃく: ん nghe gần m rồi b rung liền (sam-byaku). 600 là ろっぴゃく: っ giữ môi im một nhịp rồi bật p nhẹ (rop-pyaku).',
    a: { kana: 'さんびゃく', kanji: '三百', meaning: 'ba trăm (300)', level: 'N5', emoji: '🧮' },
    b: { kana: 'ろっぴゃく', kanji: '六百', meaning: 'sáu trăm (600)', level: 'N5', emoji: '🧮' },
  },
  {
    id: 'sanbon-roppon',
    category: 'handakuon',
    contrast: 'ぼん ↔ ぽん',
    tip: '三本 (さんぼん) đọc sam-bon, b rung; 六本 (ろっぽん) đọc rop-pon, có nhịp ngắt rồi bật p nhẹ.',
    a: { kana: 'さんぼん', kanji: '三本', meaning: 'ba cây / ba chai', level: 'N5', emoji: '🥤' },
    b: { kana: 'ろっぽん', kanji: '六本', meaning: 'sáu cây / sáu chai', level: 'N5', emoji: '🥤' },
  },

  // ── Âm ngắt っ ──
  {
    id: 'oto-otto',
    category: 'sokuon',
    contrast: 'と ↔ っと',
    tip: 'おと (oto) đọc liền; おっと (otto) giữ hơi ở っ rồi bật t: ot-to.',
    a: { kana: 'おと', kanji: '音', meaning: 'âm thanh', level: 'N5', emoji: '🎵' },
    b: { kana: 'おっと', kanji: '夫', meaning: 'chồng (của mình)', level: 'N5', emoji: '💑' },
  },
  {
    id: 'saka-sakka',
    category: 'sokuon',
    contrast: 'か ↔ っか',
    tip: 'さか (saka) đọc liền; さっか (sakka) có nhịp ngắt trước ka: sak-ka.',
    a: { kana: 'さか', kanji: '坂', meaning: 'con dốc', level: 'N4', emoji: '⛰️' },
    b: { kana: 'さっか', kanji: '作家', meaning: 'nhà văn, tác giả', level: 'N4', emoji: '✍️' },
  },
  {
    id: 'saki-sakki',
    category: 'sokuon',
    contrast: 'き ↔ っき',
    tip: 'さき (saki) đọc liền; さっき (sakki) ngắt một nhịp trước ki: sak-ki.',
    a: { kana: 'さき', kanji: '先', meaning: 'phía trước, tương lai', level: 'N5', emoji: '⏩' },
    b: { kana: 'さっき', meaning: 'vừa nãy, lúc nãy', level: 'N4', emoji: '🕐' },
  },
  {
    id: 'kako-kakko',
    category: 'sokuon',
    contrast: 'こ ↔ っこ',
    tip: 'かこ (kako) hai nhịp; かっこ (kakko) giữ hơi ở っ rồi bật ko: kak-ko.',
    a: { kana: 'かこ', kanji: '過去', meaning: 'quá khứ', level: 'N3', emoji: '🕰️' },
    b: { kana: 'かっこ', kanji: '括弧', meaning: 'dấu ngoặc', level: 'N2', emoji: '🔤' },
  },
  {
    id: 'seken-sekken',
    category: 'sokuon',
    contrast: 'け ↔ っけ',
    tip: 'せけん (seken) đọc liền; せっけん (sekken) ngắt hơi trước ke: sek-ken.',
    a: { kana: 'せけん', kanji: '世間', meaning: 'thế gian, xã hội', level: 'N3', emoji: '🌏' },
    b: { kana: 'せっけん', kanji: '石鹸', meaning: 'xà phòng', level: 'N4', emoji: '🧼' },
  },
  {
    id: 'kakou-kakkou',
    category: 'sokuon',
    contrast: 'こ ↔ っこ',
    tip: 'かこう (kakou) có trường âm; かっこう (kakkou) thêm nhịp ngắt っ trước ko: kak-kou.',
    a: { kana: 'かこう', kanji: '加工', meaning: 'gia công', level: 'N3', emoji: '🏭' },
    b: { kana: 'かっこう', kanji: '格好', meaning: 'dáng vẻ, hình dáng', level: 'N4', emoji: '💃' },
  },
  {
    id: 'moto-motto',
    category: 'sokuon',
    contrast: 'と ↔ っと',
    tip: 'もと (moto) đọc liền; もっと (motto) ngắt hơi trước to: mot-to.',
    a: { kana: 'もと', kanji: '基', meaning: 'cơ sở, nền tảng', level: 'N3', emoji: '🧱' },
    b: { kana: 'もっと', meaning: 'hơn, thêm nữa', level: 'N4', emoji: '➕' },
  },
  {
    id: 'soto-sotto',
    category: 'sokuon',
    contrast: 'と ↔ っと',
    tip: 'そと (soto) đọc liền; そっと (sotto) ngắt hơi trước to: sot-to.',
    a: { kana: 'そと', kanji: '外', meaning: 'bên ngoài', level: 'N5', emoji: '🏞️' },
    b: { kana: 'そっと', meaning: 'nhẹ nhàng, lặng lẽ', level: 'N3', emoji: '🤫' },
  },
  {
    id: 'buka-bukka',
    category: 'sokuon',
    contrast: 'か ↔ っか',
    tip: 'ぶか (buka) đọc liền; ぶっか (bukka) ngắt hơi trước ka: buk-ka.',
    a: { kana: 'ぶか', kanji: '部下', meaning: 'cấp dưới', level: 'N4', emoji: '👔' },
    b: { kana: 'ぶっか', kanji: '物価', meaning: 'giá cả hàng hóa', level: 'N5', emoji: '🏷️' },
  },
  {
    id: 'kokyou-kokkyou',
    category: 'sokuon',
    contrast: 'きょ ↔ っきょ',
    tip: 'こきょう (kokyou) đọc liền; こっきょう (kokkyou) ngắt hơi trước kyo: kok-kyou.',
    a: { kana: 'こきょう', kanji: '故郷', meaning: 'quê hương', level: 'N3', emoji: '🏡' },
    b: { kana: 'こっきょう', kanji: '国境', meaning: 'biên giới quốc gia', level: 'N3', emoji: '🛂' },
  },
  {
    id: 'shuchou-shucchou',
    category: 'sokuon',
    contrast: 'ちょう ↔ っちょう',
    tip: 'しゅちょう (shuchou) đọc liền; しゅっちょう (shucchou) ngắt hơi trước ch: shut-chou.',
    a: { kana: 'しゅちょう', kanji: '主張', meaning: 'chủ trương, khẳng định', level: 'N3', emoji: '🗣️' },
    b: { kana: 'しゅっちょう', kanji: '出張', meaning: 'đi công tác', level: 'N4', emoji: '✈️' },
  },
  {
    id: 'jiken-jikken',
    category: 'sokuon',
    contrast: 'け ↔ っけ',
    tip: 'じけん (jiken) đọc liền; じっけん (jikken) ngắt hơi trước ke: jik-ken.',
    a: { kana: 'じけん', kanji: '事件', meaning: 'vụ án', level: 'N4', emoji: '🚨' },
    b: { kana: 'じっけん', kanji: '実験', meaning: 'thí nghiệm', level: 'N4', emoji: '🧪' },
  },
  {
    id: 'makura-makkura',
    category: 'sokuon',
    contrast: 'くら ↔ っくら',
    tip: 'まくら (makura) đọc liền; まっくら (makkura) ngắt hơi trước ku: mak-kura.',
    a: { kana: 'まくら', kanji: '枕', meaning: 'cái gối', level: 'N5', emoji: '🛏️' },
    b: { kana: 'まっくら', kanji: '真っ暗', meaning: 'tối om', level: 'N2', emoji: '🌑' },
  },
  {
    id: 'kite-kitte',
    category: 'sokuon',
    contrast: 'て ↔ って',
    tip: 'きて (kite) đọc liền; きって (kitte) giữ hơi ở っ rồi bật te: kit-te.',
    a: { kana: 'きて', kanji: '来て', meaning: 'hãy đến', level: 'N5', emoji: '🚶' },
    b: { kana: 'きって', kanji: '切手', meaning: 'con tem', level: 'N5', emoji: '✉️' },
  },
  {
    id: 'ichi-icchi',
    category: 'sokuon',
    contrast: 'ち ↔ っち',
    tip: 'いち (ichi) đọc liền; いっち (icchi) ngắt hơi trước chi: it-chi.',
    a: { kana: 'いち', kanji: '一', meaning: 'số một', level: 'N5', emoji: '1️⃣' },
    b: { kana: 'いっち', kanji: '一致', meaning: 'nhất trí', level: 'N2', emoji: '🤝' },
  },
  {
    id: 'fukou-fukkou',
    category: 'sokuon',
    contrast: 'こう ↔ っこう',
    tip: 'ふこう (fukou) đọc liền; ふっこう (fukkou) ngắt hơi trước ko: fuk-kou.',
    a: { kana: 'ふこう', kanji: '不幸', meaning: 'bất hạnh', level: 'N3', emoji: '😢' },
    b: { kana: 'ふっこう', kanji: '復興', meaning: 'tái thiết', level: 'N2', emoji: '🏗️' },
  },
  {
    id: 'gaka-gakka',
    category: 'sokuon',
    contrast: 'か ↔ っか',
    tip: 'がか (gaka) đọc liền; がっか (gakka) ngắt hơi trước ka: gak-ka.',
    a: { kana: 'がか', kanji: '画家', meaning: 'họa sĩ', level: 'N3', emoji: '🎨' },
    b: { kana: 'がっか', kanji: '学科', meaning: 'ngành học, môn học', level: 'N2', emoji: '📚' },
  },
  {
    id: 'ishou-isshou',
    category: 'sokuon',
    contrast: 'しょう ↔ っしょう',
    tip: 'いしょう (ishou) đọc liền; いっしょう (isshou) ngắt hơi trước sho: is-shou.',
    a: { kana: 'いしょう', kanji: '衣装', meaning: 'trang phục', level: 'N1', emoji: '👗' },
    b: { kana: 'いっしょう', kanji: '一生', meaning: 'cả cuộc đời', level: 'N3', emoji: '🕊️' },
  },

  // ── Trường âm ──
  {
    id: 'obasan-obasan',
    category: 'long-vowel',
    contrast: 'あ ↔ ああ',
    tip: 'おばさん (o-ba-sa-n) 4 nhịp; おばあさん (o-ba-a-sa-n) 5 nhịp — kéo dài a thêm một nhịp.',
    a: { kana: 'おばさん', meaning: 'cô, dì, bác (gọi người khác)', level: 'N4', emoji: '👩' },
    b: { kana: 'おばあさん', meaning: 'bà, cụ bà', level: 'N5', emoji: '👵' },
  },
  {
    id: 'ojisan-ojiisan',
    category: 'long-vowel',
    contrast: 'い ↔ いい',
    tip: 'おじさん (o-ji-sa-n) 4 nhịp; おじいさん (o-ji-i-sa-n) 5 nhịp — kéo dài i thêm một nhịp.',
    a: { kana: 'おじさん', meaning: 'chú, cậu, bác (gọi người khác)', level: 'N4', emoji: '👨' },
    b: { kana: 'おじいさん', meaning: 'ông, cụ ông', level: 'N5', emoji: '👴' },
  },
  {
    id: 'yuki-yuuki',
    category: 'long-vowel',
    contrast: 'ゆ ↔ ゆう',
    tip: 'ゆき (yuki) 2 nhịp; ゆうき (yuuki) 3 nhịp yu-u-ki.',
    a: { kana: 'ゆき', kanji: '雪', meaning: 'tuyết', level: 'N5', emoji: '❄️' },
    b: { kana: 'ゆうき', kanji: '勇気', meaning: 'lòng dũng cảm', level: 'N3', emoji: '💪' },
  },
  {
    id: 'kuki-kuuki',
    category: 'long-vowel',
    contrast: 'く ↔ くう',
    tip: 'くき (kuki) 2 nhịp; くうき (kuuki) 3 nhịp ku-u-ki.',
    a: { kana: 'くき', kanji: '茎', meaning: 'thân cây, cuống', level: 'N1', emoji: '🌱' },
    b: { kana: 'くうき', kanji: '空気', meaning: 'không khí', level: 'N4', emoji: '💨' },
  },
  {
    id: 'toru-tooru',
    category: 'long-vowel',
    contrast: 'と ↔ とお',
    tip: 'とる (toru) 2 nhịp; とおる (tooru) 3 nhịp to-o-ru.',
    a: { kana: 'とる', kanji: '取る', meaning: 'lấy', level: 'N5', emoji: '✋' },
    b: { kana: 'とおる', kanji: '通る', meaning: 'đi qua', level: 'N3', emoji: '🛣️' },
  },
  {
    id: 'oya-ooya',
    category: 'long-vowel',
    contrast: 'お ↔ おお',
    tip: 'おや (oya) 2 nhịp; おおや (ooya) 3 nhịp o-o-ya.',
    a: { kana: 'おや', kanji: '親', meaning: 'cha mẹ', level: 'N4', emoji: '👪' },
    b: { kana: 'おおや', kanji: '大家', meaning: 'chủ nhà', level: 'N4', emoji: '🏠' },
  },
  {
    id: 'ie-iie',
    category: 'long-vowel',
    contrast: 'いえ ↔ いいえ',
    tip: 'いえ (ie) 2 nhịp i-e; いいえ (iie) 3 nhịp i-i-e, kéo dài i rồi mới sang e.',
    a: { kana: 'いえ', kanji: '家', meaning: 'ngôi nhà', level: 'N5', emoji: '🏡' },
    b: { kana: 'いいえ', meaning: 'không', level: 'N5', emoji: '❌' },
  },
  {
    id: 'oi-ooi',
    category: 'long-vowel',
    contrast: 'お ↔ おお',
    tip: 'おい (oi) 2 nhịp; おおい (ooi) 3 nhịp o-o-i.',
    a: { kana: 'おい', kanji: '老い', meaning: 'tuổi già, người già', level: 'N3', emoji: '🧓' },
    b: { kana: 'おおい', kanji: '多い', meaning: 'nhiều', level: 'N5', emoji: '👥' },
  },

  // ── Âm ghép ゃ/ゅ/ょ ──
  {
    id: 'byouin-biyouin',
    category: 'yoon',
    contrast: 'びょう ↔ びよう',
    tip: 'びょういん (byouin) 4 nhịp: byo-u-i-n (びょ ghép thành một nhịp). びよういん (biyouin) 5 nhịp: bi-yo-u-i-n, tách rõ nhịp yo.',
    a: { kana: 'びょういん', kanji: '病院', meaning: 'bệnh viện', level: 'N5', emoji: '🏥' },
    b: { kana: 'びよういん', kanji: '美容院', meaning: 'tiệm làm tóc', level: 'N4', emoji: '💇' },
  },
  {
    id: 'kyou-kiyou',
    category: 'yoon',
    contrast: 'きょう ↔ きよう',
    tip: 'きょう (kyou) 2 nhịp: kyo-u, kyo ghép thành một nhịp. きよう (kiyou) 3 nhịp: ki-yo-u.',
    a: { kana: 'きょう', kanji: '今日', meaning: 'hôm nay', level: 'N5', emoji: '📅' },
    b: { kana: 'きよう', kanji: '器用', meaning: 'khéo tay', level: 'N3', emoji: '✋' },
  },
  {
    id: 'ryou-riyou',
    category: 'yoon',
    contrast: 'りょう ↔ りよう',
    tip: 'りょう (ryou) 2 nhịp: ryo-u. りよう (riyou) 3 nhịp: ri-yo-u.',
    a: { kana: 'りょう', kanji: '寮', meaning: 'ký túc xá', level: 'N5', emoji: '🏨' },
    b: { kana: 'りよう', kanji: '利用', meaning: 'sử dụng, tận dụng', level: 'N3', emoji: '♻️' },
  },
  {
    id: 'hyou-hiyou',
    category: 'yoon',
    contrast: 'ひょう ↔ ひよう',
    tip: 'ひょう (hyou) 2 nhịp: hyo-u. ひよう (hiyou) 3 nhịp: hi-yo-u.',
    a: { kana: 'ひょう', kanji: '表', meaning: 'bảng biểu', level: 'N3', emoji: '📊' },
    b: { kana: 'ひよう', kanji: '費用', meaning: 'chi phí', level: 'N3', emoji: '💸' },
  },
  {
    id: 'juu-jiyuu',
    category: 'yoon',
    contrast: 'じゅう ↔ じゆう',
    tip: 'じゅう (juu) 2 nhịp: ju-u. じゆう (jiyuu) 3 nhịp: ji-yu-u.',
    a: { kana: 'じゅう', kanji: '十', meaning: 'số mười', level: 'N5', emoji: '🔟' },
    b: { kana: 'じゆう', kanji: '自由', meaning: 'tự do', level: 'N4', emoji: '🕊️' },
  },
  {
    id: 'hyaku-hiyaku',
    category: 'yoon',
    contrast: 'ひゃ ↔ ひや',
    tip: 'ひゃく (hyaku) có ひゃ ghép thành 1 nhịp; ひやく (hiyaku) đọc hi-ya-ku, 3 nhịp.',
    a: { kana: 'ひゃく', kanji: '百', meaning: 'trăm', level: 'N5', emoji: '💯' },
    b: { kana: 'ひやく', kanji: '飛躍', meaning: 'bước nhảy vọt', level: 'N1', emoji: '🦘' },
  },
  {
    id: 'shou-shiyou',
    category: 'yoon',
    contrast: 'しょう ↔ しよう',
    tip: 'しょう (shou) 2 nhịp: sho-u. しよう (shiyou) 3 nhịp: shi-yo-u.',
    a: { kana: 'しょう', kanji: '章', meaning: 'chương (sách)', level: 'N3', emoji: '📖' },
    b: { kana: 'しよう', kanji: '使用', meaning: 'sự sử dụng', level: 'N3', emoji: '🔧' },
  },
  {
    id: 'byou-biyou',
    category: 'yoon',
    contrast: 'びょう ↔ びよう',
    tip: 'びょう (byou) 2 nhịp: byo-u. びよう (biyou) 3 nhịp: bi-yo-u.',
    a: { kana: 'びょう', kanji: '秒', meaning: 'giây', level: 'N4', emoji: '⏱️' },
    b: { kana: 'びよう', kanji: '美容', meaning: 'làm đẹp, thẩm mỹ', level: 'N2', emoji: '💅' },
  },
  {
    id: 'kyaku-kiyaku',
    category: 'yoon',
    contrast: 'きゃ ↔ きや',
    tip: 'きゃく (kyaku) có きゃ ghép thành 1 nhịp; きやく (kiyaku) đọc ki-ya-ku, 3 nhịp.',
    a: { kana: 'きゃく', kanji: '客', meaning: 'khách, khách hàng', level: 'N4', emoji: '🧳' },
    b: { kana: 'きやく', kanji: '規約', meaning: 'quy ước, điều lệ', level: 'N1', emoji: '📜' },
  },
];
