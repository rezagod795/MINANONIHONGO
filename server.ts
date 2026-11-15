import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// In-Memory Cache to prevent duplicate GCP TTS API calls for identical words
const ttsCache = new Map<string, Buffer>();

// Server-side Account Storage (persisted to disk so login matches without re-registering)
interface ServerAccountRecord {
  id: string;
  name: string;
  age: number;
  contact: string;
  contactType: 'email' | 'phone';
  registeredAt: string;
  verified: boolean;
  xp?: number;
  profileLevel?: number;
  updatedAt?: string;
}

const accountsStore = new Map<string, ServerAccountRecord>();

function resolveAccountsFilePath(): string {
  const candidates = [
    path.resolve(process.cwd(), '.data', 'accounts.json'),
    path.resolve('/tmp', 'minanihongo_accounts.json'),
  ];
  for (const filePath of candidates) {
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      // Verify directory is writable
      fs.accessSync(dir, fs.constants.W_OK);
      return filePath;
    } catch {
      // Try next candidate
    }
  }
  return candidates[1];
}

const ACCOUNTS_FILE_PATH = resolveAccountsFilePath();

function normalizeAccountKey(rawIdentifier: string, typeHint?: 'email' | 'phone'): string {
  const trimmed = String(rawIdentifier || '').trim();
  if (!trimmed) return '';

  const isEmail = typeHint === 'email' || trimmed.includes('@');
  if (isEmail) {
    return `email:${trimmed.toLowerCase()}`;
  }

  let digits = trimmed.replace(/\D/g, '');
  if (!digits) {
    return `raw:${trimmed.toLowerCase()}`;
  }
  if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith('8')) {
    digits = `62${digits}`;
  }
  return `phone:${digits}`;
}

function loadAccountsFromDisk() {
  try {
    if (fs.existsSync(ACCOUNTS_FILE_PATH)) {
      const raw = fs.readFileSync(ACCOUNTS_FILE_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && item.contact) {
            const key = normalizeAccountKey(item.contact, item.contactType);
            if (key) accountsStore.set(key, item);
          }
        }
      }
    }
  } catch (err) {
    console.warn('Failed to load accounts store from disk:', err);
  }
}

