export interface ExtraVocabEntry {
  id: string;
  categoryId: 'fruits';
  kanji: string;
  hiragana: string;
  romaji: string;
  arti: string;
  emoji: string;
}

export interface ExtraVocabCategory {
  id: 'fruits';
  title: string;
  jpTitle: string;
  subtitle: string;
  icon: string;
}

export const EXTRA_VOCAB_CATEGORIES: ExtraVocabCategory[] = [
  {
    id: 'fruits',
    title: 'Buah-buahan',
    jpTitle: '果物 (くだもの)',
    subtitle: '30 kosakata nama buah dalam bahasa Jepang',
    icon: '🍎',
  },
];

export const EXTRA_VOCAB_ITEMS: ExtraVocabEntry[] = [
  { id: 'fruit-1', categoryId: 'fruits', kanji: '林檎', hiragana: 'りんご', romaji: 'Ringo', arti: 'Apel', emoji: '🍎' },
  { id: 'fruit-2', categoryId: 'fruits', kanji: 'バナナ', hiragana: 'ばなな', romaji: 'Banana', arti: 'Pisang', emoji: '🍌' },
  { id: 'fruit-3', categoryId: 'fruits', kanji: 'オレンジ', hiragana: 'おれんじ', romaji: 'Orenji', arti: 'Jeruk', emoji: '🍊' },
  { id: 'fruit-4', categoryId: 'fruits', kanji: '苺', hiragana: 'いちご', romaji: 'Ichigo', arti: 'Stroberi', emoji: '🍓' },
  { id: 'fruit-5', categoryId: 'fruits', kanji: '葡萄', hiragana: 'ぶどう', romaji: 'Budou', arti: 'Anggur', emoji: '🍇' },
  { id: 'fruit-6', categoryId: 'fruits', kanji: '西瓜', hiragana: 'すいか', romaji: 'Suika', arti: 'Semangka', emoji: '🍉' },
  { id: 'fruit-7', categoryId: 'fruits', kanji: 'メロン', hiragana: 'めろん', romaji: 'Meron', arti: 'Melon', emoji: '🍈' },
  { id: 'fruit-8', categoryId: 'fruits', kanji: 'パイナップル', hiragana: 'ぱいなっぷる', romaji: 'Painappuru', arti: 'Nanas', emoji: '🍍' },
  { id: 'fruit-9', categoryId: 'fruits', kanji: 'マンゴー', hiragana: 'まんごー', romaji: 'Mangō', arti: 'Mangga', emoji: '🥭' },
  { id: 'fruit-10', categoryId: 'fruits', kanji: 'パパイヤ', hiragana: 'ぱぱいや', romaji: 'Papaiya', arti: 'Pepaya', emoji: '🧡' },
  { id: 'fruit-11', categoryId: 'fruits', kanji: '桃', hiragana: 'もも', romaji: 'Momo', arti: 'Persik', emoji: '🍑' },
  { id: 'fruit-12', categoryId: 'fruits', kanji: '梨', hiragana: 'なし', romaji: 'Nashi', arti: 'Pir', emoji: '🍐' },
  { id: 'fruit-13', categoryId: 'fruits', kanji: '柿', hiragana: 'かき', romaji: 'Kaki', arti: 'Kesemek', emoji: '🟠' },
  { id: 'fruit-14', categoryId: 'fruits', kanji: 'さくらんぼ', hiragana: 'さくらんぼ', romaji: 'Sakuranbo', arti: 'Ceri', emoji: '🍒' },
  { id: 'fruit-15', categoryId: 'fruits', kanji: 'レモン', hiragana: 'れもん', romaji: 'Remon', arti: 'Lemon', emoji: '🍋' },
  { id: 'fruit-16', categoryId: 'fruits', kanji: 'ライム', hiragana: 'らいむ', romaji: 'Raimu', arti: 'Jeruk nipis', emoji: '🟢' },
  { id: 'fruit-17', categoryId: 'fruits', kanji: 'グレープフルーツ', hiragana: 'ぐれーぷふるーつ', romaji: 'Gurēpufurūtsu', arti: 'Jeruk grapefruit', emoji: '🍊' },
  { id: 'fruit-18', categoryId: 'fruits', kanji: 'キウイ', hiragana: 'きうい', romaji: 'Kiui', arti: 'Kiwi', emoji: '🥝' },
  { id: 'fruit-19', categoryId: 'fruits', kanji: 'アボカド', hiragana: 'あぼかど', romaji: 'Abokado', arti: 'Alpukat', emoji: '🥑' },
  { id: 'fruit-20', categoryId: 'fruits', kanji: 'ココナッツ', hiragana: 'ここなっつ', romaji: 'Kokonattsu', arti: 'Kelapa', emoji: '🥥' },
  { id: 'fruit-21', categoryId: 'fruits', kanji: 'ドリアン', hiragana: 'どりあん', romaji: 'Dorian', arti: 'Durian', emoji: '🍈' },
  { id: 'fruit-22', categoryId: 'fruits', kanji: 'ジャックフルーツ', hiragana: 'じゃっくふるーつ', romaji: 'Jakkufurūtsu', arti: 'Nangka', emoji: '🟡' },
  { id: 'fruit-23', categoryId: 'fruits', kanji: 'ドラゴンフルーツ', hiragana: 'どらごんふるーつ', romaji: 'Doragonfurūtsu', arti: 'Buah naga', emoji: '🩷' },
  { id: 'fruit-24', categoryId: 'fruits', kanji: 'ランブータン', hiragana: 'らんぶーたん', romaji: 'Ranbuutan', arti: 'Rambutan', emoji: '🔴' },
  { id: 'fruit-25', categoryId: 'fruits', kanji: 'ライチ', hiragana: 'らいち', romaji: 'Raichi', arti: 'Leci', emoji: '🍒' },
  { id: 'fruit-26', categoryId: 'fruits', kanji: 'グアバ', hiragana: 'ぐあば', romaji: 'Guaba', arti: 'Jambu biji', emoji: '🍏' },
  { id: 'fruit-27', categoryId: 'fruits', kanji: 'スターフルーツ', hiragana: 'すたーふるーつ', romaji: 'Sutāfurūtsu', arti: 'Belimbing', emoji: '⭐' },
  { id: 'fruit-28', categoryId: 'fruits', kanji: 'ザクロ', hiragana: 'ざくろ', romaji: 'Zakuro', arti: 'Delima', emoji: '🌺' },
  { id: 'fruit-29', categoryId: 'fruits', kanji: 'プラム', hiragana: 'ぷらむ', romaji: 'Puramu', arti: 'Plum', emoji: '🟣' },
  { id: 'fruit-30', categoryId: 'fruits', kanji: 'ブルーベリー', hiragana: 'ぶるーべりー', romaji: 'Burūberī', arti: 'Blueberry', emoji: '🫐' },
];
