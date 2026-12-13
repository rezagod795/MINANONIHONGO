import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Volume2,
  BookOpen,
  Layers,
  Trophy,
  Search,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Shuffle,
  ChevronLeft,
  ChevronRight,
  Star,
  Sparkles,
  Check,
} from 'lucide-react';
import {
  EXTRA_VOCAB_CATEGORIES,
  EXTRA_VOCAB_ITEMS,
  ExtraVocabEntry,
} from '../data/extraVocabData';
import { VocabItem } from '../types';

export type ExtraVocabTab = 'list' | 'flashcards' | 'quiz';

interface ExtraVocabHubProps {
  darkMode: boolean;
  onBack: () => void;
  speakJapanese: (text: string) => void;
  playSfx: (type: 'click' | 'correct' | 'wrong' | 'win' | 'levelup' | 'streak') => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  initialTab?: ExtraVocabTab;
  onEarnXp?: (xp: number, reason?: string) => void;
  isFavorited?: (item: VocabItem) => boolean;
  toggleFavorite?: (item: VocabItem) => void;
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface QuizQuestion {
  entry: ExtraVocabEntry;
  options: ExtraVocabEntry[];
}

export const ExtraVocabHub: React.FC<ExtraVocabHubProps> = ({
  darkMode,
  onBack,
  speakJapanese,
  playSfx,
  showToast,
  initialTab = 'list',
  onEarnXp,
  isFavorited,
  toggleFavorite,
}) => {
  const [activeTab, setActiveTab] = useState<ExtraVocabTab>(initialTab);
  const [showRomaji, setShowRomaji] = useState<boolean>(true);
  const [activeCategoryId] = useState<'fruits'>('fruits');

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const activeCategory = useMemo(
    () => EXTRA_VOCAB_CATEGORIES.find((c) => c.id === activeCategoryId) || EXTRA_VOCAB_CATEGORIES[0],
    [activeCategoryId]
  );

  const categoryItems = useMemo(
    () => EXTRA_VOCAB_ITEMS.filter((item) => item.categoryId === activeCategoryId),
    [activeCategoryId]
  );

  // Mastered items persisted locally
  const [masteredIds, setMasteredIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('minanihongo_extra_vocab_mastered');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('minanihongo_extra_vocab_mastered', JSON.stringify(masteredIds));
    } catch {}
  }, [masteredIds]);

  const toggleMastered = (id: string) => {
    playSfx('click');
    setMasteredIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const masteredCount = useMemo(
    () => categoryItems.filter((item) => masteredIds.includes(item.id)).length,
    [categoryItems, masteredIds]
  );

  // ==========================================
  // TAB 1: DAFTAR KOSAKATA
  // ==========================================
  const [searchQuery, setSearchQuery] = useState('');
  const [listFilter, setListFilter] = useState<'all' | 'unmastered' | 'mastered'>('all');

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return categoryItems.filter((item) => {
      const isMastered = masteredIds.includes(item.id);
      if (listFilter === 'mastered' && !isMastered) return false;
      if (listFilter === 'unmastered' && isMastered) return false;
      if (!q) return true;
      return (
        item.kanji.toLowerCase().includes(q) ||
        item.hiragana.toLowerCase().includes(q) ||
        item.romaji.toLowerCase().includes(q) ||
        item.arti.toLowerCase().includes(q)
      );
    });
  }, [categoryItems, masteredIds, listFilter, searchQuery]);

  // ==========================================
  // TAB 2: FLASHCARD
  // ==========================================
  const [flashDeck, setFlashDeck] = useState<ExtraVocabEntry[]>(() => [...EXTRA_VOCAB_ITEMS]);
  const [flashIndex, setFlashIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const currentFlashCard = flashDeck[flashIndex] || categoryItems[0];

  const handleShuffleFlashcards = () => {
    playSfx('click');
    setFlashDeck(shuffleArray<ExtraVocabEntry>(categoryItems));
    setFlashIndex(0);
    setIsFlipped(false);
    showToast?.('Kartu flashcard diacak!', 'info');
  };

  const handleNextFlashcard = () => {
    playSfx('click');
    setIsFlipped(false);
    setFlashIndex((prev) => (prev + 1) % flashDeck.length);
  };

  const handlePrevFlashcard = () => {
    playSfx('click');
    setIsFlipped(false);
    setFlashIndex((prev) => (prev - 1 + flashDeck.length) % flashDeck.length);
  };

  // ==========================================
  // TAB 3: KUIS KOSAKATA TAMBAHAN
  // ==========================================
  const [quizDirection, setQuizDirection] = useState<'jpn-to-ind' | 'ind-to-jpn'>('jpn-to-ind');
  const [quizLength, setQuizLength] = useState<10 | 30>(10);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [quizScore, setQuizScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);

  const buildQuiz = (count: 10 | 30 = quizLength) => {
    const picked = shuffleArray<ExtraVocabEntry>(categoryItems).slice(0, Math.min(count, categoryItems.length));
    const questions: QuizQuestion[] = picked.map((entry) => {
      const decoys = shuffleArray<ExtraVocabEntry>(categoryItems.filter((x) => x.id !== entry.id)).slice(0, 3);
      return {
        entry,
        options: shuffleArray<ExtraVocabEntry>([entry, ...decoys]),
      };
    });
    setQuizQuestions(questions);
    setQuizIndex(0);
    setSelectedOptionId(null);
    setQuizScore(0);
    setQuizFinished(false);
  };

  useEffect(() => {
    if (activeTab === 'quiz' && quizQuestions.length === 0) {
      buildQuiz(quizLength);
    }
  }, [activeTab]);

  const currentQuizQuestion = quizQuestions[quizIndex];

  const handleSelectQuizOption = (opt: ExtraVocabEntry) => {
    if (selectedOptionId !== null || !currentQuizQuestion) return;
    setSelectedOptionId(opt.id);
    const isCorrect = opt.id === currentQuizQuestion.entry.id;

    if (isCorrect) {
      playSfx('correct');
      setQuizScore((prev) => prev + 1);
      setMasteredIds((prev) =>
        prev.includes(currentQuizQuestion.entry.id)
          ? prev
          : [...prev, currentQuizQuestion.entry.id]
      );
    } else {
      playSfx('wrong');
    }
    speakJapanese(currentQuizQuestion.entry.hiragana);
  };

  const handleNextQuizQuestion = () => {
    playSfx('click');
    if (quizIndex + 1 >= quizQuestions.length) {
      setQuizFinished(true);
      playSfx('win');
      const xp = Math.max(10, quizScore * 5);
      onEarnXp?.(xp, 'Menyelesaikan kuis Kosakata Tambahan');
      showToast?.(`Kuis selesai! +${xp} XP`, 'success');
    } else {
      setQuizIndex((prev) => prev + 1);
      setSelectedOptionId(null);
    }
  };

  const mutedText = darkMode ? 'text-slate-400' : 'text-slate-500';
  const surfaceCard = darkMode
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={`max-w-[460px] md:max-w-3xl w-full rounded-[32px] shadow-2xl relative z-10 overflow-hidden border transition-colors duration-200 flex flex-col min-h-[82vh] max-h-[92vh] ${
        darkMode
          ? 'bg-slate-950 border-slate-800 text-slate-100 shadow-slate-950/60'
          : 'bg-slate-50 border-slate-200 text-slate-900 shadow-slate-300/60'
      }`}
    >
      {/* Top Bar */}
      <header
        className={`flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b shrink-0 ${
          darkMode ? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-slate-200'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            playSfx('click');
            onBack();
          }}
          className={`min-h-[44px] min-w-[44px] rounded-2xl flex items-center justify-center border transition-colors cursor-pointer active:scale-95 ${
            darkMode
              ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
          }`}
          aria-label="Kembali ke menu utama"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="min-w-0 text-center flex-1">
          <h1 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
            Kosakata Tambahan
          </h1>
          <p className={`text-[11px] font-medium truncate ${mutedText}`}>
            {activeCategory.icon} {activeCategory.title} · {activeCategory.jpTitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            playSfx('click');
            setShowRomaji((prev) => !prev);
          }}
          className={`min-h-[44px] px-3 rounded-2xl text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
            showRomaji
              ? 'bg-orange-500 text-white border-orange-400'
              : darkMode
              ? 'bg-slate-800 text-slate-300 border-slate-700'
              : 'bg-slate-100 text-slate-700 border-slate-200'
          }`}
          title="Tampilkan atau sembunyikan Romaji"
        >
          {showRomaji ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>Romaji</span>
        </button>
      </header>

      {/* Progress Banner & Segmented Tabs */}
      <div
        className={`px-4 sm:px-6 pt-3 pb-2.5 border-b shrink-0 space-y-2.5 ${
          darkMode ? 'bg-slate-900/70 border-slate-800' : 'bg-white/85 border-slate-200'
        }`}
      >
        <div
          className={`flex items-center justify-between gap-3 px-3.5 py-2 rounded-2xl border ${
            darkMode
              ? 'bg-orange-950/30 border-orange-500/30 text-orange-200'
              : 'bg-orange-50 border-orange-200 text-orange-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-lg shrink-0">{activeCategory.icon}</span>
            <div className="min-w-0">
              <p className="text-xs font-black truncate">
                Tema: {activeCategory.title} ({categoryItems.length} Kata)
              </p>
              <p className="text-[10px] opacity-80 truncate">
                {masteredCount} dari {categoryItems.length} kosakata sudah dihafal
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-xl bg-orange-500 text-white text-[10px] font-black shrink-0">
            {Math.round((masteredCount / Math.max(1, categoryItems.length)) * 100)}%
          </span>
        </div>

        <div
          className={`grid grid-cols-3 p-1 rounded-2xl gap-1 ${
            darkMode ? 'bg-slate-800' : 'bg-slate-100'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              playSfx('click');
              setActiveTab('list');
            }}
            className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'list'
                ? 'bg-orange-500 text-white shadow-sm'
                : darkMode
                ? 'text-slate-300 hover:text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Daftar Kata</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playSfx('click');
              setActiveTab('flashcards');
            }}
            className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'flashcards'
                ? 'bg-orange-500 text-white shadow-sm'
                : darkMode
                ? 'text-slate-300 hover:text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Flashcard</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playSfx('click');
              setActiveTab('quiz');
            }}
            className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'quiz'
                ? 'bg-orange-500 text-white shadow-sm'
                : darkMode
                ? 'text-slate-300 hover:text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Kuis Buah</span>
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 no-scrollbar">
        {/* ========================================= */}
        {/* TAB 1: DAFTAR KOSAKATA */}
        {/* ========================================= */}
        {activeTab === 'list' && (
          <div className="space-y-3">
            {/* Search & Filter */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kanji, hiragana, romaji, atau arti..."
                  className={`w-full pl-10 pr-4 py-2.5 rounded-2xl border text-xs font-semibold outline-none transition-all ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-white placeholder-slate-500 focus:border-orange-400'
                      : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400 focus:border-orange-500'
                  }`}
                />
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'unmastered', label: 'Belum' },
                    { id: 'mastered', label: 'Hafal' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      playSfx('click');
                      setListFilter(f.id);
                    }}
                    className={`px-3 py-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      listFilter === f.id
                        ? 'bg-orange-500 text-white border-orange-400'
                        : darkMode
                        ? 'bg-slate-900 text-slate-300 border-slate-700'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredItems.length === 0 ? (
              <div className={`p-8 rounded-3xl border text-center ${surfaceCard}`}>
                <p className="text-sm font-bold">Kosakata tidak ditemukan</p>
                <p className={`text-xs mt-1 ${mutedText}`}>
                  Coba kata kunci atau filter lain.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredItems.map((item, idx) => {
                  const isMastered = masteredIds.includes(item.id);
                  const vocabObj: VocabItem = {
                    jpn: item.kanji,
                    reading: item.hiragana,
                    ind: item.arti,
                  };
                  const fav = isFavorited ? isFavorited(vocabObj) : false;

                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-2.5 ${
                        isMastered
                          ? darkMode
                            ? 'bg-emerald-950/25 border-emerald-500/40'
                            : 'bg-emerald-50/70 border-emerald-300'
                          : surfaceCard
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-11 h-11 rounded-2xl flex items-center justify-center text-xl shrink-0 border ${
                            darkMode
                              ? 'bg-slate-800 border-slate-700'
                              : 'bg-orange-50 border-orange-200'
                          }`}
                        >
                          {item.emoji}
                        </div>

                        <div className="min-w-0 text-left">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-black text-orange-500">
                              #{idx + 1}
                            </span>
                            <span className="text-sm sm:text-base font-black tracking-tight truncate">
                              {item.kanji}
                            </span>
                          </div>
                          <p className={`text-xs font-bold ${darkMode ? 'text-sky-300' : 'text-sky-700'}`}>
                            {item.hiragana}
                            {showRomaji && (
                              <span className={`font-semibold ml-1.5 ${mutedText}`}>
                                ({item.romaji})
                              </span>
                            )}
                          </p>
                          <p className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                            {item.arti}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            playSfx('click');
                            speakJapanese(item.hiragana);
                          }}
                          className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-all active:scale-90 cursor-pointer ${
                            darkMode
                              ? 'bg-slate-800 border-slate-700 text-sky-300 hover:bg-slate-700'
                              : 'bg-sky-50 border-sky-200 text-sky-600 hover:bg-sky-100'
                          }`}
                          title={`Putar suara ${item.hiragana}`}
                          aria-label={`Putar suara ${item.arti}`}
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>

                        {toggleFavorite && (
                          <button
                            type="button"
                            onClick={() => {
                              playSfx('click');
                              toggleFavorite(vocabObj);
                            }}
                            className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-all active:scale-90 cursor-pointer ${
                              fav
                                ? 'bg-amber-500/20 border-amber-400 text-amber-400'
                                : darkMode
                                ? 'bg-slate-800 border-slate-700 text-slate-400 hover:text-amber-300'
                                : 'bg-slate-50 border-slate-200 text-slate-400 hover:text-amber-500'
                            }`}
                            title={fav ? 'Hapus dari Favorit' : 'Simpan ke Favorit'}
                          >
                            <Star className={`w-4 h-4 ${fav ? 'fill-current' : ''}`} />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => toggleMastered(item.id)}
                          className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-all active:scale-90 cursor-pointer ${
                            isMastered
                              ? 'bg-emerald-500 border-emerald-400 text-white'
                              : darkMode
                              ? 'bg-slate-800 border-slate-700 text-slate-400 hover:text-emerald-300'
                              : 'bg-slate-50 border-slate-200 text-slate-400 hover:text-emerald-600'
                          }`}
                          title={isMastered ? 'Sudah Dihafal' : 'Tandai Sudah Hafal'}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ========================================= */}
        {/* TAB 2: FLASHCARD */}
        {/* ========================================= */}
        {activeTab === 'flashcards' && currentFlashCard && (
          <div className="space-y-4 max-w-md mx-auto py-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className={mutedText}>
                Kartu {flashIndex + 1} dari {flashDeck.length}
              </span>
              <button
                type="button"
                onClick={handleShuffleFlashcards}
                className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 cursor-pointer active:scale-95 ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Shuffle className="w-3.5 h-3.5 text-orange-500" />
                <span>Acak Kartu</span>
              </button>
            </div>

            <motion.div
              key={`${currentFlashCard.id}-${isFlipped ? 'back' : 'front'}`}
              initial={{ opacity: 0.7, rotateY: 12 }}
              animate={{ opacity: 1, rotateY: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => {
                playSfx('click');
                setIsFlipped((prev) => !prev);
              }}
              className={`min-h-[260px] rounded-[28px] border-2 p-6 flex flex-col items-center justify-center text-center cursor-pointer shadow-lg relative select-none ${
                isFlipped
                  ? darkMode
                    ? 'bg-emerald-950/35 border-emerald-500/50'
                    : 'bg-emerald-50 border-emerald-300'
                  : darkMode
                  ? 'bg-slate-900 border-orange-500/40'
                  : 'bg-white border-orange-200'
              }`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  playSfx('click');
                  speakJapanese(currentFlashCard.hiragana);
                }}
                className="absolute top-4 right-4 w-10 h-10 rounded-2xl bg-orange-500 text-white flex items-center justify-center shadow-md hover:bg-orange-600 active:scale-90 transition-all cursor-pointer"
                title="Putar suara"
              >
                <Volume2 className="w-5 h-5" />
              </button>

              {!isFlipped ? (
                <>
                  <span className="text-5xl mb-3">{currentFlashCard.emoji}</span>
                  <h2 className="text-3xl sm:text-4xl font-black tracking-tight">
                    {currentFlashCard.kanji}
                  </h2>
                  <p className={`text-xs font-bold mt-4 ${mutedText}`}>
                    Ketuk kartu untuk melihat bacaan &amp; arti
                  </p>
                </>
              ) : (
                <>
                  <span className="text-3xl mb-2">{currentFlashCard.emoji}</span>
                  <p className="text-lg font-black text-sky-600 dark:text-sky-300">
                    {currentFlashCard.hiragana}
                  </p>
                  {showRomaji && (
                    <p className={`text-sm font-bold mt-0.5 ${mutedText}`}>
                      {currentFlashCard.romaji}
                    </p>
                  )}
                  <h3 className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-3">
                    {currentFlashCard.arti}
                  </h3>
                  <p className={`text-[11px] font-semibold mt-3 ${mutedText}`}>
                    Ketuk lagi untuk kembali ke sisi depan
                  </p>
                </>
              )}
            </motion.div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handlePrevFlashcard}
                className={`py-3 px-4 rounded-2xl border font-bold text-xs flex items-center gap-1 cursor-pointer active:scale-95 ${surfaceCard}`}
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Sebelumnya</span>
              </button>

              <button
                type="button"
                onClick={() => toggleMastered(currentFlashCard.id)}
                className={`py-3 px-4 rounded-2xl border font-black text-xs flex items-center gap-1.5 cursor-pointer active:scale-95 ${
                  masteredIds.includes(currentFlashCard.id)
                    ? 'bg-emerald-500 border-emerald-400 text-white'
                    : surfaceCard
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {masteredIds.includes(currentFlashCard.id) ? 'Sudah Hafal' : 'Tandai Hafal'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleNextFlashcard}
                className="py-3 px-4 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-black text-xs flex items-center gap-1 shadow-md cursor-pointer active:scale-95"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ========================================= */}
        {/* TAB 3: KUIS KOSAKATA TAMBAHAN */}
        {/* ========================================= */}
        {activeTab === 'quiz' && (
          <div className="space-y-4 max-w-md mx-auto">
            {/* Pengaturan Kuis */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    playSfx('click');
                    setQuizDirection('jpn-to-ind');
                    buildQuiz(quizLength);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                    quizDirection === 'jpn-to-ind'
                      ? 'bg-orange-500 text-white border-orange-400'
                      : surfaceCard
                  }`}
                >
                  Jepang → Indo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playSfx('click');
                    setQuizDirection('ind-to-jpn');
                    buildQuiz(quizLength);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                    quizDirection === 'ind-to-jpn'
                      ? 'bg-orange-500 text-white border-orange-400'
                      : surfaceCard
                  }`}
                >
                  Indo → Jepang
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {([10, 30] as const).map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => {
                      playSfx('click');
                      setQuizLength(len);
                      buildQuiz(len);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      quizLength === len
                        ? 'bg-sky-600 text-white border-sky-500'
                        : surfaceCard
                    }`}
                  >
                    {len} Soal
                  </button>
                ))}
              </div>
            </div>

            {quizFinished ? (
              <motion.div
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className={`p-6 rounded-3xl border text-center space-y-4 ${surfaceCard}`}
              >
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-orange-500 to-amber-400 text-white flex items-center justify-center mx-auto shadow-lg">
                  <Sparkles className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-lg font-black">Kuis Buah-buahan Selesai!</h3>
                  <p className={`text-xs mt-1 ${mutedText}`}>
                    Skor Benar: <span className="font-black text-emerald-500">{quizScore}</span> / {quizQuestions.length} (
                    {Math.round((quizScore / Math.max(1, quizQuestions.length)) * 100)}%)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playSfx('click');
                    buildQuiz(quizLength);
                  }}
                  className="w-full py-3 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-black text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Main Lagi</span>
                </button>
              </motion.div>
            ) : currentQuizQuestion ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className={mutedText}>
                    Soal {quizIndex + 1} / {quizQuestions.length}
                  </span>
                  <span className="text-emerald-500 font-black">Skor: {quizScore}</span>
                </div>

                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-orange-500 transition-all duration-300"
                    style={{
                      width: `${((quizIndex + 1) / Math.max(1, quizQuestions.length)) * 100}%`,
                    }}
                  />
                </div>

                {/* Question Card */}
                <div className={`p-5 rounded-3xl border text-center space-y-2 ${surfaceCard}`}>
                  <span className="text-4xl block">{currentQuizQuestion.entry.emoji}</span>
                  {quizDirection === 'jpn-to-ind' ? (
                    <>
                      <h2 className="text-2xl sm:text-3xl font-black">
                        {currentQuizQuestion.entry.kanji}
                      </h2>
                      <p className="text-sm font-bold text-sky-600 dark:text-sky-300">
                        {currentQuizQuestion.entry.hiragana}
                        {showRomaji && ` (${currentQuizQuestion.entry.romaji})`}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          playSfx('click');
                          speakJapanese(currentQuizQuestion.entry.hiragana);
                        }}
                        className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-300 text-xs font-bold cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Dengar Suara</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <p className={`text-xs font-bold ${mutedText}`}>
                        Apa bahasa Jepang dari buah ini?
                      </p>
                      <h2 className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">
                        {currentQuizQuestion.entry.arti}
                      </h2>
                    </>
                  )}
                </div>

                {/* Options */}
                <div className="grid grid-cols-1 gap-2">
                  {currentQuizQuestion.options.map((opt) => {
                    const isSelected = selectedOptionId === opt.id;
                    const isCorrect = opt.id === currentQuizQuestion.entry.id;
                    const showOutcome = selectedOptionId !== null;

                    let cardStyle = surfaceCard;
                    if (showOutcome) {
                      if (isCorrect) {
                        cardStyle = darkMode
                          ? 'bg-emerald-950/50 border-emerald-500 text-emerald-200'
                          : 'bg-emerald-50 border-emerald-500 text-emerald-900';
                      } else if (isSelected) {
                        cardStyle = darkMode
                          ? 'bg-rose-950/50 border-rose-500 text-rose-200'
                          : 'bg-rose-50 border-rose-500 text-rose-900';
                      }
                    }

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={showOutcome}
                        onClick={() => handleSelectQuizOption(opt)}
                        className={`w-full p-3.5 rounded-2xl border-2 text-left flex items-center justify-between gap-3 transition-all cursor-pointer active:scale-[0.99] ${cardStyle}`}
                      >
                        <div className="min-w-0">
                          {quizDirection === 'jpn-to-ind' ? (
                            <p className="text-sm font-black">{opt.arti}</p>
                          ) : (
                            <div>
                              <p className="text-sm font-black">{opt.kanji}</p>
                              <p className="text-xs font-semibold opacity-80">
                                {opt.hiragana}
                                {showRomaji && ` · ${opt.romaji}`}
                              </p>
                            </div>
                          )}
                        </div>
                        {showOutcome && isCorrect && (
                          <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                        )}
                        {showOutcome && isSelected && !isCorrect && (
                          <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <AnimatePresence>
                  {selectedOptionId !== null && (
                    <motion.button
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      type="button"
                      onClick={handleNextQuizQuestion}
                      className="w-full py-3 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
                    >
                      <span>
                        {quizIndex + 1 >= quizQuestions.length ? 'Lihat Hasil Kuis' : 'Soal Berikutnya'}
                      </span>
                      <ChevronRight className="w-4 h-4" />
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default ExtraVocabHub;