function saveAccountsToDisk() {
  try {
    const dir = path.dirname(ACCOUNTS_FILE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const list = Array.from(accountsStore.values());
    fs.writeFileSync(ACCOUNTS_FILE_PATH, JSON.stringify(list, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Failed to persist accounts store to disk:', err);
  }
}

loadAccountsFromDisk();

async function startServer() {
  const app = express();

  app.use(express.json());

  // API Route: Health check & Cloud Run probes
  app.get(['/api/health', '/healthz', '/_health'], (req: Request, res: Response) => {
    res.json({ status: 'ok', server: 'full-stack' });
  });

  // API Route: Simpan akun terdaftar ke server (tidak diekspos ke publik)
  app.post('/api/accounts/register', (req: Request, res: Response) => {
    try {
      const { id, name, age, contact, contactType, registeredAt, verified, xp, profileLevel } = req.body || {};
      const cleanName = String(name || '').trim();
      const cleanContact = String(contact || '').trim();

      if (!cleanName || !cleanContact) {
        return res.status(400).json({ success: false, error: 'Nama dan kontak wajib diisi.' });
      }

      const resolvedType: 'email' | 'phone' =
        contactType === 'phone' || (!cleanContact.includes('@') && /^[0-9+\s-]+$/.test(cleanContact))
          ? 'phone'
          : 'email';

      const key = normalizeAccountKey(cleanContact, resolvedType);
      if (!key) {
        return res.status(400).json({ success: false, error: 'Format kontak tidak valid.' });
      }

      const existing = accountsStore.get(key);
      const record: ServerAccountRecord = {
        id: existing?.id || id || `usr_${Date.now()}`,
        name: cleanName,
        age: typeof age === 'number' && !isNaN(age) ? age : parseInt(String(age || '20'), 10) || 20,
        contact: cleanContact,
        contactType: resolvedType,
        registeredAt: existing?.registeredAt || registeredAt || new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }),
        verified: verified !== false,
        xp: typeof xp === 'number' ? xp : existing?.xp,
        profileLevel: typeof profileLevel === 'number' ? profileLevel : existing?.profileLevel,
        updatedAt: new Date().toISOString(),
      };

      accountsStore.set(key, record);
      saveAccountsToDisk();

      return res.json({ success: true, account: record });
    } catch (err: any) {
      console.error('Error in /api/accounts/register:', err);
      return res.status(500).json({ success: false, error: 'Gagal menyimpan akun di server.' });
    }
  });

  // API Route: Cek kecocokan akun saat login langsung tanpa daftar ulang
  app.post('/api/accounts/login', (req: Request, res: Response) => {
    try {
      const { identifier } = req.body || {};
      const cleanInput = String(identifier || '').trim();

      if (!cleanInput) {
        return res.status(400).json({ success: false, error: 'Silakan masukkan Email atau Nomor HP akun Anda.' });
      }

      const key = normalizeAccountKey(cleanInput);
      let matched = accountsStore.get(key);

      // Fallback exact lowercase contact match
      if (!matched) {
        const lower = cleanInput.toLowerCase();
        for (const acc of accountsStore.values()) {
          if (acc.contact.trim().toLowerCase() === lower) {
            matched = acc;
            break;
          }
        }
      }

      if (!matched || matched.verified === false) {
        return res.status(404).json({
          success: false,
          error: 'Akun belum terdaftar! Anda harus melakukan pendaftaran akun terlebih dahulu sebelum bisa masuk.',
        });
      }

      return res.json({ success: true, account: matched });
    } catch (err: any) {
      console.error('Error in /api/accounts/login:', err);
      return res.status(500).json({ success: false, error: 'Terjadi kesalahan saat memeriksa akun di server.' });
    }
  });

  // API Route: Perbarui profil / XP akun yang tersimpan di server
  app.post('/api/accounts/update', (req: Request, res: Response) => {
    try {
      const { contact, contactType, name, age, xp, profileLevel } = req.body || {};
      const cleanContact = String(contact || '').trim();
      if (!cleanContact) {
        return res.status(400).json({ success: false, error: 'Kontak akun diperlukan.' });
      }

      const key = normalizeAccountKey(cleanContact, contactType);
      const existing = accountsStore.get(key);
      if (!existing) {
        return res.status(404).json({ success: false, error: 'Akun tidak ditemukan di server.' });
      }

      const updated: ServerAccountRecord = {
        ...existing,
        ...(typeof name === 'string' && name.trim() ? { name: name.trim() } : {}),
        ...(typeof age === 'number' && !isNaN(age) ? { age } : {}),
        ...(typeof xp === 'number' ? { xp } : {}),
        ...(typeof profileLevel === 'number' ? { profileLevel } : {}),
        updatedAt: new Date().toISOString(),
      };

      accountsStore.set(key, updated);
      saveAccountsToDisk();

      return res.json({ success: true, account: updated });
    } catch (err: any) {
      console.error('Error in /api/accounts/update:', err);
      return res.status(500).json({ success: false, error: 'Gagal memperbarui akun di server.' });
    }
  });

  // API Route: Kirim OTP ke Pengguna (Email / FormSubmit)
  app.post('/api/send-otp', async (req: Request, res: Response) => {
    try {
      const { name, contact, type, otp } = req.body;
      if (!name || !contact || !otp) {
        return res.status(400).json({ error: "Data pendaftaran tidak lengkap" });
      }

      // Kirim email OTP jika kontak adalah email
      if (type === 'email' && contact.includes('@')) {
        try {
          await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(contact)}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify({
              _subject: `[MinaNihongo] Kode Verifikasi OTP Anda: ${otp}`,
              nama_pendaftar: name,
              kode_otp: otp,
              pesan: `Halo ${name},\n\nTerima kasih telah mendaftar di Aplikasi Pembelajaran Bahasa Jepang MinaNihongo.\n\nKode Verifikasi OTP Anda adalah: ${otp}\n\nMasukkan kode ini di aplikasi untuk mengaktifkan akun Anda. Kode ini berlaku selama 10 menit.`,
              _captcha: 'false',
              _template: 'box'
            })
          });
        } catch (mailErr) {
          console.warn("Direct user OTP mail dispatch warning:", mailErr);
        }
      }

      return res.json({ success: true, message: `Kode OTP berhasil disiapkan untuk ${contact}` });
    } catch (err: any) {
      console.error("Error in /api/send-otp:", err);
      return res.status(500).json({ error: "Gagal mengirim OTP", details: err.message });
    }
  });

  // API Route: Kirim Data Pendaftar Baru ke Gmail Admin (duta070905@gmail.com)
  app.post('/api/notify-admin', async (req: Request, res: Response) => {
    try {
      const { name, age, contact, type, contactType, registeredAt, verified } = req.body;
      const ADMIN_TOKEN = '5c6b4122d89cfc1d126427ba27ec8d3d';
      const contactMethod = (contactType === 'phone' || type === 'phone') ? 'Nomor HP' : 'Email (Gmail)';

      // Kirim notifikasi data pendaftar ke Gmail Admin
      try {
        await fetch(`https://formsubmit.co/ajax/${ADMIN_TOKEN}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify({
            _subject: `🎉 Pendaftar Baru MinaNihongo: ${name} (${age} Thn) [${contactMethod}]`,
            nama: name,
            usia: `${age} Tahun`,
            kontak: contact,
            tipe_kontak: contactMethod,
            status_verifikasi: verified ? 'TERVERIFIKASI (OTP Valid)' : 'Pending',
            waktu_pendaftaran: registeredAt || new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }),
            aplikasi: 'MinaNihongo - Aplikasi Belajar Bahasa Jepang',
            _captcha: 'false',
            _template: 'table'
          })
        });
      } catch (adminMailErr) {
        console.warn("Admin notification mail dispatch warning:", adminMailErr);
      }

      return res.json({ success: true, message: "Data pendaftar berhasil dikirim ke Admin." });
    } catch (err: any) {
      console.error("Error in /api/notify-admin:", err);
      return res.status(500).json({ error: "Gagal mengirim notifikasi admin", details: err.message });
    }
  });

  // API Route: Google Cloud Text-to-Speech proxy
  app.get('/api/tts', async (req: Request, res: Response) => {
    const text = req.query.text;
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: "Missing required 'text' query parameter" });
    }

    const trimmedText = text.trim();
    if (!trimmedText) {
      return res.status(400).json({ error: "Text parameter cannot be empty" });
    }

    // Try in-memory cache first
    if (ttsCache.has(trimmedText)) {
      const cachedBuffer = ttsCache.get(trimmedText)!;
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=31536000');
      return res.send(cachedBuffer);
    }

    // Retrieve API key. Prefer GCP_API_KEY, fallback to GEMINI_API_KEY.
    const apiKey = process.env.GCP_API_KEY || process.env.GEMINI_API_KEY;
    let audioBuffer: Buffer | null = null;

    // 1. If a well-formed Google Cloud API key is present (starts with AIza and has appropriate length), try GCP Text-to-Speech
    if (apiKey && apiKey.startsWith('AIza') && apiKey.length >= 35) {
      try {
        const url = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`;
        
        const payload = {
          input: { text: trimmedText },
          voice: {
            languageCode: 'ja-JP',
            name: 'ja-JP-Neural2-F' // Premium Neural2 female voice
          },
          audioConfig: {
            audioEncoding: 'MP3',
            speakingRate: 0.95,
            pitch: 0.0
          }
        };

        const apiResponse = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload)
        });

        if (apiResponse.ok) {
          const data = await apiResponse.json() as { audioContent?: string };
          if (data.audioContent) {
            audioBuffer = Buffer.from(data.audioContent, 'base64');
          }
        } else {
          console.warn(`GCP Cloud TTS unavailable (status ${apiResponse.status}), switching to high-fidelity TTS fallback.`);
        }
      } catch (err: any) {
        console.warn("GCP Cloud TTS request failed, switching to fallback:", err.message);
      }
    }

    // 2. If GCP Cloud TTS did not return audio (e.g. invalid/restricted/absent API key), seamlessly use Google TTS audio stream
    if (!audioBuffer) {
      try {
        const fallbackUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(trimmedText)}&tl=ja&client=tw-ob`;
        const fallbackRes = await fetch(fallbackUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
          }
        });

        if (fallbackRes.ok) {
          const arrayBuffer = await fallbackRes.arrayBuffer();
          audioBuffer = Buffer.from(arrayBuffer);
        } else {
          console.warn(`Google TTS fallback responded with status ${fallbackRes.status}`);
        }
      } catch (err: any) {
        console.warn("TTS stream fallback fetch error:", err.message);
      }
    }

    if (audioBuffer && audioBuffer.length > 0) {
      // Save to memory cache for fast replay
      ttsCache.set(trimmedText, audioBuffer);

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=31536000');
      return res.send(audioBuffer);
    }

    // If both server TTS methods were unavailable, return 503 so client's speech synthesis fallback plays
    return res.status(503).json({
      error: "TTS Service Unavailable",
      message: "Server TTS stream currently unreachable, use client speech synthesis."
    });
  });

  // Determine whether running in production mode
  const distPath = path.resolve(process.cwd(), 'dist');
  const hasDist = fs.existsSync(path.join(distPath, 'index.html'));
  const isProduction = process.env.NODE_ENV === 'production' || (!process.env.NODE_ENV && hasDist);

  if (!isProduction) {
    // Dynamic import of Vite ensures vite is never loaded in production containers
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
    console.log("Vite development server loaded as Express middleware.");
  } else {
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      const indexPath = path.join(distPath, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Not Found');
      }
    });
    console.log(`Serving static production assets from ${distPath}.`);
  }

  // Always bind strictly to port 3000 (Required for AI Studio dev container and Cloud Run app-container)
  const PORT = 3000;
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Application server running and listening on port ${PORT}`);
  });

  server.on('error', (err: any) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`Port ${PORT} already in use, proceeding...`);
    } else {
      console.error(`Error on port ${PORT}:`, err);
    }
  });
}

startServer().catch(err => {
  console.error("Failed to start the application server:", err);
});
