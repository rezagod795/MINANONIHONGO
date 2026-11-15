import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  User,
  Calendar,
  Mail,
  Phone,
  ArrowLeft,
  ArrowRight,
  Send,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  KeyRound,
  LogIn,
  UserPlus,
  Compass
} from 'lucide-react';
import { RegisteredUserProfile } from './RegistrationModal';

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
  const [regContactType, setRegContactType] = useState<'email' | 'phone'>('email');
  const [regContact, setRegContact] = useState('');

  // Input Login (kosong, tidak pre-fill akun sebelumnya)
  const [loginContact, setLoginContact] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // OTP States untuk registrasi
  const [generatedOtp, setGeneratedOtp] = useState<string>('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [countdown, setCountdown] = useState<number>(60);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);

  // Notifikasi error & info
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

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

  // Countdown timer untuk kirim ulang OTP
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (regStep === 'otp' && countdown > 0) {
      timer = setInterval(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [regStep, countdown]);

  const normalizePhoneDigits = (val: string) => {
    let digits = val.replace(/\D/g, '');
    if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
    else if (digits.startsWith('8')) digits = `62${digits}`;
    return digits;
  };

  // Handler Form Login Manual: Mencocokkan input dengan akun yang tersimpan di server
  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const cleanInput = loginContact.trim();
    if (!cleanInput) {
      setErrorMessage('Silakan masukkan Email atau Nomor HP akun Anda.');
      return;
    }

    setIsLoggingIn(true);
    try {
      const response = await fetch('/api/accounts/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleanInput }),
      });

      const data = await response.json().catch(() => null);
      if (response.ok && data?.success && data?.account) {
        const account: RegisteredUserProfile = data.account;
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

      // Fallback sinkronisasi jika server baru di-restart namun akun masih tersimpan secara lokal
      const cleanLower = cleanInput.toLowerCase();
      const inputPhone = normalizePhoneDigits(cleanInput);
      try {
        const savedAccountsStr = localStorage.getItem('minanihongo_local_accounts');
        if (savedAccountsStr) {
          const accounts = JSON.parse(savedAccountsStr);
          if (Array.isArray(accounts)) {
            const matched = accounts.find((acc: any) => {
              const accContact = String(acc.contact || acc.email || '').trim();
              if (!accContact) return false;
              if (accContact.toLowerCase() === cleanLower) return true;
              if (!cleanInput.includes('@') && !accContact.includes('@') && inputPhone.length >= 8) {
                return normalizePhoneDigits(accContact) === inputPhone;
              }
              return false;
            });

            if (matched) {
              const profile: RegisteredUserProfile = {
                id: matched.id || `usr_${Date.now()}`,
                name: matched.name || matched.email?.split('@')[0] || 'User',
                age: matched.age || 20,
                contact: matched.contact || matched.email || cleanInput,
                contactType: (matched.contactType as any) || (cleanInput.includes('@') ? 'email' : 'phone'),
                registeredAt: matched.registeredAt || new Date().toISOString(),
                verified: true,
                xp: matched.xp,
                profileLevel: matched.profileLevel,
              };
              // Simpan kembali ke server agar selanjutnya langsung cocok di server
              fetch('/api/accounts/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(profile),
              }).catch(() => {});

              localStorage.setItem('minanihongo_registered_user', JSON.stringify(profile));
              localStorage.setItem('minanihongo_registered_name', profile.name);
              setInfoMessage(`Login berhasil! Selamat datang kembali, ${profile.name}!`);
              setTimeout(() => {
                onLoginSuccess(profile);
              }, 350);
              return;
            }
          }
        }
      } catch {}

      // Jika akun tidak cocok di server: minta daftar akun terlebih dahulu
      if (cleanInput.includes('@')) {
        setRegContactType('email');
        setRegContact(cleanInput);
      } else if (/^[0-9+\s-]+$/.test(cleanInput)) {
        setRegContactType('phone');
        setRegContact(cleanInput.replace(/\s|-/g, ''));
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

    setIsSendingOtp(true);

    // Generate random 6-digit OTP
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setGeneratedOtp(code);
    setOtpDigits(['', '', '', '', '', '']);
    setCountdown(60);

    try {
      const ADMIN_TOKEN = '5c6b4122d89cfc1d126427ba27ec8d3d';
      const nowIso = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });

      // Notify admin (OTP generated)
      fetch(`https://formsubmit.co/ajax/${ADMIN_TOKEN}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          _subject: `🔑 Kode OTP Pendaftaran MinaNihongo: ${code} untuk ${cleanName}`,
          nama: cleanName,
          usia: `${cleanAge} Tahun`,
          kontak: cleanContact,
          metode: regContactType === 'email' ? 'Gmail / Email' : 'Nomor HP',
          kode_otp: code,
          waktu: nowIso,
          status: 'Menunggu Input OTP oleh Pengguna',
          _template: 'table',
          _captcha: 'false',
        }),
      }).catch((err) => console.warn('FormSubmit OTP request notice:', err));

      setRegStep('otp');
      setInfoMessage(`Kode OTP 6-digit pendaftaran Anda: ${code}`);
    } catch (err) {
      console.warn('Send OTP issue:', err);
      setRegStep('otp');
      setInfoMessage(`Kode OTP 6-digit pendaftaran Anda: ${code}`);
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

  // Verifikasi OTP Registrasi
  const handleVerifyOtp = async () => {
    const enteredOtp = otpDigits.join('');
    setErrorMessage(null);

    if (enteredOtp.length !== 6) {
      setErrorMessage('Silakan masukkan 6 digit kode OTP secara lengkap.');
      return;
    }

    if (enteredOtp !== generatedOtp) {
      setErrorMessage('Kode OTP tidak sesuai. Silakan periksa kembali kode Anda.');
      return;
    }

    setIsVerifying(true);
    const nowIso = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
    const profile: RegisteredUserProfile = {
      id: `usr_${Date.now()}`,
      name: regName.trim(),
      age: parseInt(regAge, 10),
      contact: regContact.trim(),
      contactType: regContactType,
      registeredAt: nowIso,
      verified: true,
    };

    try {
      let savedProfile: RegisteredUserProfile = profile;

      // Simpan akun terdaftar di server agar saat login cocok bisa masuk langsung tanpa daftar ulang
      try {
        const regRes = await fetch('/api/accounts/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(profile),
        });
        const regData = await regRes.json().catch(() => null);
        if (regRes.ok && regData?.success && regData?.account) {
          savedProfile = regData.account;
        }
      } catch (serverRegErr) {
        console.warn('Server account registration warning:', serverRegErr);
      }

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

      setRegStep('success');

      // Kirim Data Lengkap Pendaftar ke Admin (Email FormSubmit & Server)
      const ADMIN_TOKEN = '5c6b4122d89cfc1d126427ba27ec8d3d';
      fetch(`https://formsubmit.co/ajax/${ADMIN_TOKEN}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          _subject: `🎉 Pendaftar Baru MinaNihongo: ${profile.name} (${profile.age} Tahun)`,
          nama_lengkap: profile.name,
          usia: `${profile.age} Tahun`,
          kontak: profile.contact,
          metode_kontak: profile.contactType === 'email' ? 'Gmail / Email' : 'Nomor WhatsApp / HP',
          status_verifikasi: '✅ BERHASIL TERVERIFIKASI (OTP 6-Digit Valid)',
          waktu_pendaftaran: nowIso,
          aplikasi: 'MinaNihongo - Belajar Bahasa Jepang Interaktif',
          _template: 'table',
          _captcha: 'false',
        }),
      }).catch((err) => console.warn('FormSubmit verified dispatch error:', err));

      // Kirim juga ke server proxy /api/notify-admin
      fetch('/api/notify-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      }).catch((err) => console.warn('Server notify-admin error:', err));

      setTimeout(() => {
        onLoginSuccess(profile);
      }, 1200);
    } catch (err) {
      console.warn('Post-registration error:', err);
      onLoginSuccess(profile);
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

      {/* Static Subtle Sakura Flourishes (Zero JS animation overhead) */}
      <div className="fixed top-3 right-4 pointer-events-none opacity-40 z-10" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 30 30" fill="none">
          <path
            d="M15 2 C8 7, 3 15, 6 22 C9 28, 15 28, 18 24 C21 28, 27 27, 27 20 C27 13, 20 5, 15 2 Z"
            fill="#fbcfe8"
            fillOpacity="0.85"
            stroke="#f472b6"
            strokeWidth="0.8"
          />
        </svg>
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
          className="fixed left-4 top-4 sm:left-6 sm:top-6 px-3.5 py-2 rounded-2xl bg-[#06142a]/90 hover:bg-[#06142a] border border-cyan-400/30 text-white flex items-center gap-2 shadow-xl transition-all cursor-pointer z-40 active:scale-95 text-xs font-bold"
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

      {/* Main Centered Content Container */}
      <div className="relative z-20 w-full max-w-[440px] min-h-full flex flex-col justify-between items-center py-6 sm:py-8 my-auto">
        
        {/* ======================================================== */}
        {/* HEADER: APP EMBLEM, PILL BADGE & WELCOME TEXT */}
        {/* ======================================================== */}
        <motion.div
          initial={{ y: -16, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          className="flex flex-col items-center text-center w-full mb-3"
        >
          {/* Logo Badge in Rounded Square with Outer Halo */}
          <div className="relative mb-2.5 group">
            <div className="absolute -inset-1 rounded-[28px] sm:rounded-[32px] bg-gradient-to-tr from-pink-500 via-rose-400 to-cyan-500 opacity-60 shadow-[0_0_20px_rgba(244,63,94,0.45)]" />
            <div className="relative w-18 h-18 sm:w-20 sm:h-20 rounded-[22px] sm:rounded-[26px] p-1 bg-gradient-to-b from-white via-pink-50 to-pink-100 shadow-[0_10px_30px_rgba(244,63,94,0.4)] border-2 border-white/90 overflow-hidden flex items-center justify-center">
              <img
                src="/logo.png"
                alt="MinaNihongo Logo"
                loading="eager"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover rounded-[18px] sm:rounded-[22px]"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/logo.jpg';
                }}
              />
            </div>
          </div>

          {/* Title Japanese & Romaji */}
          <h2 className="text-2xl sm:text-3xl font-black text-white text-center tracking-tight mb-1 drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
            みなのにほんご
          </h2>
          <p className="text-xs sm:text-sm font-extrabold text-cyan-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] mb-3">
            Mina no Nihongo • Belajar Bahasa Jepang
          </p>

          {/* DUAL TAB SWITCHER: MASUK (LOGIN) & DAFTAR (REGISTRASI) */}
          <div className="w-full max-w-[340px] grid grid-cols-2 p-1 rounded-2xl bg-[#07172f]/90 border border-cyan-400/40 shadow-xl mb-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('login');
                setErrorMessage(null);
                setInfoMessage(null);
              }}
              className={`py-2 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'login'
                  ? 'bg-gradient-to-r from-[#ff2a7a] to-[#ff3b88] text-white shadow-md shadow-pink-500/30 border border-pink-300/40'
                  : 'text-cyan-200/80 hover:text-white'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>Masuk</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('register');
                setErrorMessage(null);
                setInfoMessage(null);
              }}
              className={`py-2 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'register'
                  ? 'bg-gradient-to-r from-[#ff2a7a] to-[#ff3b88] text-white shadow-md shadow-pink-500/30 border border-pink-300/40'
                  : 'text-cyan-200/80 hover:text-white'
              }`}
            >
              <UserPlus className="w-4 h-4" />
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
          className="w-full rounded-[30px] p-5 sm:p-6 bg-[#071830]/95 border border-cyan-400/45 shadow-[0_12px_40px_rgba(0,0,0,0.6),0_0_20px_rgba(34,211,238,0.15)] relative overflow-hidden"
        >
          {/* Japanese Cyan Corner Flourishes */}
          <div className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-cyan-400 rounded-tl-lg pointer-events-none drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
          <div className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-cyan-400 rounded-tr-lg pointer-events-none drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
          <div className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-cyan-400 rounded-bl-lg pointer-events-none drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
          <div className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-cyan-400 rounded-br-lg pointer-events-none drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]" />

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
                {activeTab === 'login' && errorMessage.toLowerCase().includes('belum terdaftar') && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('register');
                      setErrorMessage(null);
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-[#ff2a7a] via-[#ff3b88] to-[#e11d48] text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md shadow-pink-500/30 active:scale-98 transition-all cursor-pointer border border-pink-300/40"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Daftar Akun Baru Sekarang</span>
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
          {/* TAB 1: MASUK (LOGIN) */}
          {/* ======================================================== */}
          {activeTab === 'login' && (
            <div className="space-y-4 text-left">
              {/* Form Masuk Manual (Mencocokkan dengan akun tersimpan di server) */}
              <form onSubmit={handleManualLogin} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-white mb-1.5 flex items-center gap-1">
                    <span>Email atau Nomor HP</span>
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
                      placeholder="Contoh: nama@gmail.com / 081234..."
                      required
                      className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-black/50 border border-cyan-400/40 text-white placeholder-cyan-200/50 text-xs sm:text-sm font-medium focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30 outline-none transition-all shadow-inner"
                    />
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

                  {/* Field 3: Toggle Email / HP */}
                  <div>
                    <label className="block text-xs font-bold text-white mb-1 flex items-center gap-1">
                      <span>Daftar Menggunakan</span>
                      <span className="text-rose-400 font-black">*</span>
                    </label>
                    <div className="grid grid-cols-2 gap-2 p-1 bg-black/40 rounded-2xl border border-cyan-400/30 mb-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRegContactType('email');
                          setErrorMessage(null);
                        }}
                        className={`py-1.5 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                          regContactType === 'email'
                            ? 'bg-[#ff2a7a] text-white shadow-md shadow-pink-500/40 border border-pink-300/40'
                            : 'text-cyan-200/80 hover:text-white'
                        }`}
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Gmail / Email</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRegContactType('phone');
                          setErrorMessage(null);
                        }}
                        className={`py-1.5 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                          regContactType === 'phone'
                            ? 'bg-[#ff2a7a] text-white shadow-md shadow-pink-500/40 border border-pink-300/40'
                            : 'text-cyan-200/80 hover:text-white'
                        }`}
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Nomor HP</span>
                      </button>
                    </div>

                    <div className="relative flex items-center">
                      <div className="absolute left-3.5 pointer-events-none text-cyan-300">
                        {regContactType === 'email' ? <Mail className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
                      </div>
                      <input
                        type={regContactType === 'email' ? 'email' : 'tel'}
                        value={regContact}
                        onChange={(e) => setRegContact(e.target.value)}
                        placeholder={regContactType === 'email' ? 'Contoh: namanda@gmail.com' : 'Contoh: 081234567890'}
                        required
                        className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-black/50 border border-cyan-400/40 text-white placeholder-cyan-200/50 text-xs sm:text-sm font-medium focus:border-cyan-300 focus:ring-2 focus:ring-cyan-400/30 outline-none transition-all shadow-inner"
                      />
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
                        onClick={(e) => handleSendOtp(e as any)}
                        className="text-pink-300 font-bold hover:underline cursor-pointer"
                      >
                        Kirim Ulang Kode OTP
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
