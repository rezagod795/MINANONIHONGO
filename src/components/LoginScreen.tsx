import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  User,
  Calendar,
  Mail,
  ArrowLeft,
  ArrowRight,
  Send,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  KeyRound,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  Compass
} from 'lucide-react';
import { RegisteredUserProfile } from './RegistrationModal';
import { AdminContactCorner } from './AdminContactCorner';

interface LoginScreenProps {
  onLoginSuccess: (profile: RegisteredUserProfile) => void;
  onOpenRegister?: () => void;
  onGuestLogin: () => void;
  registeredUser?: RegisteredUserProfile | null;
  darkMode?: boolean;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLoginSuccess,
  onGuestLogin,
}) => {
  // Mode tab: default ke 'login' (Masuk) tanpa menampilkan daftar akun terdaftar
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');

  // Step registrasi: 'form' | 'otp' | 'success'
  const [regStep, setRegStep] = useState<'form' | 'otp' | 'success'>('form');

  // Input Registrasi (kosong, tidak membocorkan akun sebelumnya)
  const [regName, setRegName] = useState('');
  const [regAge, setRegAge] = useState<string>('');
  const regContactType: 'email' | 'phone' = 'email';
  const [regContact, setRegContact] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);

  // Input Login (kosong, tidak pre-fill akun sebelumnya)
  const [loginContact, setLoginContact] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Lupa Kata Sandi states
  const [loginMode, setLoginMode] = useState<'password' | 'forgot-email' | 'forgot-reset'>('password');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtpDigits, setForgotOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [forgotCountdown, setForgotCountdown] = useState<number>(60);
  const [isSendingResetOtp, setIsSendingResetOtp] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [newResetPassword, setNewResetPassword] = useState('');
  const [confirmNewResetPassword, setConfirmNewResetPassword] = useState('');
  const [showNewResetPassword, setShowNewResetPassword] = useState(false);
  const [showConfirmResetPassword, setShowConfirmResetPassword] = useState(false);

  // OTP States untuk registrasi
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [countdown, setCountdown] = useState<number>(60);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);

  // Notifikasi error & info
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const forgotOtpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Sinkronisasi diam-diam akun yang pernah terdaftar di perangkat ke server (tanpa menampilkannya di UI)
  useEffect(() => {
    const syncSavedAccountsToServer = async () => {
      const toSync: any[] = [];
      try {
        const regStr = localStorage.getItem('minanihongo_registered_user');
        if (regStr) {
          const parsed = JSON.parse(regStr);
          if (parsed && parsed.contact && parsed.verified !== false && !String(parsed.id || '').startsWith('guest_')) {
            toSync.push(parsed);
          }
        }
      } catch {}

      try {
        const listStr = localStorage.getItem('minanihongo_local_accounts');
        if (listStr) {
          const arr = JSON.parse(listStr);
          if (Array.isArray(arr)) {
            for (const item of arr) {
              if (item && item.contact && item.verified !== false && !String(item.id || '').startsWith('guest_')) {
                toSync.push(item);
              }
            }
          }
        }
      } catch {}

      for (const acc of toSync) {
        try {
          await fetch('/api/accounts/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(acc),
          });
        } catch {}
      }
    };

    syncSavedAccountsToServer();
  }, []);

  // Countdown timer untuk kirim ulang OTP registrasi
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (regStep === 'otp' && countdown > 0) {
      timer = setInterval(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [regStep, countdown]);

  // Countdown timer untuk kirim ulang OTP reset kata sandi
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (loginMode === 'forgot-reset' && forgotCountdown > 0) {
      timer = setInterval(() => {
        setForgotCountdown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [loginMode, forgotCountdown]);

  const normalizePhoneDigits = (val: string) => {
    let digits = val.replace(/\D/g, '');
    if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
    else if (digits.startsWith('8')) digits = `62${digits}`;
    return digits;
  };

  // Handler Form Login Manual: Mencocokkan email & password akun di server
  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const cleanInput = loginContact.trim();
    if (!cleanInput) {
      setErrorMessage('Silakan masukkan alamat Email akun Anda.');
      return;
    }

    if (!loginPassword) {
      setErrorMessage('Silakan masukkan password akun Anda.');
      return;
    }

    setIsLoggingIn(true);
    try {
      const response = await fetch('/api/accounts/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleanInput, password: loginPassword }),
      });

      const data = await response.json().catch(() => null);
      if (response.ok && data?.success && data?.account) {
        const account: RegisteredUserProfile = data.account;
        setLoginPassword('');
        try {
          localStorage.setItem('minanihongo_registered_user', JSON.stringify(account));
          localStorage.setItem('minanihongo_registered_name', account.name);
        } catch {}
        setInfoMessage(`Login berhasil! Selamat datang kembali, ${account.name}!`);
        setTimeout(() => {
          onLoginSuccess(account);
        }, 350);
        return;
      }

      if (cleanInput.includes('@')) {
        setRegContact(cleanInput);
      }

      setErrorMessage(
        data?.error ||
          'Akun belum terdaftar! Anda harus melakukan pendaftaran akun terlebih dahulu sebelum bisa masuk.'
      );
    } catch {
      setErrorMessage('Tidak dapat terhubung ke server untuk memverifikasi akun. Silakan coba lagi.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Handler Lupa Kata Sandi: Kirim OTP ke email akun terdaftar
  const handleSendResetOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const cleanEmail = forgotEmail.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage('Masukkan alamat Gmail / Email yang valid.');
      return;
    }

    setIsSendingResetOtp(true);
    try {
      const response = await fetch('/api/accounts/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        setErrorMessage(data?.error || 'Gagal mengirim kode OTP reset kata sandi.');
        return;
      }

      setForgotOtpDigits(['', '', '', '', '', '']);
      setForgotCountdown(60);
      setLoginMode('forgot-reset');
      setInfoMessage(
        data.message ||
          `Kode OTP 6-digit telah dikirim ke ${cleanEmail}. Silakan periksa kotak masuk atau folder Spam.`
      );
      setTimeout(() => {
        forgotOtpInputRefs.current[0]?.focus();
      }, 250);
    } catch {
      setErrorMessage('Tidak dapat terhubung ke server untuk mengirim kode reset.');
    } finally {
      setIsSendingResetOtp(false);
    }
  };

  const handleForgotOtpChange = (index: number, value: string) => {
    const cleaned = value.replace(/[^0-9]/g, '');
    if (!cleaned && value !== '') return;

    const newDigits = [...forgotOtpDigits];
    if (cleaned.length > 1) {
      const pastedChars = cleaned.slice(0, 6).split('');
      pastedChars.forEach((char, i) => {
        if (i < 6) newDigits[i] = char;
      });
      setForgotOtpDigits(newDigits);
      forgotOtpInputRefs.current[Math.min(pastedChars.length, 5)]?.focus();
    } else {
      newDigits[index] = cleaned;
      setForgotOtpDigits(newDigits);
      if (cleaned && index < 5) {
        forgotOtpInputRefs.current[index + 1]?.focus();
      }
    }
  };

  const handleForgotOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !forgotOtpDigits[index] && index > 0) {
      forgotOtpInputRefs.current[index - 1]?.focus();
    }
  };

  // Handler Lupa Kata Sandi: Verifikasi OTP & simpan kata sandi baru
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const code = forgotOtpDigits.join('');
    if (code.length !== 6) {
      setErrorMessage('Silakan masukkan 6 digit kode OTP reset secara lengkap.');
      return;
    }

    if (!newResetPassword || newResetPassword.length < 6) {
      setErrorMessage('Kata sandi baru minimal 6 karakter.');
      return;
    }

    if (newResetPassword !== confirmNewResetPassword) {
      setErrorMessage('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setIsResettingPassword(true);
    try {
      const response = await fetch('/api/accounts/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          otp: code,
          newPassword: newResetPassword,
        }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        setErrorMessage(data?.error || 'Gagal mereset kata sandi. Periksa kembali kode OTP Anda.');
        return;
      }

      setLoginContact(forgotEmail.trim());
      setLoginPassword('');
      setNewResetPassword('');
      setConfirmNewResetPassword('');
      setForgotOtpDigits(['', '', '', '', '', '']);
      setLoginMode('password');
      setInfoMessage(
        data.message || 'Kata sandi berhasil diperbarui! Silakan masuk menggunakan kata sandi baru Anda.'
      );
    } catch {
      setErrorMessage('Tidak dapat terhubung ke server untuk mereset kata sandi.');
    } finally {
      setIsResettingPassword(false);
    }
  };

  // Handler Kirim OTP Registrasi
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const cleanName = regName.trim();
    const cleanAge = parseInt(regAge, 10);
    const cleanContact = regContact.trim();

    if (!cleanName || cleanName.length < 2) {
      setErrorMessage('Silakan isi Nama Lengkap atau Nama Panggilan Anda.');
      return;
    }

    if (isNaN(cleanAge) || cleanAge < 5 || cleanAge > 100) {
      setErrorMessage('Silakan masukkan usia yang valid (5 - 100 tahun).');
      return;
    }

    if (!cleanContact) {
      setErrorMessage(
        regContactType === 'email'
          ? 'Silakan masukkan alamat Gmail / Email aktif Anda.'
          : 'Silakan masukkan Nomor HP / WhatsApp Anda.'
      );
      return;
    }

    if (regContactType === 'email') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(cleanContact)) {
        setErrorMessage('Format email tidak valid. Contoh: nama@gmail.com');
        return;
      }
    } else {
      const phoneDigits = cleanContact.replace(/\D/g, '');
      if (phoneDigits.length < 9 || phoneDigits.length > 15) {
        setErrorMessage('Format nomor HP tidak valid. Masukkan 9-15 digit angka.');
        return;
      }
    }

    if (!regPassword || regPassword.length < 6) {
      setErrorMessage('Password minimal 6 karakter.');
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setErrorMessage('Konfirmasi password tidak sama dengan password.');
      return;
    }

    setIsSendingOtp(true);

    try {
      const response = await fetch('/api/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          age: cleanAge,
          contact: cleanContact,
          type: regContactType,
          password: regPassword,
        }),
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
      setCountdown(60);
      setRegStep('otp');
      setInfoMessage(
        data.message ||
          (regContactType === 'email'
            ? `Kode OTP 6-digit telah dikirim ke ${cleanContact}. Silakan periksa kotak masuk atau folder Spam.`
            : `Kode OTP 6-digit telah dikirim ke nomor ${cleanContact}.`)
      );

      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 250);
    } catch {
      setErrorMessage('Tidak dapat terhubung ke server untuk mengirim kode OTP. Silakan coba lagi.');
    } finally {
      setIsSendingOtp(false);
    }
  };

  // Handler input digit OTP
  const handleOtpChange = (index: number, value: string) => {
    const cleaned = value.replace(/[^0-9]/g, '');
    if (!cleaned && value !== '') return;

    const newDigits = [...otpDigits];

    if (cleaned.length > 1) {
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

  // Verifikasi OTP Registrasi di server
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
          name: regName.trim(),
          age: parseInt(regAge, 10),
          contact: regContact.trim(),
          type: regContactType,
          otp: enteredOtp,
        }),
      });

      const verifyData = await verifyRes.json().catch(() => null);
      if (!verifyRes.ok || !verifyData?.success || !verifyData?.account) {
        setErrorMessage(
          verifyData?.error || 'Kode OTP tidak sesuai atau sudah kedaluwarsa. Silakan periksa kembali kode Anda.'
        );
        return;
      }

      const savedProfile: RegisteredUserProfile = verifyData.account;

      localStorage.setItem('minanihongo_registered_user', JSON.stringify(savedProfile));
      localStorage.setItem('minanihongo_registered_name', savedProfile.name);
      sessionStorage.setItem('minanihongo_session_logged_in', 'true');

      // Simpan cadangan lokal diam-diam (tidak ditampilkan di layar login)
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
      setRegPassword('');
      setRegConfirmPassword('');
      setRegStep('success');

      // Pastikan notifikasi admin terpanggil lewat server (SMTP / Resend / FormSubmit dengan deduplikasi)
      fetch('/api/notify-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(savedProfile),
      }).catch((err) => console.warn('Server notify-admin error:', err));

      setTimeout(() => {
        onLoginSuccess(savedProfile);
      }, 1200);
    } catch {
      setErrorMessage('Tidak dapat terhubung ke server untuk memverifikasi kode OTP. Silakan coba lagi.');
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      style={{ willChange: 'opacity, transform', transform: 'translateZ(0)' }}
      className="fixed inset-0 z-[80] flex flex-col items-center justify-between select-none overflow-y-auto overflow-x-hidden p-4"
    >
      {/* Background Image: Gunung Fuji, Sunset & Sakura */}
      <div
        className="fixed inset-0 bg-cover bg-center bg-no-repeat z-0"
        style={{
          backgroundImage: `url('/sunset_fuji_reg.jpg')`,
          backgroundColor: '#0c1b35',
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-[#061226]/85 via-black/45 to-[#061226]/90" />
      </div>

      <div className="fixed bottom-4 left-4 pointer-events-none opacity-35 z-10" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 30 30" fill="none">
          <path
            d="M15 2 C8 7, 3 15, 6 22 C9 28, 15 28, 18 24 C21 28, 27 27, 27 20 C27 13, 20 5, 15 2 Z"
            fill="#fbcfe8"
            fillOpacity="0.85"
            stroke="#f472b6"
            strokeWidth="0.8"
          />
        </svg>
      </div>

      {/* Tombol Masuk sebagai Tamu di Pojok Kiri Atas */}
      {regStep !== 'success' && (
        <button
          type="button"
          onClick={() => {
            if (regStep === 'otp') {
              setRegStep('form');
              setErrorMessage(null);
            } else {
              onGuestLogin();
            }
          }}
          className="fixed left-3 top-3 sm:left-6 sm:top-5 px-3 py-2 sm:px-3.5 rounded-2xl bg-[#06142a]/90 hover:bg-[#06142a] border border-cyan-400/30 text-white flex items-center gap-1.5 sm:gap-2 shadow-xl transition-all cursor-pointer z-40 active:scale-95 text-[11px] sm:text-xs font-bold"
          title={regStep === 'otp' ? 'Kembali ke Form' : 'Masuk sebagai Tamu'}
        >
          {regStep === 'otp' ? (
            <>
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali</span>
            </>
          ) : (
            <>
              <Compass className="w-4 h-4 text-cyan-300" />
              <span>Mode Tamu (Hanya Kamus)</span>
            </>
          )}
        </button>
      )}

      {/* Hubungi Admin di Pojok Kanan Atas (Doraemon memegang Dorayaki) */}
      {regStep !== 'success' && (
        <AdminContactCorner
          context={activeTab}
          userEmail={activeTab === 'login' ? loginContact : regContact}
        />
      )}

      {/* Main Centered Content Container */}
      <div className="relative z-20 w-full max-w-[440px] flex flex-col items-center py-12 px-2 my-auto">
        
        {/* ======================================================== */}
        {/* HEADER: APP EMBLEM, PILL BADGE & WELCOME TEXT */}
        {/* ======================================================== */}
        <motion.div
          initial={{ y: -16, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          className="flex flex-col items-center text-center w-full mb-1.5"
        >
          {/* Logo Badge in Rounded Square with Outer Halo */}
          <div className="relative mb-1.5 group">
            <div className="absolute -inset-1 rounded-[22px] bg-gradient-to-tr from-pink-500 via-rose-400 to-cyan-500 opacity-60 shadow-[0_0_15px_rgba(244,63,94,0.45)]" />
            <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-[18px] p-0.5 bg-gradient-to-b from-white via-pink-50 to-pink-100 shadow-[0_6px_20px_rgba(244,63,94,0.4)] border-2 border-white/90 overflow-hidden flex items-center justify-center">
              <img
                src="/logo.png"
                alt="MinaNihongo Logo"
                loading="eager"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover rounded-[14px]"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/logo.jpg';
                }}
              />
            </div>
          </div>

          {/* Title Japanese & Romaji */}
          <h2 className="text-xl sm:text-2xl font-black text-white text-center tracking-tight mb-0.5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
            みなのにほんご
          </h2>
          <p className="text-[11px] sm:text-xs font-extrabold text-cyan-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] mb-2">
            Mina no Nihongo • Belajar Bahasa Jepang
          </p>

          {/* DUAL TAB SWITCHER: MASUK (LOGIN) & DAFTAR (REGISTRASI) */}
          <div className="w-full max-w-[320px] grid grid-cols-2 p-1 rounded-2xl bg-[#07172f]/90 border border-cyan-400/40 shadow-xl mb-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('login');
                setLoginMode('password');
                setErrorMessage(null);
                setInfoMessage(null);
              }}
              className={`py-1.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'login'
                  ? 'bg-gradient-to-r from-[#ff2a7a] to-[#ff3b88] text-white shadow-md shadow-pink-500/30 border border-pink-300/40'
                  : 'text-cyan-200/80 hover:text-white'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Masuk</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('register');
                setLoginMode('password');
                setErrorMessage(null);
                setInfoMessage(null);
              }}
              className={`py-1.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'register'
                  ? 'bg-gradient-to-r from-[#ff2a7a] to-[#ff3b88] text-white shadow-md shadow-pink-500/30 border border-pink-300/40'
                  : 'text-cyan-200/80 hover:text-white'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Daftar</span>
            </button>
          </div>
        </motion.div>

        {/* ======================================================== */}
        {/* CENTER CARD WITH CYAN ACCENTS (GPU Accelerated) */}
        {/* ======================================================== */}
        <motion.div
          key={activeTab}
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          style={{ willChange: 'transform, opacity', transform: 'translateZ(0)' }}
          className="w-full rounded-[30px] p-5 sm:p-6 bg-transparent border-0 relative overflow-hidden"
        >

          {/* Error & Info Alerts */}
          <AnimatePresence>
            {errorMessage && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="p-3.5 mb-3 bg-rose-950/90 border border-rose-500/60 text-rose-200 rounded-2xl text-xs font-bold text-left space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-300 mt-0.5" />
                  <span className="leading-snug">{errorMessage}</span>
                </div>
                {activeTab === 'login' &&
                  (errorMessage.toLowerCase().includes('belum terdaftar') ||
                    errorMessage.toLowerCase().includes('belum memiliki password')) && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('register');
                      setErrorMessage(null);
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-[#ff2a7a] via-[#ff3b88] to-[#e11d48] text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md shadow-pink-500/30 active:scale-98 transition-all cursor-pointer border border-pink-300/40"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>
                      {errorMessage.toLowerCase().includes('belum memiliki password')
                        ? 'Buat Password di Menu Daftar'
                        : 'Daftar Akun Baru Sekarang'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </motion.div>
            )}
            {infoMessage && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="p-3 mb-3 bg-emerald-950/90 border border-emerald-500/60 text-emerald-200 rounded-2xl text-xs font-bold flex items-center gap-2 text-left"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
                <span>{infoMessage}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ======================================================== */}
          {/* TAB 1: MASUK (LOGIN & LUPA KATA SANDI) */}
          {/* ======================================================== */}
          {activeTab === 'login' && (
            <div className="space-y-4 text-left">
              {loginMode === 'password' && (
                <>
                  {/* Form Masuk Manual (Mencocokkan email & password di server) */}
                  <form onSubmit={handleManualLogin} className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-white mb-1.5 flex items-center gap-1">
                        <span>Gmail / Email</span>
                        <span className="text-cyan-300">*</span>
                      </label>
                      <div className="relative flex items-center">
                        <div className="absolute left-3.5 pointer-events-none text-cyan-300">
                          <Mail className="w-4 h-4" />
                        </div>
                        <input
                          type="text"
                          value={loginContact}
                          onChange={(e) => setLoginContact(e.target.value)}
                          placeholder="Contoh: nama@gmail.com"
                          required
                          className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-black/50 border border-cyan-400/40 text-white placeholder-cyan-200/50 text-xs sm:text-sm font-medium focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30 outline-none transition-all shadow-inner"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-bold text-white flex items-center gap-1">
                          <span>Password</span>
                          <span className="text-cyan-300">*</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            if (loginContact.includes('@')) {
                              setForgotEmail(loginContact.trim());
                            }
                            setErrorMessage(null);
                            setInfoMessage(null);
                            setLoginMode('forgot-email');
                          }}
                          className="text-xs font-bold text-cyan-300 hover:text-cyan-200 underline cursor-pointer"
                        >
                          Lupa kata sandi?
                        </button>
                      </div>
                      <div className="relative flex items-center">
                        <div className="absolute left-3.5 pointer-events-none text-cyan-300">
                          <KeyRound className="w-4 h-4" />
                        </div>
                        <input
                          type={showLoginPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Masukkan password akun Anda"
                          required
                          className="w-full pl-10 pr-11 py-2.5 rounded-2xl bg-black/50 border border-cyan-400/40 text-white placeholder-cyan-200/50 text-xs sm:text-sm font-medium focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30 outline-none transition-all shadow-inner"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((prev) => !prev)}
                          className="absolute right-3 p-1 text-cyan-200/70 hover:text-white cursor-pointer"
                          aria-label={showLoginPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        >
                          {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoggingIn}
                      className="w-full py-3 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 active:scale-[0.98] disabled:opacity-60 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-sky-500/30 border border-sky-300/30 transition-all cursor-pointer"
                    >
                      {isLoggingIn ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Memeriksa Akun...</span>
                        </>
                      ) : (
                        <>
                          <LogIn className="w-4 h-4" />
                          <span>Masuk ke Akun</span>
                        </>
                      )}
                    </button>
                  </form>

                  {/* Pembatas Atau */}
                  <div className="relative my-2 flex items-center justify-center">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-cyan-400/20" />
                    </div>
                    <span className="relative px-3 bg-sky-950/80 text-[10px] font-bold text-cyan-200/70 uppercase">
                      Atau Eksplorasi
                    </span>
                  </div>

                  {/* Tombol Masuk sebagai Tamu */}
                  <button
                    type="button"
                    onClick={onGuestLogin}
                    className="w-full py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 active:scale-[0.98] text-white font-bold text-xs flex items-center justify-center gap-2 border border-white/20 transition-all cursor-pointer"
                  >
                    <Compass className="w-4 h-4 text-amber-300" />
                    <span>Masuk sebagai Tamu (Hanya Kamus & Kosakata)</span>
                  </button>

                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('register');
                        setErrorMessage(null);
                      }}
                      className="text-xs text-pink-300 hover:text-pink-200 font-bold underline cursor-pointer"
                    >
                      Belum punya akun? Buat Akun Baru di sini
                    </button>
                  </div>
                </>
              )}

              {loginMode === 'forgot-email' && (
                <form onSubmit={handleSendResetOtp} className="space-y-4">
                  <div className="text-center space-y-1">
                    <div className="w-11 h-11 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 flex items-center justify-center mx-auto mb-2">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-black text-white">Lupa Kata Sandi</h3>
                    <p className="text-xs text-cyan-200/85 leading-relaxed">
                      Masukkan alamat email yang terdaftar untuk menerima kode verifikasi reset kata sandi.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-white mb-1.5 flex items-center gap-1">
                      <span>Gmail / Email Terdaftar</span>
                      <span className="text-cyan-300">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <div className="absolute left-3.5 pointer-events-none text-cyan-300">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        type="email"
                        required
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="Contoh: nama@gmail.com"
                        className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-black/50 border border-cyan-400/40 text-white placeholder-cyan-200/50 text-xs sm:text-sm font-medium focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30 outline-none transition-all shadow-inner"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSendingResetOtp}
                    className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#ff2a7a] via-[#ff3b88] to-[#e11d48] hover:brightness-110 active:scale-[0.98] disabled:opacity-60 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-pink-500/30 border border-pink-300/40 transition-all cursor-pointer"
                  >
                    {isSendingResetOtp ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Mengirim Kode Reset...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Kirim Kode Verifikasi (OTP)</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMode('password');
                        setErrorMessage(null);
                        setInfoMessage(null);
                      }}
                      className="text-xs text-cyan-300 hover:text-cyan-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Kembali ke Halaman Masuk</span>
                    </button>
                  </div>
                </form>
              )}

              {loginMode === 'forgot-reset' && (
                <form onSubmit={handleResetPassword} className="space-y-3.5">
                  <div className="text-center space-y-1">
                    <h3 className="text-base font-black text-white">Reset Kata Sandi</h3>
                    <p className="text-[11px] text-cyan-200/90">
                      Masukkan kode OTP yang dikirim ke <span className="font-bold text-white">{forgotEmail}</span>
                    </p>
                  </div>

                  <div className="flex justify-center gap-1.5 sm:gap-2 my-1">
                    {forgotOtpDigits.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => (forgotOtpInputRefs.current[index] = el)}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleForgotOtpChange(index, e.target.value)}
                        onKeyDown={(e) => handleForgotOtpKeyDown(index, e)}
                        className={`w-9 h-11 sm:w-11 sm:h-12 text-center text-lg font-black rounded-xl border-2 transition-all outline-none bg-black/50 text-white ${
                          digit
                            ? 'border-pink-500 shadow-md shadow-pink-500/30'
                            : 'border-cyan-400/50 focus:border-cyan-300'
                        }`}
                      />
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-white mb-1 flex items-center gap-1">
                      <span>Kata Sandi Baru</span>
                      <span className="text-rose-400 font-black">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <div className="absolute left-3.5 pointer-events-none text-cyan-300">
                        <KeyRound className="w-4 h-4" />
                      </div>
                      <input
                        type={showNewResetPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        minLength={6}
                        required
                        value={newResetPassword}
                        onChange={(e) => setNewResetPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        className="w-full pl-10 pr-11 py-2.5 rounded-2xl bg-black/50 border border-cyan-400/40 text-white placeholder-cyan-200/50 text-xs sm:text-sm font-medium focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30 outline-none transition-all shadow-inner"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewResetPassword((prev) => !prev)}
                        className="absolute right-3 p-1 text-cyan-200/70 hover:text-white cursor-pointer"
                        aria-label={showNewResetPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                      >
                        {showNewResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-white mb-1 flex items-center gap-1">
                      <span>Konfirmasi Kata Sandi Baru</span>
                      <span className="text-rose-400 font-black">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <div className="absolute left-3.5 pointer-events-none text-cyan-300">
                        <KeyRound className="w-4 h-4" />
                      </div>
                      <input
                        type={showConfirmResetPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        minLength={6}
                        required
                        value={confirmNewResetPassword}
                        onChange={(e) => setConfirmNewResetPassword(e.target.value)}
                        placeholder="Ulangi kata sandi baru"
                        className="w-full pl-10 pr-11 py-2.5 rounded-2xl bg-black/50 border border-cyan-400/40 text-white placeholder-cyan-200/50 text-xs sm:text-sm font-medium focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30 outline-none transition-all shadow-inner"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmResetPassword((prev) => !prev)}
                        className="absolute right-3 p-1 text-cyan-200/70 hover:text-white cursor-pointer"
                        aria-label={showConfirmResetPassword ? 'Sembunyikan konfirmasi kata sandi' : 'Tampilkan konfirmasi kata sandi'}
                      >
                        {showConfirmResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isResettingPassword}
                    className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#ff2a7a] via-[#ff3b88] to-[#e11d48] hover:brightness-110 active:scale-[0.98] disabled:opacity-60 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-pink-500/35 border border-pink-300/40 transition-all cursor-pointer"
                  >
                    {isResettingPassword ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Menyimpan Kata Sandi...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Simpan Kata Sandi Baru</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMode('forgot-email');
                        setErrorMessage(null);
                      }}
                      className="text-cyan-300 hover:text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Ganti Email</span>
                    </button>

                    {forgotCountdown > 0 ? (
                      <span className="text-cyan-200/80 font-medium">
                        Kirim ulang dalam <span className="font-bold text-pink-300">{forgotCountdown}d</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isSendingResetOtp}
                        onClick={() => handleSendResetOtp()}
                        className="text-pink-300 font-bold hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {isSendingResetOtp ? 'Mengirim...' : 'Kirim Ulang OTP'}
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          )}

          {/* ======================================================== */}
          {/* TAB 2: DAFTAR (REGISTRASI) */}
          {/* ======================================================== */}
          {activeTab === 'register' && (
            <div>
              {/* STEP 1: FORM PENDAFTARAN */}
              {regStep === 'form' && (
                <form onSubmit={handleSendOtp} className="space-y-3 text-left">
                  {/* Field 1: Nama Lengkap / Panggilan */}
                  <div>
                    <label className="block text-xs font-bold text-white mb-1 flex items-center gap-1">
                      <span>Nama Lengkap / Panggilan</span>
                      <span className="text-rose-400 font-black">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <div className="absolute left-3.5 pointer-events-none text-cyan-300">
                        <User className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="Contoh: Kenji / Budi"
                        required
                        className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-black/50 border border-cyan-400/40 text-white placeholder-cyan-200/50 text-xs sm:text-sm font-medium focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30 outline-none transition-all shadow-inner"
                      />
                    </div>
                  </div>

                  {/* Field 2: Usia */}
                  <div>
                    <label className="block text-xs font-bold text-white mb-1 flex items-center gap-1">
                      <span>Usia (Tahun)</span>
                      <span className="text-rose-400 font-black">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <div className="absolute left-3.5 pointer-events-none text-cyan-300">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <input
                        type="number"
                        min="5"
                        max="100"
                        value={regAge}
                        onChange={(e) => setRegAge(e.target.value)}
                        placeholder="Contoh: 19"
                        required
                        className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-black/50 border border-cyan-400/40 text-white placeholder-cyan-200/50 text-xs sm:text-sm font-medium focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30 outline-none transition-all shadow-inner"
                      />
                    </div>
                  </div>

                  {/* Field 3: Alamat Gmail / Email (Nomor HP disembunyikan sementara) */}
                  <div>
                    <label className="block text-xs font-bold text-white mb-1 flex items-center gap-1">
                      <span>Gmail / Email Aktif</span>
                      <span className="text-rose-400 font-black">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <div className="absolute left-3.5 pointer-events-none text-cyan-300">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        type="email"
                        value={regContact}
                        onChange={(e) => setRegContact(e.target.value)}
                        placeholder="Contoh: namaanda@gmail.com"
                        required
                        className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-black/50 border border-cyan-400/40 text-white placeholder-cyan-200/50 text-xs sm:text-sm font-medium focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30 outline-none transition-all shadow-inner"
                      />
                    </div>
                  </div>

                  {/* Field 4: Password */}
                  <div>
                    <label className="block text-xs font-bold text-white mb-1 flex items-center gap-1">
                      <span>Buat Password</span>
                      <span className="text-rose-400 font-black">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <div className="absolute left-3.5 pointer-events-none text-cyan-300">
                        <KeyRound className="w-4 h-4" />
                      </div>
                      <input
                        type={showRegPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        minLength={6}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        required
                        className="w-full pl-10 pr-11 py-2.5 rounded-2xl bg-black/50 border border-cyan-400/40 text-white placeholder-cyan-200/50 text-xs sm:text-sm font-medium focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30 outline-none transition-all shadow-inner"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((prev) => !prev)}
                        className="absolute right-3 p-1 text-cyan-200/70 hover:text-white cursor-pointer"
                        aria-label={showRegPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      >
                        {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Field 5: Konfirmasi Password */}
                  <div>
                    <label className="block text-xs font-bold text-white mb-1 flex items-center gap-1">
                      <span>Konfirmasi Password</span>
                      <span className="text-rose-400 font-black">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <div className="absolute left-3.5 pointer-events-none text-cyan-300">
                        <KeyRound className="w-4 h-4" />
                      </div>
                      <input
                        type={showRegConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        minLength={6}
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        placeholder="Ulangi password di atas"
                        required
                        className="w-full pl-10 pr-11 py-2.5 rounded-2xl bg-black/50 border border-cyan-400/40 text-white placeholder-cyan-200/50 text-xs sm:text-sm font-medium focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30 outline-none transition-all shadow-inner"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegConfirmPassword((prev) => !prev)}
                        className="absolute right-3 p-1 text-cyan-200/70 hover:text-white cursor-pointer"
                        aria-label={showRegConfirmPassword ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
                      >
                        {showRegConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Tombol Kirim Kode OTP */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isSendingOtp}
                      className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#ff2a7a] via-[#ff3b88] to-[#e11d48] hover:from-[#ff4088] hover:to-[#f43f5e] active:scale-[0.98] text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-[0_10px_30px_rgba(255,42,122,0.45)] border border-pink-300/40 transition-all cursor-pointer"
                    >
                      {isSendingOtp ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span>Kirim Kode OTP & Lanjutkan</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>

                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('login');
                        setErrorMessage(null);
                      }}
                      className="text-xs text-cyan-300 hover:text-cyan-200 font-bold underline cursor-pointer"
                    >
                      Sudah punya akun? Masuk di sini
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 2: VERIFIKASI OTP */}
              {regStep === 'otp' && (
                <div className="space-y-4 text-center">
                  <div className="flex flex-col items-center">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-pink-500 to-rose-500 text-white flex items-center justify-center shadow-lg shadow-pink-500/30 mb-2">
                      <KeyRound className="w-6 h-6" />
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-white">Masukkan 6 Digit OTP</h3>
                    <p className="text-[11px] text-cyan-200/90 mt-0.5">
                      Kode dikirimkan untuk <span className="font-bold text-white">{regContact}</span>
                    </p>
                  </div>

                  {/* 6 Digit Inputs */}
                  <div className="flex justify-center gap-1.5 sm:gap-2 my-2">
                    {otpDigits.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => (otpInputRefs.current[index] = el)}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOtpChange(index, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(index, e)}
                        className={`w-9 h-11 sm:w-11 sm:h-13 text-center text-lg sm:text-xl font-black rounded-xl border-2 transition-all outline-none bg-black/50 text-white ${
                          digit
                            ? 'border-pink-500 shadow-md shadow-pink-500/30'
                            : 'border-cyan-400/50 focus:border-cyan-300'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Tombol Verifikasi OTP */}
                  <button
                    type="button"
                    onClick={handleVerifyOtp}
                    disabled={isVerifying}
                    className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#ff2a7a] via-[#ff3b88] to-[#e11d48] hover:from-[#ff4088] active:scale-95 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-pink-500/40 border border-pink-300/40 transition-all cursor-pointer"
                  >
                    {isVerifying ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Verifikasi Kode OTP & Selesai</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  {/* Resend OTP */}
                  <div className="flex items-center justify-center gap-2 text-xs">
                    {countdown > 0 ? (
                      <span className="text-cyan-200/80 font-medium">
                        Kirim ulang dalam <span className="font-bold text-pink-300">{countdown}d</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isSendingOtp}
                        onClick={(e) => handleSendOtp(e as any)}
                        className="text-pink-300 font-bold hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {isSendingOtp ? 'Mengirim Ulang...' : 'Kirim Ulang Kode OTP'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 3: SUKSES */}
              {regStep === 'success' && (
                <div className="py-6 flex flex-col items-center text-center space-y-3">
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="w-14 h-14 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xl shadow-emerald-500/40"
                  >
                    <CheckCircle2 className="w-8 h-8" />
                  </motion.div>
                  <h3 className="text-lg font-black text-white">Pendaftaran Berhasil!</h3>
                  <p className="text-xs text-cyan-200/90 max-w-xs">
                    Selamat datang di MinaNihongo, <span className="font-bold text-white">{regName}</span>! Membuka aplikasi...
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Trust Badge Note */}
          <div className="mt-4 pt-3 border-t border-cyan-400/20 flex items-center justify-center gap-1.5 text-center text-[10px] text-cyan-200/80 font-medium drop-shadow-sm">
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span>Data Anda aman dan terlindungi di MinaNihongo</span>
          </div>

        </motion.div>

        {/* BOTTOM COPYRIGHT FOOTER */}
        <div className="relative z-20 mt-3 text-center">
          <p className="text-[10.5px] text-white/80 font-medium drop-shadow-md">
            © MinaNihongo • Belajar Bahasa Jepang Bersama
          </p>
        </div>

      </div>
    </motion.div>
  );
};
