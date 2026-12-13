import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  User, 
  Calendar, 
  Mail, 
  ArrowLeft,
  KeyRound, 
  Eye,
  EyeOff,
  CheckCircle2, 
  AlertCircle, 
  ArrowRight, 
  RefreshCw, 
  Send, 
  ShieldCheck
} from 'lucide-react';
import { AdminContactCorner } from './AdminContactCorner';

export interface RegisteredUserProfile {
  id?: string;
  name: string;
  age: number;
  contact: string;
  contactType: 'email' | 'phone';
  registeredAt: string;
  verified: boolean;
  xp?: number;
  profileLevel?: number;
}

interface RegistrationModalProps {
  isOpen: boolean;
  onSuccess: (profile: RegisteredUserProfile) => void;
  onClose?: () => void;
  darkMode?: boolean;
}

export const RegistrationModal: React.FC<RegistrationModalProps> = ({
  isOpen,
  onSuccess,
  onClose,
  darkMode = false,
}) => {
  const [step, setStep] = useState<'form' | 'otp' | 'success'>('form');
  const [name, setName] = useState('');
  const [age, setAge] = useState<string>('');
  const contactType: 'email' | 'phone' = 'email';
  const [contact, setContact] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  // OTP States
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [countdown, setCountdown] = useState<number>(60);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Countdown timer for resending OTP
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (step === 'otp' && countdown > 0) {
      timer = setInterval(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [step, countdown]);

  // Sinkronisasi Tombol Kembali HP (Android gesture/back button & browser popstate) dengan Tombol Kembali Aplikasi
  useEffect(() => {
    if (!isOpen || step === 'success') return;

    // Push history state khusus untuk step modal saat ini
    const historyState = { minanihongo_modal: 'registration', step };
    window.history.pushState(historyState, '');

    const handlePopState = () => {
      // Ketika tombol kembali di HP ditekan oleh user
      if (step === 'otp') {
        setStep('form');
        setErrorMessage(null);
        setInfoMessage(null);
      } else if (step === 'form') {
        onClose?.();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isOpen, step, onClose]);

  // Fungsi tombol kembali aplikasi (berfungsi sama persis dengan tombol kembali HP)
  const handleGoBack = () => {
    if (step === 'otp') {
      setStep('form');
      setErrorMessage(null);
      setInfoMessage(null);
      if (window.history.state?.step === 'otp') {
        window.history.back();
      }
    } else if (step === 'form') {
      if (window.history.state?.minanihongo_modal === 'registration') {
        window.history.back();
      }
      onClose?.();
    }
  };

  if (!isOpen) return null;

  // Step 1: Submit Form & Generate OTP
  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    // Validation
    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length < 2) {
      setErrorMessage('Silakan masukkan nama lengkap atau nama panggilan (minimal 2 huruf).');
      return;
    }

    const parsedAge = parseInt(age, 10);
    if (isNaN(parsedAge) || parsedAge < 5 || parsedAge > 100) {
      setErrorMessage('Silakan masukkan usia yang valid (5 - 100 tahun).');
      return;
    }

    const trimmedContact = contact.trim();
    if (contactType === 'email') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(trimmedContact)) {
        setErrorMessage('Silakan masukkan alamat Gmail / Email yang valid (contoh: namaanda@gmail.com).');
        return;
      }
    } else {
      const phoneRegex = /^[0-9+]{8,16}$/;
      if (!phoneRegex.test(trimmedContact.replace(/[\s-]/g, ''))) {
        setErrorMessage('Silakan masukkan nomor HP yang valid (contoh: 081234567890 atau +6281234567890).');
        return;
      }
    }

    if (!password || password.length < 6) {
      setErrorMessage('Password minimal 6 karakter.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Konfirmasi password tidak sama dengan password.');
      return;
    }

    setIsSendingOtp(true);

    try {
      const response = await fetch('/api/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          age: parsedAge,
          contact: trimmedContact,
          type: contactType,
          password,
        })
      });

      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        setErrorMessage(
          data?.error ||
            'Gagal mengirim kode OTP ke kontak Anda. Pastikan Email/Nomor HP aktif atau coba lagi.'
        );
        return;
      }

      setOtpDigits(['', '', '', '', '', '']);
      setStep('otp');
      setCountdown(60);
      setInfoMessage(
        data.message ||
          (contactType === 'email'
            ? `Kode OTP telah dikirim ke ${trimmedContact}. Silakan periksa kotak masuk atau folder Spam.`
            : `Kode OTP 6-digit telah dikirim ke nomor HP ${trimmedContact}.`)
      );

      // Auto-focus first OTP input after state update
      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 300);
    } catch {
      setErrorMessage('Tidak dapat terhubung ke server untuk mengirim OTP. Silakan coba lagi.');
    } finally {
      setIsSendingOtp(false);
    }
  };

  // Handle OTP digit changes
  const handleOtpChange = (index: number, value: string) => {
    // Only accept numeric characters
    const cleaned = value.replace(/[^0-9]/g, '');
    if (!cleaned && value !== '') return;

    const newDigits = [...otpDigits];

    if (cleaned.length > 1) {
      // Pasted multi-digit OTP
      const pastedChars = cleaned.slice(0, 6).split('');
      pastedChars.forEach((char, i) => {
        if (i < 6) newDigits[i] = char;
      });
      setOtpDigits(newDigits);
      const nextIndex = Math.min(pastedChars.length, 5);
      otpInputRefs.current[nextIndex]?.focus();
    } else {
      newDigits[index] = cleaned;
      setOtpDigits(newDigits);

      if (cleaned && index < 5) {
        otpInputRefs.current[index + 1]?.focus();
      }
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!otpDigits[index] && index > 0) {
        otpInputRefs.current[index - 1]?.focus();
      }
    }
  };

  // Step 2: Verify OTP via server
  const handleVerifyOtp = async () => {
    const enteredOtp = otpDigits.join('');
    setErrorMessage(null);

    if (enteredOtp.length !== 6) {
      setErrorMessage('Silakan masukkan 6 digit kode OTP secara lengkap.');
      return;
    }

    setIsVerifying(true);
    try {
      const verifyRes = await fetch('/api/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          age: parseInt(age, 10),
          contact: contact.trim(),
          type: contactType,
          otp: enteredOtp
        })
      });

      const verifyData = await verifyRes.json().catch(() => null);
      if (!verifyRes.ok || !verifyData?.success || !verifyData?.account) {
        setErrorMessage(
          verifyData?.error || 'Kode OTP tidak sesuai atau sudah kedaluwarsa. Silakan periksa kembali kode Anda.'
        );
        return;
      }

      const savedProfile: RegisteredUserProfile = verifyData.account;

      // 1. Kirim data pendaftar ke Gmail Admin via Server (SMTP / Resend / FormSubmit dengan deduplikasi)
      fetch('/api/notify-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(savedProfile)
      }).catch((err) => console.warn('Server notify-admin error:', err));

      // 3. Simpan data sesi aktif & cadangan lokal diam-diam
      localStorage.setItem('minanihongo_registered_user', JSON.stringify(savedProfile));
      localStorage.setItem('minanihongo_registered_name', savedProfile.name);
      try {
        const existingAccountsStr = localStorage.getItem('minanihongo_local_accounts') || '[]';
        let existingAccounts: any[] = [];
        try {
          existingAccounts = JSON.parse(existingAccountsStr);
          if (!Array.isArray(existingAccounts)) existingAccounts = [];
        } catch {}
        const existsIndex = existingAccounts.findIndex((acc: any) =>
          acc.contact?.toLowerCase() === savedProfile.contact.toLowerCase() ||
          (acc.email && acc.email.toLowerCase() === savedProfile.contact.toLowerCase())
        );
        if (existsIndex >= 0) {
          existingAccounts[existsIndex] = savedProfile;
        } else {
          existingAccounts.push(savedProfile);
        }
        localStorage.setItem('minanihongo_local_accounts', JSON.stringify(existingAccounts));
      } catch {}

      setInfoMessage(null);
      setPassword('');
      setConfirmPassword('');
      setStep('success');

      // 4. Delay transition to let user see the success checkmark
      setTimeout(() => {
        onSuccess(savedProfile);
      }, 1500);
    } catch {
      setErrorMessage('Tidak dapat terhubung ke server untuk memverifikasi OTP. Silakan coba lagi.');
    } finally {
      setIsVerifying(false);
    }
  };

  // Floating Sakura Petals for Registration screen
  const regPetals = [
    { id: 1, left: '5%', delay: 0, duration: 7.0, size: 18, rotate: 35 },
    { id: 2, left: '18%', delay: 1.8, duration: 7.8, size: 16, rotate: -20 },
    { id: 3, left: '38%', delay: 0.9, duration: 8.5, size: 22, rotate: 55 },
    { id: 4, left: '65%', delay: 2.5, duration: 7.2, size: 15, rotate: -45 },
    { id: 5, left: '82%', delay: 1.2, duration: 8.0, size: 20, rotate: 30 },
    { id: 6, left: '94%', delay: 3.0, duration: 7.5, size: 14, rotate: -35 },
  ];

  return (
    <div className="fixed inset-0 z-[90] flex flex-col items-center justify-between select-none overflow-y-auto overflow-x-hidden p-4">
      {/* Background Image: Twilight Sunset Japanese Scenery (Gunung Fuji, Torii, Pagoda, Danau) */}
      <div
        className="fixed inset-0 bg-cover bg-center bg-no-repeat z-0"
        style={{
          backgroundImage: `url('/sunset_fuji_reg.jpg'), url('/login_fuji_bg.jpg')`,
          backgroundColor: '#0b162c',
        }}
      >
        {/* Soft Transparent Overlay for Bright Scenic Visibility */}
        <div className="absolute inset-0 bg-black/15" />
      </div>

      {/* Floating Animated Sakura Petals */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-10">
        {regPetals.map((petal) => (
          <motion.div
            key={petal.id}
            initial={{ y: -40, x: 0, opacity: 0, rotate: 0 }}
            animate={{
              y: ['0vh', '110vh'],
              x: [0, 20, -15, 25, 0],
              opacity: [0, 0.9, 0.85, 0],
              rotate: [0, petal.rotate, petal.rotate * 2, petal.rotate * 3],
            }}
            transition={{
              duration: petal.duration,
              delay: petal.delay,
              repeat: Infinity,
              ease: 'linear',
            }}
            style={{
              left: petal.left,
              width: petal.size,
              height: petal.size,
            }}
            className="absolute"
          >
            <svg viewBox="0 0 30 30" fill="none" className="w-full h-full drop-shadow-sm">
              <path
                d="M15 2 C8 7, 3 15, 6 22 C9 28, 15 28, 18 24 C21 28, 27 27, 27 20 C27 13, 20 5, 15 2 Z"
                fill="#fbcfe8"
                fillOpacity="0.85"
                stroke="#f472b6"
                strokeWidth="0.8"
              />
            </svg>
          </motion.div>
        ))}
      </div>

      {/* Tombol Kembali di Pojok Kiri Atas (Sinkron Tombol HP & Navigasi Kembali) */}
      {step !== 'success' && (
        <button
          type="button"
          id="registration-modal-back-btn"
          onClick={handleGoBack}
          aria-label={step === 'otp' ? 'Kembali ke Form Pendaftaran' : 'Kembali ke Login'}
          title={step === 'otp' ? 'Kembali ke Pengisian Data' : 'Kembali'}
          className="fixed left-4 top-4 sm:left-6 sm:top-6 w-11 h-11 rounded-2xl bg-black/30 hover:bg-black/50 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-lg transition-all cursor-pointer z-40 active:scale-90 group"
        >
          <ArrowLeft className="w-5 h-5 transition-transform group-hover:-translate-x-0.5" />
        </button>
      )}

      {/* Hubungi Admin di Pojok Kanan Atas (Doraemon memegang Dorayaki) */}
      {step !== 'success' && (
        <AdminContactCorner context="register" userEmail={contact} />
      )}

      {/* Main Container Centered Layout */}
      <div className="relative z-20 w-full max-w-[430px] min-h-full flex flex-col justify-between items-center pt-20 pb-6 sm:pt-10 sm:pb-8 my-auto">
        
        {/* Top Header: Logo, Pill Badge, Welcome Headline & Subtitle */}
        <motion.div
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.55 }}
          className="flex flex-col items-center text-center w-full mb-4"
        >
          {/* Official App Logo Badge with Neon Halo */}
          <div className="relative mb-3 group">
            <div className="absolute -inset-1.5 rounded-[28px] sm:rounded-[32px] bg-gradient-to-tr from-pink-500 via-rose-400 to-indigo-500 opacity-75 blur-md animate-pulse" />
            <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-[24px] sm:rounded-[28px] p-1 bg-gradient-to-b from-white via-pink-50 to-pink-100 shadow-[0_10px_30px_rgba(244,63,94,0.4)] border-2 border-white/90 overflow-hidden flex items-center justify-center">
              <img
                src="/logo.png"
                alt="MinaNihongo Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover rounded-[20px] sm:rounded-[24px]"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/logo.jpg';
                }}
              />
            </div>
          </div>

          {/* Pill Badge: 🌸 PENDAFTARAN AKUN BELAJAR */}
          <div className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-sky-950/40 backdrop-blur-md border border-pink-500/50 shadow-md mb-3">
            <span className="text-sm select-none">🌸</span>
            <span className="text-[11px] sm:text-xs font-black tracking-widest text-pink-300 uppercase">
              PENDAFTARAN AKUN BELAJAR
            </span>
          </div>

          {/* Welcome Headline */}
          <h2 className="text-2xl sm:text-3xl font-black text-white text-center tracking-tight mb-2 drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
            Selamat Datang di <span className="text-[#ff3b88] font-black drop-shadow-[0_0_15px_rgba(255,59,136,0.6)]">MinaNihongo!</span>
          </h2>

          {/* Description Subtitle */}
          <p className="text-xs sm:text-[13px] text-white/95 text-center font-medium max-w-sm leading-relaxed drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] px-2">
            Daftar menggunakan akun Gmail / Email Anda untuk membuka akses penuh ke seluruh kuis kosakata, kanji, audio percakapan, dan duel multiplayer.
          </p>
        </motion.div>

        {/* Center Transparent Glassmorphism Registration Card */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="w-full p-2 sm:p-3 bg-transparent border-0 relative overflow-hidden"
        >

          {/* Error / Alert notification */}
          <AnimatePresence>
            {errorMessage && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="p-3 mb-4 bg-rose-500/25 backdrop-blur-xs border border-rose-500/60 text-rose-200 rounded-2xl text-xs font-bold flex items-center gap-2 text-left shadow-lg"
              >
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
                <span>{errorMessage}</span>
              </motion.div>
            )}
            {infoMessage && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="p-3 mb-4 bg-emerald-500/25 backdrop-blur-xs border border-emerald-500/60 text-emerald-200 rounded-2xl text-xs font-bold flex items-center gap-2 text-left shadow-lg"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
                <span>{infoMessage}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* STEP 1: Registration Form */}
          {step === 'form' && (
            <form onSubmit={handleSendOtp} className="space-y-4 text-left">
              
              {/* Field 1: Nama Lengkap / Nama Panggilan */}
              <div>
                <label className="block text-xs sm:text-sm font-bold text-white mb-1.5 flex items-center gap-1 drop-shadow-sm">
                  <span>Nama Lengkap / Nama Panggilan</span>
                  <span className="text-pink-400 font-black">*</span>
                </label>
                <div className="relative flex items-center">
                  <User className="absolute left-4 w-4 h-4 text-cyan-300 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Kenji / Budi"
                    className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-sky-950/30 backdrop-blur-xs border border-cyan-400/50 text-white placeholder-slate-300/70 text-xs sm:text-sm font-semibold focus:outline-none focus:bg-sky-950/50 focus:border-pink-400 focus:ring-2 focus:ring-pink-400/30 transition-all shadow-inner"
                  />
                </div>
              </div>

              {/* Field 2: Usia (Tahun) */}
              <div>
                <label className="block text-xs sm:text-sm font-bold text-white mb-1.5 flex items-center gap-1 drop-shadow-sm">
                  <span>Usia (Tahun)</span>
                  <span className="text-pink-400 font-black">*</span>
                </label>
                <div className="relative flex items-center">
                  <Calendar className="absolute left-4 w-4 h-4 text-cyan-300 pointer-events-none" />
                  <input
                    type="number"
                    required
                    min="5"
                    max="100"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="Contoh: 19"
                    className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-sky-950/30 backdrop-blur-xs border border-cyan-400/50 text-white placeholder-slate-300/70 text-xs sm:text-sm font-semibold focus:outline-none focus:bg-sky-950/50 focus:border-pink-400 focus:ring-2 focus:ring-pink-400/30 transition-all shadow-inner"
                  />
                </div>
              </div>

              {/* Field 3: Alamat Gmail / Email (Nomor HP disembunyikan sementara) */}
              <div>
                <label className="block text-xs sm:text-sm font-bold text-white mb-1.5 flex items-center gap-1 drop-shadow-sm">
                  <span>Gmail / Email Aktif</span>
                  <span className="text-pink-400 font-black">*</span>
                </label>

                {/* Input Email */}
                <div className="relative flex items-center">
                  <Mail className="absolute left-4 w-4 h-4 text-cyan-300 pointer-events-none" />
                  <input
                    type="email"
                    required
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="Contoh: namaanda@gmail.com"
                    className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-sky-950/30 backdrop-blur-xs border border-cyan-400/50 text-white placeholder-slate-300/70 text-xs sm:text-sm font-semibold focus:outline-none focus:bg-sky-950/50 focus:border-pink-400 focus:ring-2 focus:ring-pink-400/30 transition-all shadow-inner"
                  />
                </div>
                
                <p className="text-[11px] text-sky-200/90 font-medium mt-1.5 px-1 drop-shadow-sm">
                  Kode OTP verifikasi pendaftaran akan dikirimkan ke alamat email ini.
                </p>
              </div>

              {/* Field 4: Password */}
              <div>
                <label className="block text-xs sm:text-sm font-bold text-white mb-1.5 flex items-center gap-1 drop-shadow-sm">
                  <span>Buat Password</span>
                  <span className="text-pink-400 font-black">*</span>
                </label>
                <div className="relative flex items-center">
                  <KeyRound className="absolute left-4 w-4 h-4 text-cyan-300 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full pl-11 pr-11 py-3.5 rounded-2xl bg-sky-950/30 backdrop-blur-xs border border-cyan-400/50 text-white placeholder-slate-300/70 text-xs sm:text-sm font-semibold focus:outline-none focus:bg-sky-950/50 focus:border-pink-400 focus:ring-2 focus:ring-pink-400/30 transition-all shadow-inner"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3.5 p-1 text-cyan-200/75 hover:text-white cursor-pointer"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Field 5: Konfirmasi Password */}
              <div>
                <label className="block text-xs sm:text-sm font-bold text-white mb-1.5 flex items-center gap-1 drop-shadow-sm">
                  <span>Konfirmasi Password</span>
                  <span className="text-pink-400 font-black">*</span>
                </label>
                <div className="relative flex items-center">
                  <KeyRound className="absolute left-4 w-4 h-4 text-cyan-300 pointer-events-none" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi password yang sama"
                    className="w-full pl-11 pr-11 py-3.5 rounded-2xl bg-sky-950/30 backdrop-blur-xs border border-cyan-400/50 text-white placeholder-slate-300/70 text-xs sm:text-sm font-semibold focus:outline-none focus:bg-sky-950/50 focus:border-pink-400 focus:ring-2 focus:ring-pink-400/30 transition-all shadow-inner"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-3.5 p-1 text-cyan-200/75 hover:text-white cursor-pointer"
                    aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Submit Button: Kirim Kode OTP & Lanjutkan */}
              <button
                type="submit"
                disabled={isSendingOtp}
                className="w-full py-4 px-6 rounded-full bg-gradient-to-r from-[#ff1b7a] via-[#ff2f8b] to-[#ff479d] hover:brightness-110 active:scale-[0.98] text-white font-black text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-[0_0_25px_rgba(255,46,141,0.65)] transition-all cursor-pointer mt-5 disabled:opacity-60"
              >
                {isSendingOtp ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Menyiapkan Kode OTP...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 -rotate-45" />
                    <span>Kirim Kode OTP & Lanjutkan</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {/* Security Assurance Badge */}
              <div className="flex items-center justify-center gap-2 pt-2 text-center">
                <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="text-[11px] text-sky-100 font-medium drop-shadow-sm">
                  Data pendaftaran aman dan langsung terhubung dengan admin aplikasi.
                </span>
              </div>
            </form>
          )}

          {/* STEP 2: OTP Verification Box */}
          {step === 'otp' && (
            <div className="space-y-4 text-center">
              <div className="flex flex-col items-center gap-2">
                <div className="w-14 h-14 rounded-2xl bg-pink-500/20 text-pink-400 border border-pink-500/40 flex items-center justify-center mb-1 shadow-[0_0_15px_rgba(244,63,94,0.3)]">
                  <KeyRound className="w-7 h-7" />
                </div>
                <h3 className="text-lg font-black text-white">Verifikasi Kode OTP</h3>
                <p className="text-xs text-sky-200/90 leading-relaxed max-w-xs">
                  Masukkan 6 digit kode verifikasi yang dikirimkan ke <span className="text-pink-300 font-bold">{contact}</span>.
                </p>

                {/* 6 Digit Input Fields */}
                <div className="flex items-center justify-center gap-2 my-3">
                  {otpDigits.map((digit, index) => (
                    <input
                      key={`otp-input-field-${index}`}
                      ref={(el) => (otpInputRefs.current[index] = el)}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleOtpChange(index, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(index, e)}
                      className={`w-11 h-13 text-center text-lg font-black rounded-2xl border-2 transition-all outline-none ${
                        digit
                          ? 'border-pink-400 bg-pink-500/20 text-pink-300 shadow-[0_0_12px_rgba(244,63,94,0.4)]'
                          : 'border-cyan-400/50 bg-sky-950/35 text-white focus:border-pink-400 focus:ring-2 focus:ring-pink-400/25'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Verify Button */}
              <button
                onClick={handleVerifyOtp}
                disabled={isVerifying || otpDigits.some((d) => d === '')}
                className="w-full py-4 px-6 rounded-full bg-gradient-to-r from-[#ff1b7a] via-[#ff2f8b] to-[#ff479d] hover:brightness-110 active:scale-[0.98] text-white font-black text-sm sm:text-base flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(255,46,141,0.65)] transition-all cursor-pointer disabled:opacity-50"
              >
                {isVerifying ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Memverifikasi Akun...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Verifikasi & Mulai Belajar</span>
                  </>
                )}
              </button>

              {/* Resend & Back Button */}
              <div className="flex items-center justify-between text-xs pt-2 px-1">
                <button
                  type="button"
                  onClick={handleGoBack}
                  className="font-bold text-sky-200 hover:text-white transition-colors cursor-pointer flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Ubah Data</span>
                </button>

                <button
                  type="button"
                  disabled={countdown > 0 || isSendingOtp}
                  onClick={() => handleSendOtp()}
                  className={`font-bold flex items-center gap-1 transition-colors ${
                    countdown > 0 || isSendingOtp
                      ? 'text-slate-400 cursor-not-allowed'
                      : 'text-pink-300 hover:text-white cursor-pointer'
                  }`}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSendingOtp ? 'animate-spin' : ''}`} />
                  <span>
                    {isSendingOtp
                      ? 'Mengirim...'
                      : countdown > 0
                      ? `Kirim Ulang (${countdown}s)`
                      : 'Kirim Ulang OTP'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Success Screen */}
          {step === 'success' && (
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="flex flex-col items-center gap-3 py-4 text-center"
            >
              <div className="w-16 h-16 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xl shadow-emerald-500/40 animate-bounce">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-black text-white">Pendaftaran Berhasil!</h3>
              <p className="text-xs text-sky-200 leading-relaxed max-w-xs">
                Data pendaftaran Anda telah berhasil diverifikasi. Selamat menikmati seluruh fitur belajar MinaNihongo!
              </p>
            </motion.div>
          )}
        </motion.div>

        {/* Bottom Decorative Footer */}
        <div className="mt-4 text-center">
          <p
            className="text-[11px] font-bold text-white/90"
            style={{
              textShadow: '0 1px 4px rgba(0, 0, 0, 0.8)',
            }}
          >
            © MinaNihongo • Belajar Bahasa Jepang
          </p>
        </div>

      </div>
    </div>
  );
};
export default RegistrationModal;
