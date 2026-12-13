import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Users,
  CheckCircle2,
  Mail,
  Phone,
  Search,
  Download,
  RefreshCw,
  LogOut,
  Trash2,
  Copy,
  Check,
  ShieldCheck,
  KeyRound,
  AlertCircle,
  Eye,
  EyeOff,
  X,
  ArrowRight,
  Clock,
  UserPlus
} from 'lucide-react';

export interface AdminAccountRecord {
  id: string;
  name: string;
  age: number;
  contact: string;
  contactType: 'email' | 'phone';
  registeredAt: string;
  verified: boolean;
  hasPassword?: boolean;
  xp?: number;
  profileLevel?: number;
  updatedAt?: string;
}

interface AdminStats {
  total: number;
  verified: number;
  pending: number;
  emailCount: number;
  phoneCount: number;
  totalXp: number;
  avgAge: number;
}

type FilterMode = 'all' | 'verified' | 'pending' | 'email' | 'phone';
type SortMode = 'newest' | 'name' | 'xp' | 'age';
type AdminView = 'registrants' | 'overview';

function sanitizeCsvCell(raw: unknown): string {
  const str = String(raw ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export const AdminApp: React.FC = () => {
  const [authChecked, setAuthChecked] = useState(false);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [sessionToken, setSessionToken] = useState<string>('');

  // Login states (password-only)
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dashboard states
  const [activeView, setActiveView] = useState<AdminView>('registrants');
  const [accounts, setAccounts] = useState<AdminAccountRecord[]>([]);
  const [stats, setStats] = useState<AdminStats>({
    total: 0,
    verified: 0,
    pending: 0,
    emailCount: 0,
    phoneCount: 0,
    totalXp: 0,
    avgAge: 0,
  });
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');

  // Detail & edit modal
  const [selectedAccount, setSelectedAccount] = useState<AdminAccountRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editAge, setEditAge] = useState('');
  const [editVerified, setEditVerified] = useState(true);
  const [editNewPassword, setEditNewPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const syncedLocalRef = useRef(false);

  // Manual add past registrant modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addName, setAddName] = useState('');
  const [addAge, setAddAge] = useState('20');
  const [addContact, setAddContact] = useState('');
  const [addRegisteredAt, setAddRegisteredAt] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [isSavingAdd, setIsSavingAdd] = useState(false);

  const authHeaders = useCallback(
    (extra?: Record<string, string>): Record<string, string> => {
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
        ...(extra || {}),
      };
      if (sessionToken) {
        headers['Authorization'] = `Bearer ${sessionToken}`;
      }
      return headers;
    },
    [sessionToken]
  );

  // Update page title cleanly for Admin App
  useEffect(() => {
    document.title = 'MinaNihongo Admin · Data Pendaftar';
  }, []);

  // Check existing admin session on mount
  useEffect(() => {
    let cancelled = false;
    const verifySession = async () => {
      try {
        const res = await fetch('/api/admin/session', {
          credentials: 'include',
          headers: authHeaders(),
        });
        if (!cancelled && res.ok) {
          const data = await res.json().catch(() => null);
          if (data?.authenticated && data?.admin?.email) {
            setAdminEmail(data.admin.email);
          }
        }
      } catch {
        // Stay on login gate
      } finally {
        if (!cancelled) setAuthChecked(true);
      }
    };
    verifySession();
    return () => {
      cancelled = true;
    };
  }, [authHeaders]);

  const fetchRegistrants = useCallback(async () => {
    if (!adminEmail) return;
    setIsLoadingData(true);
    setDataError(null);
    try {
      const res = await fetch('/api/admin/accounts', {
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        setAdminEmail(null);
        setSessionToken('');
        return;
      }
      if (!res.ok || !data?.success) {
        setDataError(data?.error || 'Gagal memuat data pendaftar dari server.');
        return;
      }
      const serverList: AdminAccountRecord[] = Array.isArray(data.accounts) ? data.accounts : [];
      setAccounts(serverList);
      if (data.stats) setStats(data.stats);

      // Sinkronkan sekali akun lama dari localStorage browser ini jika belum ada di server
      if (!syncedLocalRef.current) {
        syncedLocalRef.current = true;
        const legacyCandidates: any[] = [];
        try {
          const single = localStorage.getItem('minanihongo_registered_user');
          if (single) legacyCandidates.push(JSON.parse(single));
        } catch {}
        try {
          const listStr = localStorage.getItem('minanihongo_local_accounts');
          if (listStr) {
            const parsed = JSON.parse(listStr);
            if (Array.isArray(parsed)) legacyCandidates.push(...parsed);
          }
        } catch {}

        const existingContacts = new Set(
          serverList.map((a) => a.contact.trim().toLowerCase())
        );

        let importedAny = false;
        for (const item of legacyCandidates) {
          if (!item || String(item.id || '').startsWith('guest_')) continue;
          const rawContact = String(item.contact || item.email || '').trim();
          const rawName = String(item.name || item.displayName || '').trim();
          if (!rawContact || !rawName) continue;
          if (existingContacts.has(rawContact.toLowerCase())) continue;

          try {
            const syncRes = await fetch('/api/accounts/register', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                id: item.id,
                name: rawName,
                age: typeof item.age === 'number' ? item.age : 20,
                contact: rawContact,
                contactType: item.contactType || (rawContact.includes('@') ? 'email' : 'phone'),
                registeredAt: item.registeredAt,
                verified: item.verified !== false,
                xp: item.xp,
                profileLevel: item.profileLevel,
              }),
            });
            if (syncRes.ok) {
              existingContacts.add(rawContact.toLowerCase());
              importedAny = true;
            }
          } catch {}
        }

        if (importedAny) {
          const refreshed = await fetch('/api/admin/accounts', {
            credentials: 'include',
            headers: authHeaders(),
          });
          const refreshedData = await refreshed.json().catch(() => null);
          if (refreshed.ok && refreshedData?.success) {
            setAccounts(Array.isArray(refreshedData.accounts) ? refreshedData.accounts : []);
            if (refreshedData.stats) setStats(refreshedData.stats);
          }
        }
      }
    } catch {
      setDataError('Tidak dapat terhubung ke server untuk memuat data.');
    } finally {
      setIsLoadingData(false);
    }
  }, [adminEmail, authHeaders]);

  useEffect(() => {
    if (adminEmail) {
      fetchRegistrants();
    }
  }, [adminEmail, fetchRegistrants]);

  const handleAdminLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAuthError(null);

    if (!password) {
      setAuthError('Masukkan password admin.');
      return;
    }

    setIsLoggingIn(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.admin?.email) {
        setAuthError(data?.error || 'Password admin salah.');
        return;
      }

      if (data.sessionToken) {
        setSessionToken(data.sessionToken);
      }
      setPassword('');
      setAdminEmail(data.admin.email);
    } catch {
      setAuthError('Tidak dapat terhubung ke server.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(),
      });
    } catch {}
    setAdminEmail(null);
    setSessionToken('');
    setAccounts([]);
    setPassword('');
    setShowPassword(false);
  };

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = accounts.filter((acc) => {
      if (filterMode === 'verified' && acc.verified === false) return false;
      if (filterMode === 'pending' && acc.verified !== false) return false;
      if (filterMode === 'email' && acc.contactType !== 'email') return false;
      if (filterMode === 'phone' && acc.contactType !== 'phone') return false;

      if (!q) return true;
      return (
        acc.name.toLowerCase().includes(q) ||
        acc.contact.toLowerCase().includes(q) ||
        acc.id.toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sortMode === 'name') {
      sorted.sort((a, b) => a.name.localeCompare(b.name, 'id'));
    } else if (sortMode === 'xp') {
      sorted.sort((a, b) => (b.xp || 0) - (a.xp || 0));
    } else if (sortMode === 'age') {
      sorted.sort((a, b) => (a.age || 0) - (b.age || 0));
    }
    return sorted;
  }, [accounts, filterMode, searchQuery, sortMode]);

  const ageDistribution = useMemo(() => {
    const buckets = [
      { label: 'Di bawah 15 thn', count: 0 },
      { label: '15–20 thn', count: 0 },
      { label: '21–30 thn', count: 0 },
      { label: 'Di atas 30 thn', count: 0 },
    ];
    for (const acc of accounts) {
      if (acc.age < 15) buckets[0].count += 1;
      else if (acc.age <= 20) buckets[1].count += 1;
      else if (acc.age <= 30) buckets[2].count += 1;
      else buckets[3].count += 1;
    }
    return buckets;
  }, [accounts]);

  const topLearners = useMemo(() => {
    return [...accounts]
      .sort((a, b) => (b.xp || 0) - (a.xp || 0))
      .slice(0, 5);
  }, [accounts]);

  const handleCopyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const openDetailModal = (acc: AdminAccountRecord) => {
    setSelectedAccount(acc);
    setEditName(acc.name);
    setEditAge(String(acc.age));
    setEditVerified(acc.verified !== false);
    setEditNewPassword('');
    setShowEditPassword(false);
    setConfirmDeleteId(null);
  };

  const handleSaveAccountEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccount) return;
    const parsedAge = parseInt(editAge, 10);
    if (!editName.trim() || isNaN(parsedAge) || parsedAge < 5 || parsedAge > 100) {
      setDataError('Nama dan usia (5–100) harus valid.');
      return;
    }

    if (editNewPassword && editNewPassword.length < 6) {
      setDataError('Password baru minimal 6 karakter.');
      return;
    }

    setIsSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/accounts/${encodeURIComponent(selectedAccount.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          name: editName.trim(),
          age: parsedAge,
          verified: editVerified,
          ...(editNewPassword ? { newPassword: editNewPassword } : {}),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setDataError(data?.error || 'Gagal menyimpan perubahan pendaftar.');
        return;
      }
      setActionNotice(`Data ${data.account.name} berhasil diperbarui.`);
      setSelectedAccount(null);
      setEditNewPassword('');
      fetchRegistrants();
      setTimeout(() => setActionNotice(null), 3000);
    } catch {
      setDataError('Gagal terhubung ke server saat memperbarui data.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteAccount = async (id: string) => {
    setIsDeletingId(id);
    try {
      const res = await fetch(`/api/admin/accounts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setDataError(data?.error || 'Gagal menghapus data pendaftar.');
        return;
      }
      setConfirmDeleteId(null);
      if (selectedAccount?.id === id) setSelectedAccount(null);
      setActionNotice('Data pendaftar berhasil dihapus.');
      fetchRegistrants();
      setTimeout(() => setActionNotice(null), 3000);
    } catch {
      setDataError('Gagal terhubung ke server saat menghapus data.');
    } finally {
      setIsDeletingId(null);
    }
  };

  const handleDownloadCsv = () => {
    const header = ['No', 'ID', 'Nama', 'Usia', 'Kontak', 'Metode', 'Status', 'Password', 'Level', 'XP', 'Waktu Daftar'];
    const rows = filteredAccounts.map((acc, idx) => [
      idx + 1,
      acc.id,
      acc.name,
      acc.age,
      acc.contact,
      acc.contactType === 'phone' ? 'Nomor HP' : 'Email',
      acc.verified !== false ? 'Terverifikasi' : 'Menunggu',
      acc.hasPassword ? 'Sudah Diatur (Terenkripsi)' : 'Belum Diatur',
      acc.profileLevel || 1,
      acc.xp || 0,
      acc.registeredAt || '-',
    ]);
    const csvContent = [header, ...rows]
      .map((cols) => cols.map(sanitizeCsvCell).join(','))
      .join('\r\n');

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `data_pendaftar_minanihongo_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Loading gate while verifying cookie/token
  if (!authChecked) {
    return (
      <div
        className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6"
        style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
      >
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <RefreshCw className="w-4 h-4 animate-spin text-slate-900" />
          <span>Memeriksa sesi Admin...</span>
        </div>
      </div>
    );
  }

  // Unauthenticated Admin Login Screen
  if (!adminEmail) {
    return (
      <div
        className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between p-4 sm:p-6"
        style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
      >
        <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-8 py-2">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            MinaNihongo Admin
          </span>
          <a
            href="/"
            className="text-sm font-medium text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap shrink-0"
          >
            Aplikasi Belajar
          </a>
        </header>

        <main className="w-full max-w-md mx-auto my-auto py-8">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <div className="mb-6">
              <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center mb-4">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                Masuk Portal Admin
              </h1>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                Masukkan password admin untuk melihat dan mengelola seluruh data pendaftar.
              </p>
            </div>

            {authError && (
              <div className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password Admin
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoFocus
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password admin"
                    className="w-full pl-10 pr-11 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder-slate-400 focus:border-slate-900 focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoggingIn || !password}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer min-h-[44px]"
              >
                {isLoggingIn ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Memeriksa Password...</span>
                  </>
                ) : (
                  <>
                    <span>Masuk ke Portal Admin</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </main>

        <footer className="max-w-5xl w-full mx-auto text-center text-xs text-slate-500 py-2">
          MinaNihongo Admin · Akses Terproteksi
        </footer>
      </div>
    );
  }

  // Authenticated Admin Dashboard
  return (
    <div
      className="min-h-screen bg-slate-50 text-slate-900 flex flex-col"
      style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
    >
      {/* Top Bar Contract: 3 zones separated cleanly */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="/admin"
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            MinaNihongo Admin
          </a>

          <nav className="flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveView('registrants')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'registrants'
                  ? 'text-slate-900 underline underline-offset-8 decoration-2'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Data Pendaftar
            </button>
            <button
              type="button"
              onClick={() => setActiveView('overview')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'overview'
                  ? 'text-slate-900 underline underline-offset-8 decoration-2'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ringkasan
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer min-h-[40px]"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Page Heading + Metadata */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500 flex items-center gap-2 mb-1">
              <span>Administrator</span>
              <span aria-hidden="true">·</span>
              <span style={{ fontFamily: "'JetBrains Mono', monospace" }}>{adminEmail}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              {activeView === 'registrants' ? 'Daftar Semua Pendaftar' : 'Ringkasan Pendaftaran'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setAddName('');
                setAddAge('20');
                setAddContact('');
                setAddRegisteredAt('');
                setShowAddModal(true);
              }}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
            >
              <UserPlus className="w-4 h-4" />
              <span>Tambah Pendaftar</span>
            </button>
            <button
              type="button"
              onClick={fetchRegistrants}
              disabled={isLoadingData}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
            >
              <RefreshCw className={`w-4 h-4 ${isLoadingData ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={filteredAccounts.length === 0}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
            >
              <Download className="w-4 h-4" />
              <span>Unduh CSV</span>
            </button>
          </div>
        </div>

        {/* Notices */}
        {dataError && (
          <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs sm:text-sm font-medium flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{dataError}</span>
            </div>
            <button
              type="button"
              onClick={() => setDataError(null)}
              className="p-1 hover:bg-red-100 rounded cursor-pointer"
              aria-label="Tutup error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {actionNotice && (
          <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs sm:text-sm font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{actionNotice}</span>
          </div>
        )}

        {/* KPI Strip: Flat single-elevation grid with tabular numerals */}
        <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500">Total Pendaftar</div>
            <div
              className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tabular-nums"
              style={{ fontFamily: "'JetBrains Mono', monospace" }}
            >
              {stats.total}
            </div>
            <div className="text-xs text-slate-500 mt-1">Akun tersimpan di server</div>
          </div>

          <div className="p-4 sm:p-5 border-l border-slate-200 lg:border-l-0">
            <div className="text-xs font-medium text-slate-500">Terverifikasi</div>
            <div
              className="text-2xl sm:text-3xl font-bold text-emerald-600 mt-1 tabular-nums"
              style={{ fontFamily: "'JetBrains Mono', monospace" }}
            >
              {stats.verified}
            </div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">
              Menunggu: {stats.pending}
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-500">Saluran Daftar</div>
            <div
              className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tabular-nums"
              style={{ fontFamily: "'JetBrains Mono', monospace" }}
            >
              {stats.emailCount}
              <span className="text-base font-normal text-slate-400"> / {stats.phoneCount}</span>
            </div>
            <div className="text-xs text-slate-500 mt-1">Email / Nomor HP</div>
          </div>

          <div className="p-4 sm:p-5 border-l border-slate-200 lg:border-l-0">
            <div className="text-xs font-medium text-slate-500">Rata-rata Usia</div>
            <div
              className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tabular-nums"
              style={{ fontFamily: "'JetBrains Mono', monospace" }}
            >
              {stats.avgAge || '-'}
              {stats.avgAge ? <span className="text-sm font-normal text-slate-500"> thn</span> : null}
            </div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">
              Total XP: {stats.totalXp.toLocaleString('id-ID')}
            </div>
          </div>
        </section>

        {activeView === 'registrants' ? (
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* Filter & Search Toolbar */}
            <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, email, nomor, atau ID..."
                  className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder-slate-400 focus:border-slate-900 focus:outline-none min-h-[42px]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
                  {(
                    [
                      { key: 'all', label: 'Semua' },
                      { key: 'verified', label: 'Terverifikasi' },
                      { key: 'email', label: 'Email' },
                      { key: 'phone', label: 'Nomor HP' },
                    ] as { key: FilterMode; label: string }[]
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFilterMode(tab.key)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        filterMode === tab.key
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  aria-label="Urutkan pendaftar"
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-700 focus:border-slate-900 focus:outline-none min-h-[40px]"
                >
                  <option value="newest">Terbaru</option>
                  <option value="name">Nama (A–Z)</option>
                  <option value="xp">XP Tertinggi</option>
                  <option value="age">Usia Termuda</option>
                </select>
              </div>
            </div>

            {/* Loading State */}
            {isLoadingData && accounts.length === 0 ? (
              <div className="divide-y divide-slate-200">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="px-5 py-4 flex items-center justify-between gap-4 animate-pulse">
                    <div className="space-y-2 flex-1">
                      <div className="h-4 w-44 bg-slate-200 rounded" />
                      <div className="h-3 w-60 bg-slate-100 rounded" />
                    </div>
                    <div className="h-4 w-20 bg-slate-200 rounded" />
                  </div>
                ))}
              </div>
            ) : filteredAccounts.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <Users className="w-8 h-8 text-slate-300 mx-auto mb-3" />
                <h2 className="text-sm font-semibold text-slate-900">
                  {accounts.length === 0
                    ? 'Belum ada pengguna terdaftar'
                    : 'Tidak ada pendaftar yang cocok dengan pencarian'}
                </h2>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  {accounts.length === 0
                    ? 'Setiap pengguna baru yang menyelesaikan verifikasi pendaftaran akan otomatis muncul di sini.'
                    : 'Coba ubah kata kunci pencarian atau pilih filter lain.'}
                </p>
                {(searchQuery || filterMode !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterMode('all');
                    }}
                    className="mt-4 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Reset Filter
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Desktop Data Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                        <th className="py-3 pl-5 pr-3 w-12">No</th>
                        <th className="py-3 px-3">Nama Pendaftar</th>
                        <th className="py-3 px-3">Email / Kontak</th>
                        <th className="py-3 px-3 text-right">Usia</th>
                        <th className="py-3 px-3 text-right">Progres</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-3">Password</th>
                        <th className="py-3 px-3">Waktu Daftar</th>
                        <th className="py-3 pl-3 pr-5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {filteredAccounts.map((acc, index) => (
                        <tr
                          key={acc.id}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td
                            className="py-3 pl-5 pr-3 text-xs text-slate-500 tabular-nums"
                            style={{ fontFamily: "'JetBrains Mono', monospace" }}
                          >
                            {index + 1}
                          </td>

                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-900">{acc.name}</div>
                            <div
                              className="text-[11px] text-slate-500 tabular-nums"
                              style={{ fontFamily: "'JetBrains Mono', monospace" }}
                            >
                              {acc.id}
                            </div>
                          </td>

                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <span className="text-slate-900 font-medium">{acc.contact}</span>
                              <button
                                type="button"
                                onClick={() => handleCopyText(acc.id, acc.contact)}
                                className="p-1 text-slate-400 hover:text-slate-800 rounded cursor-pointer"
                                title="Salin kontak"
                                aria-label={`Salin kontak ${acc.name}`}
                              >
                                {copiedKey === acc.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            <div className="text-xs text-slate-500">
                              {acc.contactType === 'phone' ? 'Nomor HP' : 'Email'}
                            </div>
                          </td>

                          <td
                            className="py-3 px-3 text-right text-slate-700 tabular-nums"
                            style={{ fontFamily: "'JetBrains Mono', monospace" }}
                          >
                            {acc.age} thn
                          </td>

                          <td
                            className="py-3 px-3 text-right text-xs text-slate-700 tabular-nums"
                            style={{ fontFamily: "'JetBrains Mono', monospace" }}
                          >
                            Lv. {acc.profileLevel || 1} · {(acc.xp || 0).toLocaleString('id-ID')} XP
                          </td>

                          <td className="py-3 px-3">
                            {acc.verified !== false ? (
                              <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Terverifikasi</span>
                              </span>
                            ) : (
                              <span className="text-xs font-semibold text-amber-700 inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5" />
                                <span>Menunggu</span>
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            {acc.hasPassword ? (
                              <span className="text-xs font-medium text-slate-700 inline-flex items-center gap-1">
                                <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Terenkripsi</span>
                              </span>
                            ) : (
                              <span className="text-xs font-medium text-amber-700 inline-flex items-center gap-1">
                                <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                                <span>Belum Diatur</span>
                              </span>
                            )}
                          </td>

                          <td
                            className="py-3 px-3 text-xs text-slate-600 tabular-nums whitespace-nowrap"
                            style={{ fontFamily: "'JetBrains Mono', monospace" }}
                          >
                            {acc.registeredAt || '-'}
                          </td>

                          <td className="py-3 pl-3 pr-5 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openDetailModal(acc)}
                                className="px-2.5 py-1.5 rounded-md border border-slate-200 hover:border-slate-300 bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Detail</span>
                              </button>

                              {confirmDeleteId === acc.id ? (
                                <button
                                  type="button"
                                  disabled={isDeletingId === acc.id}
                                  onClick={() => handleDeleteAccount(acc.id)}
                                  className="px-2.5 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                                >
                                  {isDeletingId === acc.id ? 'Menghapus...' : 'Konfirmasi'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(acc.id)}
                                  className="p-1.5 rounded-md border border-slate-200 hover:border-red-200 hover:bg-red-50 text-slate-500 hover:text-red-600 cursor-pointer"
                                  aria-label={`Hapus ${acc.name}`}
                                  title="Hapus akun"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Registrant Rows */}
                <div className="md:hidden divide-y divide-slate-200">
                  {filteredAccounts.map((acc, index) => (
                    <div key={acc.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="text-xs text-slate-400 tabular-nums"
                              style={{ fontFamily: "'JetBrains Mono', monospace" }}
                            >
                              #{index + 1}
                            </span>
                            <h3 className="font-semibold text-slate-900 truncate">{acc.name}</h3>
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5 break-all">{acc.contact}</div>
                        </div>

                        {acc.verified !== false ? (
                          <span className="text-xs font-semibold text-emerald-700 shrink-0 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Valid</span>
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-amber-700 shrink-0">Menunggu</span>
                        )}
                      </div>

                      <div
                        className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums"
                        style={{ fontFamily: "'JetBrains Mono', monospace" }}
                      >
                        <span>{acc.age} thn</span>
                        <span aria-hidden="true">·</span>
                        <span>Lv. {acc.profileLevel || 1}</span>
                        <span aria-hidden="true">·</span>
                        <span>{(acc.xp || 0).toLocaleString('id-ID')} XP</span>
                        <span aria-hidden="true">·</span>
                        <span>{acc.hasPassword ? 'Password Terenkripsi' : 'Belum Ada Password'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{acc.registeredAt || '-'}</span>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openDetailModal(acc)}
                          className="flex-1 py-2 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5 min-h-[40px] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Detail & Ubah</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyText(acc.id, acc.contact)}
                          className="py-2 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 min-h-[40px] cursor-pointer"
                        >
                          {copiedKey === acc.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Disalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Salin</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* Table Footer Count */}
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 text-xs text-slate-500 flex items-center justify-between">
              <span className="tabular-nums">
                Menampilkan {filteredAccounts.length} dari {accounts.length} pendaftar
              </span>
              <span>Diperbarui otomatis saat pendaftaran selesai</span>
            </div>
          </section>
        ) : (
          /* Ringkasan / Overview View */
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
              <h2 className="text-base font-bold text-slate-900 mb-1">Sebaran Usia Pendaftar</h2>
              <p className="text-xs text-slate-500 mb-5">
                Distribusi rentang usia seluruh pengguna yang terdaftar.
              </p>

              <div className="space-y-4">
                {ageDistribution.map((bucket) => {
                  const pct = stats.total > 0 ? Math.round((bucket.count / stats.total) * 100) : 0;
                  return (
                    <div key={bucket.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{bucket.label}</span>
                        <span
                          className="text-slate-600 tabular-nums"
                          style={{ fontFamily: "'JetBrains Mono', monospace" }}
                        >
                          {bucket.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-slate-900 rounded-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 pt-5 border-t border-slate-200 grid grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="text-slate-500 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" />
                    <span>Pendaftar Email</span>
                  </div>
                  <div
                    className="text-lg font-bold text-slate-900 mt-1 tabular-nums"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    {stats.emailCount}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" />
                    <span>Pendaftar Nomor HP</span>
                  </div>
                  <div
                    className="text-lg font-bold text-slate-900 mt-1 tabular-nums"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    {stats.phoneCount}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
              <h2 className="text-base font-bold text-slate-900 mb-1">Peringkat Keaktifan Belajar</h2>
              <p className="text-xs text-slate-500 mb-5">
                Lima pendaftar dengan perolehan XP tertinggi sejauh ini.
              </p>

              {topLearners.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">Belum ada data pendaftar.</p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {topLearners.map((acc, i) => (
                    <div key={acc.id} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {i + 1}. {acc.name}
                        </div>
                        <div className="text-xs text-slate-500 truncate">{acc.contact}</div>
                      </div>
                      <div
                        className="text-xs font-semibold text-slate-900 tabular-nums shrink-0"
                        style={{ fontFamily: "'JetBrains Mono', monospace" }}
                      >
                        Lv. {acc.profileLevel || 1} · {(acc.xp || 0).toLocaleString('id-ID')} XP
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Detail & Edit Registrant Modal */}
      {selectedAccount && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Detail Pendaftar</h2>
                <div
                  className="text-xs text-slate-500 tabular-nums"
                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                >
                  {selectedAccount.id}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAccount(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAccountEdit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Usia (Tahun)</label>
                  <input
                    type="number"
                    min={5}
                    max={100}
                    required
                    value={editAge}
                    onChange={(e) => setEditAge(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-slate-900 focus:outline-none tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status Verifikasi</label>
                  <select
                    value={editVerified ? 'verified' : 'pending'}
                    onChange={(e) => setEditVerified(e.target.value === 'verified')}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value="verified">Terverifikasi</option>
                    <option value="pending">Menunggu</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-500">Kontak Terdaftar</span>
                  <div className="font-semibold text-slate-900 mt-0.5 break-all">
                    {selectedAccount.contact}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Waktu Daftar</span>
                  <div
                    className="font-medium text-slate-800 mt-0.5 tabular-nums"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    {selectedAccount.registeredAt || '-'}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Status Password Akun</span>
                  <span
                    className={`font-semibold inline-flex items-center gap-1 ${
                      selectedAccount.hasPassword ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>
                      {selectedAccount.hasPassword ? 'Sudah Diatur (Terenkripsi)' : 'Belum Diatur'}
                    </span>
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Password disimpan dengan enkripsi satu arah untuk privasi pengguna. Anda dapat menetapkan atau mereset password baru di bawah ini jika diperlukan.
                </p>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showEditPassword ? 'text' : 'password'}
                    minLength={6}
                    autoComplete="new-password"
                    value={editNewPassword}
                    onChange={(e) => setEditNewPassword(e.target.value)}
                    placeholder="Isi untuk atur / reset password (min. 6 karakter)"
                    className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder-slate-400 focus:border-slate-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showEditPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showEditPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
                {confirmDeleteId === selectedAccount.id ? (
                  <button
                    type="button"
                    disabled={isDeletingId === selectedAccount.id}
                    onClick={() => handleDeleteAccount(selectedAccount.id)}
                    className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    {isDeletingId === selectedAccount.id ? 'Menghapus...' : 'Ya, Hapus Permanen'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedAccount.id)}
                    className="px-4 py-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    Hapus Pendaftar
                  </button>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedAccount(null)}
                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingEdit}
                    className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    {isSavingEdit ? 'Menyimpan...' : 'Simpan'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Historical Registrant Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Tambah Data Pendaftar</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup form tambah"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setDataError(null);
                const parsedAge = parseInt(addAge, 10);
                if (!addName.trim() || !addContact.trim() || isNaN(parsedAge)) {
                  setDataError('Nama, usia, dan email/kontak wajib diisi.');
                  return;
                }
                if (addPassword && addPassword.length < 6) {
                  setDataError('Password minimal 6 karakter.');
                  return;
                }
                setIsSavingAdd(true);
                try {
                  const res = await fetch('/api/admin/accounts', {
                    method: 'POST',
                    credentials: 'include',
                    headers: authHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({
                      name: addName.trim(),
                      age: parsedAge,
                      contact: addContact.trim(),
                      registeredAt: addRegisteredAt.trim() || undefined,
                      ...(addPassword ? { password: addPassword } : {}),
                      verified: true,
                    }),
                  });
                  const data = await res.json().catch(() => null);
                  if (!res.ok || !data?.success) {
                    setDataError(data?.error || 'Gagal menambahkan data pendaftar.');
                    return;
                  }
                  setShowAddModal(false);
                  setAddPassword('');
                  setShowAddPassword(false);
                  setActionNotice(`Data ${data.account.name} berhasil ditambahkan.`);
                  fetchRegistrants();
                  setTimeout(() => setActionNotice(null), 3000);
                } catch {
                  setDataError('Tidak dapat terhubung ke server.');
                } finally {
                  setIsSavingAdd(false);
                }
              }}
              className="p-6 space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Pendaftar</label>
                <input
                  type="text"
                  required
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  placeholder="Contoh: Budi"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Usia (Tahun)</label>
                  <input
                    type="number"
                    min={5}
                    max={100}
                    required
                    value={addAge}
                    onChange={(e) => setAddAge(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-slate-900 focus:outline-none tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Waktu Daftar (Opsional)</label>
                  <input
                    type="text"
                    value={addRegisteredAt}
                    onChange={(e) => setAddRegisteredAt(e.target.value)}
                    placeholder="Contoh: 10/12/2026"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email atau Nomor HP</label>
                <input
                  type="text"
                  required
                  value={addContact}
                  onChange={(e) => setAddContact(e.target.value)}
                  placeholder="Contoh: pendaftar@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password Akun (Opsional)</label>
                <div className="relative">
                  <input
                    type={showAddPassword ? 'text' : 'password'}
                    minLength={6}
                    autoComplete="new-password"
                    value={addPassword}
                    onChange={(e) => setAddPassword(e.target.value)}
                    placeholder="Minimal 6 karakter jika ingin langsung aktif"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAddPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showAddPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showAddPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingAdd}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  {isSavingAdd ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminApp;
