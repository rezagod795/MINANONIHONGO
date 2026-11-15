import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Volume2,
  BookOpen,
  CheckCircle2,
  XCircle,
  RotateCcw,
  ChevronRight,
  Search,
  HelpCircle,
  Lightbulb,
  Puzzle,
  Trophy,
  Flame,
  Eye,
  EyeOff,
  Check,
  Sparkles,
  Trash2,
  Shuffle,
  Award,
} from 'lucide-react';
import {
  GRAMMAR_PATTERNS,
  GRAMMAR_QUIZ_ITEMS,
  PARTICLE_QUIZ_LEVELS,
  SCRAMBLE_LEVELS,
  SENTENCE_SCRAMBLE_ITEMS,
  GrammarCategory,
  GrammarQuizItem,
  ScrambleToken,
  SentenceScrambleItem,
} from '../data/bunpou_data';

export type BunpouTab = 'grammar' | 'quiz' | 'scramble';

interface BunpouHubProps {
  darkMode: boolean;
  onBack: () => void;
  speakJapanese: (text: string) => void;
  playSfx: (type: 'click' | 'correct' | 'wrong' | 'win' | 'levelup' | 'streak') => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  initialTab?: BunpouTab;
  onEarnXp?: (xp: number, reason?: string) => void;
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const BunpouHub: React.FC<BunpouHubProps> = ({
  darkMode,
  onBack,
  speakJapanese,
  playSfx,
  showToast,
  initialTab = 'grammar',
  onEarnXp,
}) => {
  const [activeTab, setActiveTab] = useState<BunpouTab>(initialTab);
  const [showRomaji, setShowRomaji] = useState<boolean>(true);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // ==========================================
  // TAB 1: RINGKASAN TATA BAHASA & PARTIKEL
  // ==========================================
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | GrammarCategory>('all');
  const [masteredIds, setMasteredIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('minanihongo_bunpou_mastered');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('minanihongo_bunpou_mastered', JSON.stringify(masteredIds));
    } catch {}
  }, [masteredIds]);

  const toggleMastered = (id: string) => {
    playSfx('click');
    setMasteredIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const filteredPatterns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GRAMMAR_PATTERNS.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.formula.toLowerCase().includes(q) ||
        p.examples.some(
          (ex) =>
            ex.jpn.toLowerCase().includes(q) ||
            ex.romaji.toLowerCase().includes(q) ||
            ex.ind.toLowerCase().includes(q)
        )
      );
    });
  }, [searchQuery, categoryFilter]);

  // ==========================================
  // TAB 2: KUIS PARTIKEL BERLEVEL (LEVEL 1–10)
  // ==========================================
  const [selectedQuizLevel, setSelectedQuizLevel] = useState<number | 'all' | null>(null);
  const [quizBestScores, setQuizBestScores] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem('minanihongo_bunpou_quiz_scores');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [quizDeck, setQuizDeck] = useState<GrammarQuizItem[]>([]);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizSelected, setQuizSelected] = useState<string | null>(null);
  const [quizScore, setQuizScore] = useState(0);
  const [quizStreak, setQuizStreak] = useState(0);
  const [quizCompleted, setQuizCompleted] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('minanihongo_bunpou_quiz_scores', JSON.stringify(quizBestScores));
    } catch {}
  }, [quizBestScores]);

  const startQuizLevel = (levelChoice: number | 'all') => {
    const pool =
      levelChoice === 'all'
        ? shuffleArray<GrammarQuizItem>(GRAMMAR_QUIZ_ITEMS).slice(0, 12)
        : shuffleArray<GrammarQuizItem>(
            GRAMMAR_QUIZ_ITEMS.filter((item) => item.level === levelChoice)
          );
    setSelectedQuizLevel(levelChoice);
    setQuizDeck(pool);
    setQuizIndex(0);
    setQuizSelected(null);
    setQuizScore(0);
    setQuizStreak(0);
    setQuizCompleted(false);
  };

  const activeLevelMeta = useMemo(() => {
    if (typeof selectedQuizLevel !== 'number') return null;
    return PARTICLE_QUIZ_LEVELS.find((l) => l.level === selectedQuizLevel) || null;
  }, [selectedQuizLevel]);

  const currentQuizItem = quizDeck[quizIndex];

  const shuffledQuizOptions = useMemo(() => {
    if (!currentQuizItem) return [];
    return shuffleArray<string>(currentQuizItem.options);
  }, [currentQuizItem]);

  const handleQuizAnswer = (option: string) => {
    if (quizSelected !== null || !currentQuizItem) return;
    setQuizSelected(option);

    const isCorrect = option === currentQuizItem.correct;
    if (isCorrect) {
      playSfx('correct');
      setQuizScore((prev) => prev + 1);
      setQuizStreak((prev) => prev + 1);
      onEarnXp?.(10, 'Jawaban kuis partikel benar');
      speakJapanese(currentQuizItem.fullSentenceJpn);
    } else {
      playSfx('wrong');
      setQuizStreak(0);
    }
  };

  const handleNextQuiz = () => {
    playSfx('click');
    if (quizIndex + 1 >= quizDeck.length) {
      setQuizCompleted(true);
      playSfx('win');
      const pct = Math.round((quizScore / Math.max(1, quizDeck.length)) * 100);
      if (selectedQuizLevel !== null) {
        const key = String(selectedQuizLevel);
        setQuizBestScores((prev) => ({
          ...prev,
          [key]: Math.max(prev[key] ?? 0, pct),
        }));
      }
      onEarnXp?.(25, 'Menyelesaikan sesi kuis partikel');
      showToast?.('Level kuis partikel selesai!', 'success');
    } else {
      setQuizIndex((prev) => prev + 1);
      setQuizSelected(null);
    }
  };

  const completedLevelsCount = useMemo(() => {
    return PARTICLE_QUIZ_LEVELS.filter((l) => (quizBestScores[String(l.level)] ?? 0) >= 75).length;
  }, [quizBestScores]);

  // ==========================================
  // TAB 3: SUSUN KALIMAT BERLEVEL (LEVEL 1–10)
  // ==========================================
  const [selectedScrambleLevel, setSelectedScrambleLevel] = useState<number | 'all' | null>(null);
  const [scrambleBestScores, setScrambleBestScores] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem('minanihongo_bunpou_scramble_scores');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [scrambleDeck, setScrambleDeck] = useState<SentenceScrambleItem[]>([]);
  const [scrambleIndex, setScrambleIndex] = useState(0);
  const [availableTokens, setAvailableTokens] = useState<ScrambleToken[]>([]);
  const [placedTokens, setPlacedTokens] = useState<ScrambleToken[]>([]);
  const [scrambleResult, setScrambleResult] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [scrambleScore, setScrambleScore] = useState(0);
  const [scrambleStreak, setScrambleStreak] = useState(0);
  const [scrambleCompleted, setScrambleCompleted] = useState(false);
  const [showGrammarHint, setShowGrammarHint] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('minanihongo_bunpou_scramble_scores', JSON.stringify(scrambleBestScores));
    } catch {}
  }, [scrambleBestScores]);

  const startScrambleLevel = (levelChoice: number | 'all') => {
    const pool =
      levelChoice === 'all'
        ? shuffleArray<SentenceScrambleItem>(SENTENCE_SCRAMBLE_ITEMS).slice(0, 10)
        : shuffleArray<SentenceScrambleItem>(
            SENTENCE_SCRAMBLE_ITEMS.filter((item) => item.level === levelChoice)
          );
    setSelectedScrambleLevel(levelChoice);
    setScrambleDeck(pool);
    setScrambleIndex(0);
    setScrambleScore(0);
    setScrambleStreak(0);
    setScrambleCompleted(false);
    setScrambleResult('idle');
  };

  const activeScrambleLevelMeta = useMemo(() => {
    if (typeof selectedScrambleLevel !== 'number') return null;
    return SCRAMBLE_LEVELS.find((l) => l.level === selectedScrambleLevel) || null;
  }, [selectedScrambleLevel]);

  const completedScrambleLevelsCount = useMemo(() => {
    return SCRAMBLE_LEVELS.filter((l) => (scrambleBestScores[String(l.level)] ?? 0) >= 80).length;
  }, [scrambleBestScores]);

  const currentScrambleItem = scrambleDeck[scrambleIndex];

  // Initialize shuffled token bank whenever scramble question changes
  useEffect(() => {
    if (!currentScrambleItem) return;
    let shuffled = shuffleArray<ScrambleToken>(currentScrambleItem.tokens);
    // Avoid starting already solved when possible
    if (
      shuffled.length > 1 &&
      shuffled.map((t) => t.id).join(',') === currentScrambleItem.tokens.map((t) => t.id).join(',')
    ) {
      shuffled = [...shuffled.slice(1), shuffled[0]];
    }
    setAvailableTokens(shuffled);
    setPlacedTokens([]);
    setScrambleResult('idle');
    setShowGrammarHint(false);
  }, [currentScrambleItem]);

  const handlePlaceToken = (token: ScrambleToken) => {
    if (scrambleResult !== 'idle') return;
    playSfx('click');
    setAvailableTokens((prev) => prev.filter((t) => t.id !== token.id));
    setPlacedTokens((prev) => [...prev, token]);
  };

  const handleRemoveToken = (token: ScrambleToken) => {
    if (scrambleResult !== 'idle') return;
    playSfx('click');
    setPlacedTokens((prev) => prev.filter((t) => t.id !== token.id));
    setAvailableTokens((prev) => [...prev, token]);
  };

  const handleResetScrambleTokens = () => {
    if (!currentScrambleItem || scrambleResult !== 'idle') return;
    playSfx('click');
    setAvailableTokens(shuffleArray<ScrambleToken>(currentScrambleItem.tokens));
    setPlacedTokens([]);
  };

  const handleCheckScramble = () => {
    if (!currentScrambleItem || placedTokens.length === 0 || scrambleResult !== 'idle') return;

    const userSentence = placedTokens.map((t) => t.jpn).join(' ').trim();
    const expectedDefault = currentScrambleItem.tokens.map((t) => t.jpn).join(' ').trim();
    const validOptions = currentScrambleItem.acceptedSentences
      ? [expectedDefault, ...currentScrambleItem.acceptedSentences]
      : [expectedDefault];

    const isCorrect = validOptions.includes(userSentence);
    if (isCorrect) {
      playSfx('correct');
      setScrambleResult('correct');
      setScrambleScore((prev) => prev + 1);
      setScrambleStreak((prev) => prev + 1);
      onEarnXp?.(15, 'Berhasil menyusun kalimat bahasa Jepang');
      speakJapanese(currentScrambleItem.tokens.map((t) => t.jpn).join(''));
    } else {
      playSfx('wrong');
      setScrambleResult('wrong');
      setScrambleStreak(0);
    }
  };

  const handleNextScramble = () => {
    playSfx('click');
    if (scrambleIndex + 1 >= scrambleDeck.length) {
      setScrambleCompleted(true);
      playSfx('win');
      const pct = Math.round((scrambleScore / Math.max(1, scrambleDeck.length)) * 100);
      if (selectedScrambleLevel !== null) {
        const key = String(selectedScrambleLevel);
        setScrambleBestScores((prev) => ({
          ...prev,
          [key]: Math.max(prev[key] ?? 0, pct),
        }));
      }
      onEarnXp?.(30, 'Menyelesaikan sesi latihan menyusun kalimat');
      showToast?.('Level susun kalimat selesai!', 'success');
    } else {
      setScrambleIndex((prev) => prev + 1);
    }
  };

  const surfaceCard = darkMode
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  const mutedText = darkMode ? 'text-slate-400' : 'text-slate-500';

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
            Tata Bahasa & Susun Kalimat
          </h1>
          <p className={`text-[11px] font-medium truncate ${mutedText}`}>
            文法・並べ替え · Pola Kalimat N5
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
              ? 'bg-sky-600 text-white border-sky-500'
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

      {/* Main Segmented Tab Bar */}
      <div
        className={`px-4 sm:px-6 pt-3 pb-2 border-b shrink-0 ${
          darkMode ? 'bg-slate-900/70 border-slate-800' : 'bg-white/80 border-slate-200'
        }`}
      >
        <div
          className={`grid grid-cols-3 p-1 rounded-2xl gap-1 ${
            darkMode ? 'bg-slate-800' : 'bg-slate-100'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              playSfx('click');
              setActiveTab('grammar');
            }}
            className={`min-h-[40px] px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'grammar'
                ? darkMode
                  ? 'bg-slate-950 text-sky-400 shadow-sm'
                  : 'bg-white text-sky-700 shadow-sm'
                : `${mutedText} hover:text-slate-900 dark:hover:text-white`
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Ringkasan</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playSfx('click');
              setActiveTab('quiz');
            }}
            className={`min-h-[40px] px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'quiz'
                ? darkMode
                  ? 'bg-slate-950 text-sky-400 shadow-sm'
                  : 'bg-white text-sky-700 shadow-sm'
                : `${mutedText} hover:text-slate-900 dark:hover:text-white`
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Kuis Partikel</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playSfx('click');
              setActiveTab('scramble');
            }}
            className={`min-h-[40px] px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'scramble'
                ? darkMode
                  ? 'bg-slate-950 text-sky-400 shadow-sm'
                  : 'bg-white text-sky-700 shadow-sm'
                : `${mutedText} hover:text-slate-900 dark:hover:text-white`
            }`}
          >
            <Puzzle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Susun Kalimat</span>
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {/* ============================================================ */}
        {/* TAB 1: RINGKASAN TATA BAHASA & PARTIKEL */}
        {/* ============================================================ */}
        {activeTab === 'grammar' && (
          <div className="space-y-4">
            {/* Search & Progress Summary */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${mutedText}`} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari partikel, pola (~たい, ~て), atau arti..."
                  className={`w-full min-h-[44px] pl-10 pr-4 py-2 rounded-2xl border text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-white placeholder-slate-500'
                      : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
                  }`}
                />
              </div>

              <div className={`text-xs font-semibold tabular-nums shrink-0 ${mutedText}`}>
                Dipahami: <span className={darkMode ? 'text-emerald-400 font-bold' : 'text-emerald-700 font-bold'}>{masteredIds.length}</span> / {GRAMMAR_PATTERNS.length} pola
              </div>
            </div>

            {/* Category Filter Buttons */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {[
                { id: 'all', label: 'Semua' },
                { id: 'particle', label: 'Partikel' },
                { id: 'verb', label: 'Kata Kerja' },
                { id: 'pattern', label: 'Pola Kalimat' },
                { id: 'adjective', label: 'Kata Sifat' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    playSfx('click');
                    setCategoryFilter(cat.id as any);
                  }}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    categoryFilter === cat.id
                      ? 'bg-sky-600 border-sky-500 text-white shadow-xs'
                      : darkMode
                      ? 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Grammar Pattern Cards */}
            {filteredPatterns.length === 0 ? (
              <div className={`rounded-3xl p-8 text-center border ${surfaceCard}`}>
                <p className="text-sm font-bold">Pola tata bahasa tidak ditemukan.</p>
                <p className={`text-xs mt-1 ${mutedText}`}>
                  Coba kata kunci lain seperti "は", "ます", atau "tempat".
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredPatterns.map((pattern) => {
                  const isMastered = masteredIds.includes(pattern.id);
                  return (
                    <article
                      key={pattern.id}
                      className={`rounded-3xl p-4 sm:p-5 border transition-colors ${surfaceCard}`}
                    >
                      {/* Clean Metadata Line (Zero Pill) */}
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className={`text-[11px] font-semibold flex items-center gap-1.5 ${mutedText}`}>
                          <span>{pattern.categoryLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{pattern.level}</span>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleMastered(pattern.id)}
                          className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1 border transition-colors cursor-pointer whitespace-nowrap ${
                            isMastered
                              ? darkMode
                                ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : darkMode
                              ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                              : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{isMastered ? 'Sudah Paham' : 'Tandai Paham'}</span>
                        </button>
                      </div>

                      <h2 className="text-base font-extrabold tracking-tight mb-2">
                        {pattern.title}
                      </h2>

                      {/* Formula Box */}
                      <div
                        className={`rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm font-bold mb-3 border ${
                          darkMode
                            ? 'bg-slate-950 border-slate-800 text-sky-300'
                            : 'bg-sky-50/70 border-sky-200 text-sky-900'
                        }`}
                      >
                        {pattern.formula}
                      </div>

                      <p className="text-xs sm:text-sm leading-relaxed mb-2">
                        {pattern.summary}
                      </p>

                      <p className={`text-xs leading-relaxed mb-3.5 ${mutedText}`}>
                        Catatan: {pattern.notes}
                      </p>

                      {/* Examples with Hairline Dividers */}
                      <div
                        className={`border-t pt-3 space-y-2.5 ${
                          darkMode ? 'border-slate-800' : 'border-slate-100'
                        }`}
                      >
                        {pattern.examples.map((ex, idx) => (
                          <div
                            key={`${pattern.id}-ex-${idx}`}
                            className="flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="text-sm font-bold leading-snug" translate="no">
                                {ex.jpn}
                              </p>
                              {showRomaji && (
                                <p className={`text-[11px] font-medium ${mutedText}`}>
                                  {ex.romaji}
                                </p>
                              )}
                              <p
                                className={`text-xs font-semibold ${
                                  darkMode ? 'text-slate-300' : 'text-slate-700'
                                }`}
                              >
                                {ex.ind}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                playSfx('click');
                                speakJapanese(ex.jpn);
                              }}
                              className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center border shrink-0 transition-colors cursor-pointer active:scale-95 ${
                                darkMode
                                  ? 'bg-slate-800 border-slate-700 text-sky-400 hover:bg-slate-700'
                                  : 'bg-slate-100 border-slate-200 text-sky-700 hover:bg-slate-200'
                              }`}
                              title="Dengarkan pelafalan kalimat"
                              aria-label={`Putar audio untuk ${ex.jpn}`}
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 2: KUIS PARTIKEL BERLEVEL (LEVEL 1–10) */}
        {/* ============================================================ */}
        {activeTab === 'quiz' && (
          <div className="space-y-4">
            {selectedQuizLevel === null ? (
              <>
                {/* Level Progression Summary Banner */}
                <div className={`rounded-2xl p-4 border flex items-center justify-between gap-3 ${surfaceCard}`}>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-sky-500">
                      Progres Kuis Partikel
                    </div>
                    <p className="text-sm font-bold mt-0.5">
                      {completedLevelsCount} dari {PARTICLE_QUIZ_LEVELS.length} Level Tuntas
                    </p>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      10 Level · {GRAMMAR_QUIZ_ITEMS.length} soal bertahap (Dasar hingga N4)
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      playSfx('click');
                      startQuizLevel('all');
                    }}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap active:scale-95"
                  >
                    <Shuffle className="w-4 h-4 shrink-0" />
                    <span>Acak Semua</span>
                  </button>
                </div>

                {/* 10 Level Cards Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PARTICLE_QUIZ_LEVELS.map((lvl) => {
                    const bestPct = quizBestScores[String(lvl.level)];
                    const isPassed = typeof bestPct === 'number' && bestPct >= 75;
                    const countInLevel = GRAMMAR_QUIZ_ITEMS.filter((i) => i.level === lvl.level).length;

                    const diffBadgeColor =
                      lvl.difficulty === 'Dasar'
                        ? darkMode
                          ? 'text-emerald-400'
                          : 'text-emerald-700'
                        : lvl.difficulty === 'Menengah'
                        ? darkMode
                          ? 'text-amber-400'
                          : 'text-amber-700'
                        : darkMode
                        ? 'text-rose-400'
                        : 'text-rose-700';

                    return (
                      <button
                        key={lvl.level}
                        type="button"
                        onClick={() => {
                          playSfx('click');
                          startQuizLevel(lvl.level);
                        }}
                        className={`text-left rounded-2xl p-3.5 border transition-all cursor-pointer active:scale-[0.98] flex items-start gap-3 ${
                          isPassed
                            ? darkMode
                              ? 'bg-slate-900 border-emerald-500/50 hover:border-emerald-400'
                              : 'bg-white border-emerald-300 hover:border-emerald-500'
                            : darkMode
                            ? 'bg-slate-900 border-slate-800 hover:border-sky-500'
                            : 'bg-white border-slate-200 hover:border-sky-500'
                        }`}
                      >
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0 tabular-nums ${
                            isPassed
                              ? 'bg-emerald-500 text-slate-950'
                              : darkMode
                              ? 'bg-slate-800 text-sky-400'
                              : 'bg-sky-50 text-sky-700'
                          }`}
                        >
                          {isPassed ? <Check className="w-5 h-5" /> : `L${lvl.level}`}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold truncate">
                              Level {lvl.level}: {lvl.title}
                            </span>
                            {typeof bestPct === 'number' && (
                              <span
                                className={`text-[11px] font-extrabold tabular-nums shrink-0 ${
                                  isPassed ? 'text-emerald-500' : 'text-sky-500'
                                }`}
                              >
                                {bestPct}%
                              </span>
                            )}
                          </div>

                          <p className="text-xs font-bold text-sky-500 truncate" translate="no">
                            {lvl.focusParticles}
                          </p>

                          <p className={`text-[11px] leading-snug line-clamp-2 ${mutedText}`}>
                            {lvl.description}
                          </p>

                          <div className={`text-[10px] font-bold flex items-center gap-1.5 pt-0.5 ${mutedText}`}>
                            <span className={diffBadgeColor}>{lvl.difficulty}</span>
                            <span>·</span>
                            <span className="tabular-nums">{countInLevel} Soal</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                {/* Active Level Header & Live Metrics */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        playSfx('click');
                        setSelectedQuizLevel(null);
                      }}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        darkMode
                          ? 'bg-slate-900 border-slate-800 text-slate-200 hover:bg-slate-800'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Pilih Level</span>
                    </button>

                    <div className="min-w-0">
                      <span className="text-xs font-extrabold truncate block">
                        {selectedQuizLevel === 'all'
                          ? 'Mode Acak Semua Level'
                          : `Level ${selectedQuizLevel}: ${activeLevelMeta?.title ?? ''}`}
                      </span>
                    </div>
                  </div>

                  <div className={`text-xs font-bold tabular-nums flex items-center gap-3 ${mutedText}`}>
                    <span>
                      Skor: <strong className={darkMode ? 'text-white' : 'text-slate-900'}>{quizScore}</strong>/{quizDeck.length}
                    </span>
                    <span className="flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-amber-500" />
                      <span>{quizStreak}</span>
                    </span>
                  </div>
                </div>

                {quizCompleted ? (
                  <div className={`rounded-3xl p-6 sm:p-8 border text-center space-y-4 ${surfaceCard}`}>
                    <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-lg">
                      <Trophy className="w-8 h-8" />
                    </div>
                    <div>
                      <h2 className="text-xl font-extrabold">
                        {selectedQuizLevel === 'all'
                          ? 'Tantangan Acak Selesai'
                          : `Level ${selectedQuizLevel} Selesai`}
                      </h2>
                      <p className={`text-sm mt-1 ${mutedText}`}>
                        Skor akhir Anda{' '}
                        <span className="font-bold text-sky-500 tabular-nums">
                          {quizScore} dari {quizDeck.length}
                        </span>{' '}
                        ({Math.round((quizScore / Math.max(1, quizDeck.length)) * 100)}%)
                      </p>
                      {typeof selectedQuizLevel === 'number' &&
                        Math.round((quizScore / Math.max(1, quizDeck.length)) * 100) >= 75 && (
                          <p className="text-xs font-bold text-emerald-500 mt-1.5 flex items-center justify-center gap-1">
                            <Award className="w-4 h-4" />
                            <span>Level dikuasai! (+25 XP Bonus)</span>
                          </p>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
                      {typeof selectedQuizLevel === 'number' &&
                        selectedQuizLevel < PARTICLE_QUIZ_LEVELS.length && (
                          <button
                            type="button"
                            onClick={() => {
                              playSfx('click');
                              startQuizLevel(selectedQuizLevel + 1);
                            }}
                            className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                          >
                            <span>Lanjut Level {selectedQuizLevel + 1}</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        )}

                      <button
                        type="button"
                        onClick={() => {
                          playSfx('click');
                          startQuizLevel(selectedQuizLevel);
                        }}
                        className={`min-h-[44px] px-5 py-2.5 rounded-2xl border text-sm font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                          typeof selectedQuizLevel === 'number' &&
                          selectedQuizLevel < PARTICLE_QUIZ_LEVELS.length
                            ? darkMode
                              ? 'bg-slate-800 border-slate-700 text-white hover:bg-slate-700'
                              : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
                            : 'bg-sky-600 hover:bg-sky-500 border-sky-500 text-white'
                        }`}
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Ulangi Level</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          playSfx('click');
                          setSelectedQuizLevel(null);
                        }}
                        className={`min-h-[44px] px-5 py-2.5 rounded-2xl border text-sm font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                          darkMode
                            ? 'bg-slate-800 border-slate-700 text-white hover:bg-slate-700'
                            : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
                        }`}
                      >
                        <span>Daftar Level</span>
                      </button>
                    </div>
                  </div>
                ) : currentQuizItem ? (
                  <div className={`rounded-3xl p-5 sm:p-6 border space-y-5 ${surfaceCard}`}>
                    {/* Progress Header */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                        <span className={mutedText}>
                          Soal {quizIndex + 1} dari {quizDeck.length}
                        </span>
                        <span className={mutedText}>{currentQuizItem.blankLabel}</span>
                      </div>
                      <div className={`w-full h-2 rounded-full overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
                        <div
                          className="h-full bg-sky-600 transition-all duration-300"
                          style={{ width: `${((quizIndex + 1) / quizDeck.length) * 100}%` }}
                        />
                      </div>
                    </div>

                    {/* Sentence Prompt */}
                    <div
                      className={`rounded-2xl p-4 sm:p-5 border text-center space-y-2 ${
                        darkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <p className="text-lg sm:text-xl font-extrabold leading-relaxed tracking-wide" translate="no">
                        {currentQuizItem.beforeBlank && <span>{currentQuizItem.beforeBlank} </span>}
                        <span
                          className={`inline-flex items-center justify-center min-w-[54px] px-2.5 py-0.5 mx-1 rounded-xl border-2 font-black ${
                            quizSelected === null
                              ? darkMode
                                ? 'border-sky-500/60 bg-sky-950/50 text-sky-300'
                                : 'border-sky-400 bg-sky-50 text-sky-700'
                              : quizSelected === currentQuizItem.correct
                              ? darkMode
                                ? 'border-emerald-500 bg-emerald-950/60 text-emerald-300'
                                : 'border-emerald-500 bg-emerald-50 text-emerald-700'
                              : darkMode
                              ? 'border-rose-500 bg-rose-950/60 text-rose-300'
                              : 'border-rose-500 bg-rose-50 text-rose-700'
                          }`}
                        >
                          {quizSelected !== null ? currentQuizItem.correct : '___'}
                        </span>
                        <span> {currentQuizItem.afterBlank}</span>
                      </p>

                      {showRomaji && (
                        <p className={`text-xs font-medium ${mutedText}`}>
                          {currentQuizItem.romajiHint}
                        </p>
                      )}

                      <p className="text-xs sm:text-sm font-bold pt-1">
                        “{currentQuizItem.ind}”
                      </p>
                    </div>

                    {/* 4 Options Grid */}
                    <div className="grid grid-cols-2 gap-2.5">
                      {shuffledQuizOptions.map((option) => {
                        const isAnswered = quizSelected !== null;
                        const isThisSelected = quizSelected === option;
                        const isCorrectOpt = option === currentQuizItem.correct;

                        let btnStyle = darkMode
                          ? 'bg-slate-800 border-slate-700 text-white hover:border-sky-500'
                          : 'bg-white border-slate-200 text-slate-900 hover:border-sky-500';

                        if (isAnswered) {
                          if (isCorrectOpt) {
                            btnStyle = darkMode
                              ? 'bg-emerald-950/70 border-emerald-500 text-emerald-300'
                              : 'bg-emerald-50 border-emerald-500 text-emerald-800';
                          } else if (isThisSelected) {
                            btnStyle = darkMode
                              ? 'bg-rose-950/70 border-rose-500 text-rose-300'
                              : 'bg-rose-50 border-rose-500 text-rose-800';
                          } else {
                            btnStyle = darkMode
                              ? 'bg-slate-900 border-slate-800 text-slate-500 opacity-60'
                              : 'bg-slate-50 border-slate-200 text-slate-400 opacity-60';
                          }
                        }

                        return (
                          <button
                            key={option}
                            type="button"
                            disabled={isAnswered}
                            onClick={() => handleQuizAnswer(option)}
                            className={`min-h-[52px] px-4 py-3 rounded-2xl border-2 text-base font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] ${btnStyle}`}
                            translate="no"
                          >
                            <span>{option}</span>
                            {isAnswered && isCorrectOpt && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                            {isAnswered && isThisSelected && !isCorrectOpt && <XCircle className="w-4 h-4 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>

                    {/* Explanation & Next Button after answering */}
                    <AnimatePresence>
                      {quizSelected !== null && (
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.18 }}
                          className={`rounded-2xl p-4 border space-y-3 ${
                            quizSelected === currentQuizItem.correct
                              ? darkMode
                                ? 'bg-emerald-950/40 border-emerald-800'
                                : 'bg-emerald-50 border-emerald-200'
                              : darkMode
                              ? 'bg-rose-950/40 border-rose-800'
                              : 'bg-rose-50 border-rose-200'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 text-xs font-extrabold">
                                {quizSelected === currentQuizItem.correct ? (
                                  <>
                                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                    <span className={darkMode ? 'text-emerald-300' : 'text-emerald-800'}>
                                      Tepat! (+10 XP)
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                                    <span className={darkMode ? 'text-rose-300' : 'text-rose-800'}>
                                      Kurang tepat · Jawaban benar: {currentQuizItem.correct}
                                    </span>
                                  </>
                                )}
                              </div>
                              <p className="text-xs leading-relaxed">
                                {currentQuizItem.explanation}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => speakJapanese(currentQuizItem.fullSentenceJpn)}
                              className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center border shrink-0 cursor-pointer ${
                                darkMode
                                  ? 'bg-slate-900 border-slate-700 text-sky-400'
                                  : 'bg-white border-slate-200 text-sky-700'
                              }`}
                              title="Dengarkan kalimat lengkap"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={handleNextQuiz}
                            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
                          >
                            <span>
                              {quizIndex + 1 >= quizDeck.length ? 'Lihat Hasil Kuis' : 'Soal Berikutnya'}
                            </span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ) : null}
              </>
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 3: SUSUN KALIMAT BERLEVEL (LEVEL 1–10) */}
        {/* ============================================================ */}
        {activeTab === 'scramble' && (
          <div className="space-y-4">
            {selectedScrambleLevel === null ? (
              <>
                {/* Scramble Level Progression Banner */}
                <div className={`rounded-2xl p-4 border flex items-center justify-between gap-3 ${surfaceCard}`}>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-500">
                      Progres Susun Kalimat
                    </div>
                    <p className="text-sm font-bold mt-0.5">
                      {completedScrambleLevelsCount} dari {SCRAMBLE_LEVELS.length} Level Tuntas
                    </p>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      10 Level · {SENTENCE_SCRAMBLE_ITEMS.length} kalimat bertahap (S–O–V hingga N4)
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      playSfx('click');
                      startScrambleLevel('all');
                    }}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap active:scale-95"
                  >
                    <Shuffle className="w-4 h-4 shrink-0" />
                    <span>Acak Semua</span>
                  </button>
                </div>

                {/* 10 Level Cards Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {SCRAMBLE_LEVELS.map((lvl) => {
                    const bestPct = scrambleBestScores[String(lvl.level)];
                    const isPassed = typeof bestPct === 'number' && bestPct >= 80;
                    const countInLevel = SENTENCE_SCRAMBLE_ITEMS.filter((i) => i.level === lvl.level).length;

                    const diffBadgeColor =
                      lvl.difficulty === 'Dasar'
                        ? darkMode
                          ? 'text-emerald-400'
                          : 'text-emerald-700'
                        : lvl.difficulty === 'Menengah'
                        ? darkMode
                          ? 'text-amber-400'
                          : 'text-amber-700'
                        : darkMode
                        ? 'text-rose-400'
                        : 'text-rose-700';

                    return (
                      <button
                        key={lvl.level}
                        type="button"
                        onClick={() => {
                          playSfx('click');
                          startScrambleLevel(lvl.level);
                        }}
                        className={`text-left rounded-2xl p-3.5 border transition-all cursor-pointer active:scale-[0.98] flex items-start gap-3 ${
                          isPassed
                            ? darkMode
                              ? 'bg-slate-900 border-emerald-500/50 hover:border-emerald-400'
                              : 'bg-white border-emerald-300 hover:border-emerald-500'
                            : darkMode
                            ? 'bg-slate-900 border-slate-800 hover:border-emerald-500'
                            : 'bg-white border-slate-200 hover:border-emerald-500'
                        }`}
                      >
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0 tabular-nums ${
                            isPassed
                              ? 'bg-emerald-500 text-slate-950'
                              : darkMode
                              ? 'bg-slate-800 text-emerald-400'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {isPassed ? <Check className="w-5 h-5" /> : `L${lvl.level}`}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold truncate">
                              Level {lvl.level}: {lvl.title}
                            </span>
                            {typeof bestPct === 'number' && (
                              <span
                                className={`text-[11px] font-extrabold tabular-nums shrink-0 ${
                                  isPassed ? 'text-emerald-500' : 'text-sky-500'
                                }`}
                              >
                                {bestPct}%
                              </span>
                            )}
                          </div>

                          <p className="text-xs font-bold text-emerald-500 truncate" translate="no">
                            {lvl.focusPattern}
                          </p>

                          <p className={`text-[11px] leading-snug line-clamp-2 ${mutedText}`}>
                            {lvl.description}
                          </p>

                          <div className={`text-[10px] font-bold flex items-center gap-1.5 pt-0.5 ${mutedText}`}>
                            <span className={diffBadgeColor}>{lvl.difficulty}</span>
                            <span>·</span>
                            <span className="tabular-nums">{countInLevel} Kalimat</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                {/* Active Level Header & Live Stats */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        playSfx('click');
                        setSelectedScrambleLevel(null);
                      }}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        darkMode
                          ? 'bg-slate-900 border-slate-800 text-slate-200 hover:bg-slate-800'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Pilih Level</span>
                    </button>

                    <div className="min-w-0">
                      <span className="text-xs font-extrabold truncate block">
                        {selectedScrambleLevel === 'all'
                          ? 'Mode Acak Semua Level'
                          : `Level ${selectedScrambleLevel}: ${activeScrambleLevelMeta?.title ?? ''}`}
                      </span>
                    </div>
                  </div>

                  <div className={`text-xs font-bold tabular-nums flex items-center gap-3 ${mutedText}`}>
                    <span>
                      Benar: <strong className={darkMode ? 'text-white' : 'text-slate-900'}>{scrambleScore}</strong>/{scrambleDeck.length}
                    </span>
                    <span className="flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-amber-500" />
                      <span>{scrambleStreak}</span>
                    </span>
                  </div>
                </div>

                {scrambleCompleted ? (
                  <div className={`rounded-3xl p-6 sm:p-8 border text-center space-y-4 ${surfaceCard}`}>
                    <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg">
                      <Sparkles className="w-8 h-8" />
                    </div>
                    <div>
                      <h2 className="text-xl font-extrabold">
                        {selectedScrambleLevel === 'all'
                          ? 'Tantangan Acak Selesai'
                          : `Level ${selectedScrambleLevel} Selesai`}
                      </h2>
                      <p className={`text-sm mt-1 ${mutedText}`}>
                        Anda menyusun{' '}
                        <span className="font-bold text-emerald-500 tabular-nums">
                          {scrambleScore} dari {scrambleDeck.length}
                        </span>{' '}
                        kalimat dengan tepat ({Math.round((scrambleScore / Math.max(1, scrambleDeck.length)) * 100)}%).
                      </p>
                      {typeof selectedScrambleLevel === 'number' &&
                        Math.round((scrambleScore / Math.max(1, scrambleDeck.length)) * 100) >= 80 && (
                          <p className="text-xs font-bold text-emerald-500 mt-1.5 flex items-center justify-center gap-1">
                            <Award className="w-4 h-4" />
                            <span>Level dikuasai! (+30 XP Bonus)</span>
                          </p>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
                      {typeof selectedScrambleLevel === 'number' &&
                        selectedScrambleLevel < SCRAMBLE_LEVELS.length && (
                          <button
                            type="button"
                            onClick={() => {
                              playSfx('click');
                              startScrambleLevel(selectedScrambleLevel + 1);
                            }}
                            className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                          >
                            <span>Lanjut Level {selectedScrambleLevel + 1}</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        )}

                      <button
                        type="button"
                        onClick={() => {
                          playSfx('click');
                          startScrambleLevel(selectedScrambleLevel);
                        }}
                        className={`min-h-[44px] px-5 py-2.5 rounded-2xl border text-sm font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                          typeof selectedScrambleLevel === 'number' &&
                          selectedScrambleLevel < SCRAMBLE_LEVELS.length
                            ? darkMode
                              ? 'bg-slate-800 border-slate-700 text-white hover:bg-slate-700'
                              : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
                            : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-500 text-white'
                        }`}
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Ulangi Level</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          playSfx('click');
                          setSelectedScrambleLevel(null);
                        }}
                        className={`min-h-[44px] px-5 py-2.5 rounded-2xl border text-sm font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                          darkMode
                            ? 'bg-slate-800 border-slate-700 text-white hover:bg-slate-700'
                            : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
                        }`}
                      >
                        <span>Daftar Level</span>
                      </button>
                    </div>
                  </div>
                ) : currentScrambleItem ? (
                  <div className={`rounded-3xl p-5 sm:p-6 border space-y-5 ${surfaceCard}`}>
                    {/* Progress & Topic */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                        <span className={mutedText}>
                          Kalimat {scrambleIndex + 1} dari {scrambleDeck.length} · {currentScrambleItem.topic}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            playSfx('click');
                            setShowGrammarHint((prev) => !prev);
                          }}
                          className="text-sky-500 hover:text-sky-400 font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Lightbulb className="w-3.5 h-3.5" />
                          <span>{showGrammarHint ? 'Tutup Petunjuk' : 'Petunjuk Pola'}</span>
                        </button>
                      </div>
                      <div className={`w-full h-2 rounded-full overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
                        <div
                          className="h-full bg-emerald-500 transition-all duration-300"
                          style={{ width: `${((scrambleIndex + 1) / scrambleDeck.length) * 100}%` }}
                        />
                      </div>
                    </div>

                    {/* Target Indonesian Meaning */}
                    <div
                      className={`rounded-2xl p-4 border text-center space-y-1.5 ${
                        darkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <p className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
                        Susun menjadi kalimat bahasa Jepang:
                      </p>
                      <p className="text-base sm:text-lg font-extrabold leading-snug">
                        “{currentScrambleItem.ind}”
                      </p>
                      {showGrammarHint && (
                        <p className="text-xs font-semibold text-amber-500 pt-1">
                          {currentScrambleItem.grammarHint}
                        </p>
                      )}
                    </div>

                    {/* Assembly Answer Tray */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-bold ${mutedText}`}>Susunan Kalimat Anda:</span>
                        {placedTokens.length > 0 && scrambleResult === 'idle' && (
                          <button
                            type="button"
                            onClick={handleResetScrambleTokens}
                            className="text-xs font-bold text-rose-500 hover:text-rose-400 flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Ulangi</span>
                          </button>
                        )}
                      </div>

                      <div
                        className={`min-h-[86px] rounded-2xl p-3 border-2 border-dashed flex flex-wrap items-center gap-2 transition-colors ${
                          scrambleResult === 'correct'
                            ? darkMode
                              ? 'border-emerald-500 bg-emerald-950/30'
                              : 'border-emerald-500 bg-emerald-50/70'
                            : scrambleResult === 'wrong'
                            ? darkMode
                              ? 'border-rose-500 bg-rose-950/30'
                              : 'border-rose-500 bg-rose-50/70'
                            : darkMode
                            ? 'border-slate-700 bg-slate-950/60'
                            : 'border-slate-300 bg-slate-50/70'
                        }`}
                      >
                        {placedTokens.length === 0 ? (
                          <p className={`text-xs font-medium mx-auto ${mutedText}`}>
                            Ketuk potongan kata di bawah secara berurutan (S–O–V)
                          </p>
                        ) : (
                          placedTokens.map((token) => (
                            <button
                              key={`placed-${token.id}`}
                              type="button"
                              disabled={scrambleResult !== 'idle'}
                              onClick={() => handleRemoveToken(token)}
                              className={`min-h-[44px] px-3.5 py-2 rounded-xl border-2 text-left transition-transform active:scale-95 cursor-pointer ${
                                darkMode
                                  ? 'bg-sky-950 border-sky-500 text-white'
                                  : 'bg-sky-50 border-sky-500 text-sky-950'
                              }`}
                            >
                              <span className="block text-sm font-extrabold leading-tight" translate="no">
                                {token.jpn}
                              </span>
                              {showRomaji && (
                                <span className={`block text-[10px] font-medium ${mutedText}`}>
                                  {token.romaji}
                                </span>
                              )}
                            </button>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Word Bank */}
                    <div className="space-y-2">
                      <span className={`text-xs font-bold block ${mutedText}`}>Pilihan Kata:</span>
                      <div className="flex flex-wrap gap-2 min-h-[54px]">
                        {availableTokens.map((token) => (
                          <button
                            key={`bank-${token.id}`}
                            type="button"
                            disabled={scrambleResult !== 'idle'}
                            onClick={() => handlePlaceToken(token)}
                            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left transition-all active:scale-95 cursor-pointer ${
                              darkMode
                                ? 'bg-slate-800 border-slate-700 text-white hover:border-sky-400'
                                : 'bg-white border-slate-200 text-slate-900 hover:border-sky-500 shadow-xs'
                            }`}
                          >
                            <span className="block text-sm font-extrabold leading-tight" translate="no">
                              {token.jpn}
                            </span>
                            {showRomaji && (
                              <span className={`block text-[10px] font-medium ${mutedText}`}>
                                {token.romaji}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Action Button / Result Feedback */}
                    {scrambleResult === 'idle' ? (
                      <button
                        type="button"
                        disabled={availableTokens.length > 0 || placedTokens.length === 0}
                        onClick={handleCheckScramble}
                        className="w-full min-h-[48px] py-3 px-4 rounded-2xl bg-sky-600 hover:bg-sky-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98]"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {availableTokens.length > 0
                            ? `Pilih ${availableTokens.length} kata lagi untuk memeriksa`
                            : 'Periksa Susunan Kalimat'}
                        </span>
                      </button>
                    ) : (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`rounded-2xl p-4 border space-y-3 ${
                          scrambleResult === 'correct'
                            ? darkMode
                              ? 'bg-emerald-950/40 border-emerald-800'
                              : 'bg-emerald-50 border-emerald-200'
                            : darkMode
                            ? 'bg-rose-950/40 border-rose-800'
                            : 'bg-rose-50 border-rose-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-extrabold">
                              {scrambleResult === 'correct' ? (
                                <>
                                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                                  <span className={darkMode ? 'text-emerald-300' : 'text-emerald-800'}>
                                    Susunan Sempurna! (+15 XP)
                                  </span>
                                </>
                              ) : (
                                <>
                                  <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                                  <span className={darkMode ? 'text-rose-300' : 'text-rose-800'}>
                                    Urutan belum tepat
                                  </span>
                                </>
                              )}
                            </div>

                            <p className="text-sm font-extrabold pt-0.5" translate="no">
                              {currentScrambleItem.tokens.map((t) => t.jpn).join(' ')}。
                            </p>
                            {showRomaji && (
                              <p className={`text-[11px] font-medium ${mutedText}`}>
                                {currentScrambleItem.romajiFull}
                              </p>
                            )}
                            <p className="text-xs leading-relaxed pt-1">
                              {currentScrambleItem.explanation}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              speakJapanese(currentScrambleItem.tokens.map((t) => t.jpn).join(''))
                            }
                            className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center border shrink-0 cursor-pointer ${
                              darkMode
                                ? 'bg-slate-900 border-slate-700 text-sky-400'
                                : 'bg-white border-slate-200 text-sky-700'
                            }`}
                            title="Dengarkan pelafalan kalimat"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={handleNextScramble}
                          className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
                        >
                          <span>
                            {scrambleIndex + 1 >= scrambleDeck.length
                              ? 'Lihat Ringkasan Latihan'
                              : 'Kalimat Berikutnya'}
                          </span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </motion.div>
                    )}
                  </div>
                ) : null}
              </>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
};
export default BunpouHub;
