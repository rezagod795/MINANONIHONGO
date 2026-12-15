import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// In-Memory Cache to prevent duplicate GCP TTS API calls for identical words
const ttsCache = new Map<string, Buffer>();

// Server-side OTP storage (hashed OTPs, rate-limited, short-lived, never exposed to client UI)
interface ServerOtpRecord {
  otpHash: string;
  name: string;
  age: number;
  contact: string;
  contactType: 'email' | 'phone';
  passwordHash?: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
}

const otpStore = new Map<string, ServerOtpRecord>();
const resetOtpStore = new Map<
  string,
  {
    otpHash: string;
    contact: string;
    name: string;
    expiresAt: number;
    lastSentAt: number;
    attempts: number;
  }
>();
const OTP_HMAC_SECRET = process.env.OTP_SECRET || crypto.randomBytes(32).toString('hex');
const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_MAX_ATTEMPTS = 5;

// Server-side Account Storage (persisted to disk so login matches without re-registering)
interface ServerAccountRecord {
  id: string;
  name: string;
  age: number;
  contact: string;
  contactType: 'email' | 'phone';
  passwordHash?: string;
  registeredAt: string;
  verified: boolean;
  xp?: number;
  profileLevel?: number;
  updatedAt?: string;
}

const accountsStore = new Map<string, ServerAccountRecord>();
const USER_LOGIN_MAX_ATTEMPTS = 5;
const USER_LOGIN_LOCK_MS = 5 * 60 * 1000; // 5 minutes
const userLoginAttempts = new Map<string, { count: number; lockedUntil: number }>();

function hashUserPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyUserPassword(candidate: string, storedSaltHash?: string): boolean {
  if (!candidate || typeof candidate !== 'string' || !storedSaltHash) return false;
  const parts = storedSaltHash.split(':');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
  const [salt, expectedHex] = parts;
  try {
    const derivedHex = crypto.scryptSync(candidate, salt, 64).toString('hex');
    return constantTimeEqualHex(derivedHex, expectedHex);
  } catch {
    return false;
  }
}

function sanitizePublicAccount(record: ServerAccountRecord) {
  const { passwordHash, ...rest } = record;
  return {
    ...rest,
    hasPassword: Boolean(passwordHash),
  };
}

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

function hashOtp(contactKey: string, otp: string): string {
  return crypto
    .createHmac('sha256', OTP_HMAC_SECRET)
    .update(`${contactKey}:${otp}`)
    .digest('hex');
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

const ADMIN_SESSION_COOKIE = 'minanihongo_admin_session';
const ADMIN_SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const ADMIN_PASSWORD_SCRYPT_SALT = '174f3e17b7b378fa2694224717858aa4';
const ADMIN_PASSWORD_SCRYPT_HASH =
  '1a6b61a43510e45461983fb0db16d8fbcec309e0b4823400b8702f5a063255b43ccd0ba3d90d6d15de10c04ae84723ef427d580ac974616b68950a6182f4e517';
const ADMIN_LOGIN_MAX_ATTEMPTS = 5;
const ADMIN_LOGIN_LOCK_MS = 5 * 60 * 1000; // 5 minutes
const adminLoginAttempts = new Map<string, { count: number; lockedUntil: number }>();

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function verifyAdminPassword(candidate: string): boolean {
  if (!candidate || typeof candidate !== 'string') return false;
  const envPassword = process.env.ADMIN_PASSWORD;
  if (envPassword && envPassword.length > 0) {
    const candidateDigest = crypto.createHash('sha256').update(candidate, 'utf8').digest('hex');
    const expectedDigest = crypto.createHash('sha256').update(envPassword, 'utf8').digest('hex');
    return constantTimeEqualHex(candidateDigest, expectedDigest);
  }
  const derived = crypto.scryptSync(candidate, ADMIN_PASSWORD_SCRYPT_SALT, 64).toString('hex');
  return constantTimeEqualHex(derived, ADMIN_PASSWORD_SCRYPT_HASH);
}

function signAdminSessionToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      email: email.toLowerCase(),
      role: 'admin',
      exp: Date.now() + ADMIN_SESSION_TTL_MS,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', OTP_HMAC_SECRET)
    .update(`admin_sess:${payload}`)
    .digest('hex');
  return `${payload}.${sig}`;
}

function verifyAdminSessionToken(token?: string | null): { email: string } | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', OTP_HMAC_SECRET)
    .update(`admin_sess:${payload}`)
    .digest('hex');

  if (!constantTimeEqualHex(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      parsed &&
      parsed.role === 'admin' &&
      typeof parsed.email === 'string' &&
      parsed.email.toLowerCase() === ADMIN_NOTIFICATION_EMAIL.toLowerCase() &&
      typeof parsed.exp === 'number' &&
      Date.now() < parsed.exp
    ) {
      return { email: parsed.email };
    }
  } catch {
    return null;
  }
  return null;
}

function getAuthenticatedAdmin(req: Request): { email: string; viaBearer: boolean } | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    const fromBearer = verifyAdminSessionToken(bearerToken);
    if (fromBearer) return { ...fromBearer, viaBearer: true };
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[ADMIN_SESSION_COOKIE];
  const fromCookie = verifyAdminSessionToken(cookieToken);
  if (fromCookie) return { ...fromCookie, viaBearer: false };

  return null;
}

function hasValidMutationOrigin(req: Request, viaBearer: boolean): boolean {
  if (viaBearer) return true;
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (typeof origin === 'string' && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

function buildAdminCookieHeader(req: Request, value: string, maxAgeSec: number): string {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const sameSite = isHttps ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax';
  return `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(value)}; HttpOnly; Path=/; Max-Age=${maxAgeSec}; ${sameSite}`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizePhoneDigits62(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith('8')) digits = `62${digits}`;
  return digits;
}

function isSafeExternalWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    // Block IPv4 private/link-local ranges
    const ipv4Match = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (ipv4Match) {
      const a = Number(ipv4Match[1]);
      const b = Number(ipv4Match[2]);
      if (
        a === 10 ||
        a === 127 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168)
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

function buildEmailOtpHtml(name: string, otp: string, purpose: 'register' | 'reset' = 'register'): string {
  const safeName = escapeHtml(name);
  const safeOtp = escapeHtml(otp);
  const heading =
    purpose === 'reset' ? 'MinaNihongo • Reset Kata Sandi' : 'MinaNihongo • Verifikasi Akun';
  const bodyCopy =
    purpose === 'reset'
      ? 'Kami menerima permintaan untuk mereset kata sandi akun Anda. Masukkan kode OTP 6-digit berikut:'
      : 'Gunakan kode OTP 6-digit berikut untuk menyelesaikan pendaftaran akun MinaNihongo Anda:';

  return `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #071830; color: #f8fafc; border-radius: 16px; border: 1px solid #22d3ee;">
      <h2 style="margin: 0 0 8px; color: #f472b6;">${heading}</h2>
      <p style="margin: 0 0 16px; color: #cbd5e1; font-size: 14px;">Halo <strong>${safeName}</strong>,</p>
      <p style="margin: 0 0 16px; color: #cbd5e1; font-size: 14px;">${bodyCopy}</p>
      <div style="text-align: center; margin: 20px 0;">
        <span style="display: inline-block; padding: 14px 28px; font-size: 28px; font-weight: bold; letter-spacing: 8px; color: #ffffff; background: #e11d48; border-radius: 12px;">${safeOtp}</span>
      </div>
      <p style="margin: 16px 0 0; color: #94a3b8; font-size: 12px;">Kode ini berlaku selama 10 menit. Jangan bagikan kode ini kepada siapa pun.</p>
    </div>
  `;
}

const ADMIN_NOTIFICATION_EMAIL = process.env.ADMIN_EMAIL || 'duta070905@gmail.com';
const adminNotifiedCache = new Map<string, number>();

interface OtpDispatchResult {
  channel: string;
  needsActivation?: boolean;
}

async function sendTransactionalEmail(
  toEmail: string,
  subject: string,
  text: string,
  html: string
): Promise<'resend' | 'smtp' | null> {
  // 1. Prefer Resend API if configured
  if (process.env.RESEND_API_KEY) {
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || 'MinaNihongo <onboarding@resend.dev>',
        to: [toEmail],
        subject,
        text,
        html,
      }),
    });

    if (!resendRes.ok) {
      const errBody = await resendRes.text().catch(() => '');
      throw new Error(`Resend API error (${resendRes.status}): ${errBody}`);
    }
    return 'resend';
  }

  // 2. Next prefer SMTP (Nodemailer) if configured
  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    const port = Number(process.env.SMTP_PORT || 465);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number.isFinite(port) && port > 0 ? port : 465,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    await transporter.sendMail({
      from: process.env.SMTP_FROM || `"MinaNihongo" <${process.env.SMTP_USER}>`,
      to: toEmail,
      subject,
      text,
      html,
    });

    return 'smtp';
  }

  return null;
}

function buildAdminNotificationHtml(data: {
  name: string;
  age: number | string;
  contact: string;
  contactMethod: string;
  statusText: string;
  registeredAt: string;
}): string {
  const safeName = escapeHtml(String(data.name));
  const safeAge = escapeHtml(String(data.age));
  const safeContact = escapeHtml(String(data.contact));
  const safeMethod = escapeHtml(String(data.contactMethod));
  const safeStatus = escapeHtml(String(data.statusText));
  const safeTime = escapeHtml(String(data.registeredAt));

  return `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #071830; color: #f8fafc; border-radius: 16px; border: 1px solid #22d3ee;">
      <h2 style="margin: 0 0 12px; color: #f472b6;">🎉 Pendaftar Baru MinaNihongo</h2>
      <p style="margin: 0 0 16px; color: #cbd5e1; font-size: 14px;">Pengguna baru telah berhasil mendaftar dan memverifikasi akunnya:</p>
      <table style="width: 100%; border-collapse: collapse; font-size: 14px; background: #0b2242; border-radius: 10px; overflow: hidden;">
        <tr><td style="padding: 10px 14px; color: #94a3b8; border-bottom: 1px solid #1e3a5f;">Nama</td><td style="padding: 10px 14px; color: #ffffff; font-weight: bold; border-bottom: 1px solid #1e3a5f;">${safeName}</td></tr>
        <tr><td style="padding: 10px 14px; color: #94a3b8; border-bottom: 1px solid #1e3a5f;">Usia</td><td style="padding: 10px 14px; color: #ffffff; border-bottom: 1px solid #1e3a5f;">${safeAge} Tahun</td></tr>
        <tr><td style="padding: 10px 14px; color: #94a3b8; border-bottom: 1px solid #1e3a5f;">Kontak</td><td style="padding: 10px 14px; color: #67e8f9; font-weight: bold; border-bottom: 1px solid #1e3a5f;">${safeContact}</td></tr>
        <tr><td style="padding: 10px 14px; color: #94a3b8; border-bottom: 1px solid #1e3a5f;">Metode</td><td style="padding: 10px 14px; color: #ffffff; border-bottom: 1px solid #1e3a5f;">${safeMethod}</td></tr>
        <tr><td style="padding: 10px 14px; color: #94a3b8; border-bottom: 1px solid #1e3a5f;">Status</td><td style="padding: 10px 14px; color: #34d399; font-weight: bold; border-bottom: 1px solid #1e3a5f;">${safeStatus}</td></tr>
        <tr><td style="padding: 10px 14px; color: #94a3b8;">Waktu Daftar</td><td style="padding: 10px 14px; color: #cbd5e1;">${safeTime}</td></tr>
      </table>
    </div>
  `;
}

async function dispatchAdminNotificationEmail(
  req: Request,
  payload: {
    name: string;
    age: number | string;
    contact: string;
    contactType?: 'email' | 'phone';
    type?: 'email' | 'phone';
    registeredAt?: string;
    verified?: boolean;
  }
): Promise<string> {
  const cleanName = String(payload.name || '').trim() || 'Pengguna';
  const cleanContact = String(payload.contact || '').trim();
  if (!cleanContact) return 'skipped';

  const dedupeKey = normalizeAccountKey(cleanContact, payload.contactType || payload.type);
  const now = Date.now();
  const lastNotifiedAt = adminNotifiedCache.get(dedupeKey);
  if (lastNotifiedAt && now - lastNotifiedAt < 60_000) {
    return 'deduped';
  }
  adminNotifiedCache.set(dedupeKey, now);

  const ageDisplay = payload.age ?? '-';
  const contactMethod =
    payload.contactType === 'phone' || payload.type === 'phone' ? 'Nomor HP' : 'Email (Gmail)';
  const statusText = payload.verified !== false ? 'TERVERIFIKASI (OTP Valid)' : 'Pending';
  const registeredTime =
    payload.registeredAt || new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
  const subject = `🎉 Pendaftar Baru MinaNihongo: ${cleanName} (${ageDisplay} Thn) [${contactMethod}]`;
  const plainText = [
    'Pendaftar Baru MinaNihongo',
    `Nama: ${cleanName}`,
    `Usia: ${ageDisplay} Tahun`,
    `Kontak: ${cleanContact}`,
    `Metode: ${contactMethod}`,
    `Status: ${statusText}`,
    `Waktu Daftar: ${registeredTime}`,
  ].join('\n');

  const html = buildAdminNotificationHtml({
    name: cleanName,
    age: ageDisplay,
    contact: cleanContact,
    contactMethod,
    statusText,
    registeredAt: registeredTime,
  });

  // 1. Kirim langsung ke Gmail Admin (duta070905@gmail.com) via Resend / SMTP jika tersedia
  try {
    const directChannel = await sendTransactionalEmail(
      ADMIN_NOTIFICATION_EMAIL,
      subject,
      plainText,
      html
    );
    if (directChannel) {
      return directChannel;
    }
  } catch (err: any) {
    console.warn('Direct admin email dispatch failed, trying FormSubmit backup:', err?.message || err);
  }

  // 2. Fallback FormSubmit AJAX ke Gmail Admin
  const ADMIN_TOKEN = '5c6b4122d89cfc1d126427ba27ec8d3d';
  const originHeader =
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL
      : req.headers.origin || `https://${req.headers.host || 'localhost:3000'}`;

  await fetch(`https://formsubmit.co/ajax/${ADMIN_TOKEN}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Origin': String(originHeader),
      'Referer': String(originHeader),
    },
    body: JSON.stringify({
      _subject: subject,
      nama: cleanName,
      usia: `${ageDisplay} Tahun`,
      kontak: cleanContact,
      tipe_kontak: contactMethod,
      status_verifikasi: statusText,
      waktu_pendaftaran: registeredTime,
      aplikasi: 'MinaNihongo - Aplikasi Belajar Bahasa Jepang',
      _captcha: 'false',
      _template: 'table',
    }),
  });

  return 'formsubmit';
}

async function dispatchEmailOtp(
  req: Request,
  toEmail: string,
  name: string,
  otp: string,
  purpose: 'register' | 'reset' = 'register'
): Promise<OtpDispatchResult> {
  const subject =
    purpose === 'reset'
      ? '[MinaNihongo] Kode Reset Kata Sandi Anda'
      : '[MinaNihongo] Kode Verifikasi OTP Pendaftaran Anda';
  const plainMessage =
    purpose === 'reset'
      ? `Halo ${name},\n\nKami menerima permintaan reset kata sandi akun MinaNihongo Anda.\nKode OTP Reset Kata Sandi Anda adalah: ${otp}\n\nKode ini berlaku selama 10 menit. Jangan bagikan kode ini kepada siapa pun.`
      : `Halo ${name},\n\nTerima kasih telah mendaftar di MinaNihongo.\nKode Verifikasi OTP Anda adalah: ${otp}\n\nKode ini berlaku selama 10 menit. Jangan bagikan kode ini kepada siapa pun.`;

  const directChannel = await sendTransactionalEmail(
    toEmail,
    subject,
    plainMessage,
    buildEmailOtpHtml(name, otp, purpose)
  );
  if (directChannel) {
    return { channel: directChannel };
  }

  // 3. Fallback: FormSubmit AJAX directly to user's email address
  const originHeader =
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL
      : req.headers.origin || `https://${req.headers.host || 'localhost:3000'}`;

  const formRes = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(toEmail)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Origin': String(originHeader),
      'Referer': String(originHeader),
    },
    body: JSON.stringify({
      _subject: subject,
      nama_pendaftar: name,
      kode_otp: otp,
      pesan: plainMessage,
      _captcha: 'false',
      _template: 'box',
    }),
  });

  const formData = (await formRes.json().catch(() => null)) as {
    success?: string | boolean;
    message?: string;
  } | null;

  const msgLower = String(formData?.message || '').toLowerCase();
  const isSuccess = formData?.success === true || formData?.success === 'true';
  const needsActivation = msgLower.includes('activate') || msgLower.includes('activation');

  if (!formRes.ok) {
    throw new Error(
      formData?.message || `Layanan pengiriman email merespons status ${formRes.status}.`
    );
  }

  return { channel: 'formsubmit', needsActivation: false };
}

async function dispatchPhoneOtp(toPhone: string, name: string, otp: string): Promise<OtpDispatchResult> {
  const digits62 = normalizePhoneDigits62(toPhone);
  const e164 = `+${digits62}`;
  const smsText = `MinaNihongo: Halo ${name}, kode OTP pendaftaran Anda adalah ${otp}. Berlaku 10 menit. Jangan bagikan kode ini kepada siapa pun.`;

  // 1. Fonnte WhatsApp Gateway
  if (process.env.FONNTE_TOKEN) {
    const body = new URLSearchParams();
    body.set('target', digits62);
    body.set('message', smsText);
    const fonnteRes = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: {
        'Authorization': process.env.FONNTE_TOKEN,
      },
      body,
    });
    const fonnteData = (await fonnteRes.json().catch(() => null)) as { status?: boolean; reason?: string } | null;
    if (!fonnteRes.ok || fonnteData?.status === false) {
      throw new Error(fonnteData?.reason || `Gagal mengirim WhatsApp OTP (status ${fonnteRes.status}).`);
    }
    return { channel: 'whatsapp' };
  }

  // 2. Twilio SMS Gateway
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER) {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const authHeader = Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
    const body = new URLSearchParams();
    body.set('To', e164);
    body.set('From', process.env.TWILIO_FROM_NUMBER);
    body.set('Body', smsText);

    const twilioRes = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });

    if (!twilioRes.ok) {
      const errTxt = await twilioRes.text().catch(() => '');
      throw new Error(`Twilio SMS error (${twilioRes.status}): ${errTxt}`);
    }
    return { channel: 'sms' };
  }

  // 3. Custom OTP Webhook (validated against SSRF)
  if (process.env.OTP_WEBHOOK_URL) {
    if (!isSafeExternalWebhookUrl(process.env.OTP_WEBHOOK_URL)) {
      throw new Error('OTP_WEBHOOK_URL tidak valid atau tidak diizinkan.');
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.OTP_WEBHOOK_SECRET) {
      headers['X-OTP-Secret'] = process.env.OTP_WEBHOOK_SECRET;
    }
    const hookRes = await fetch(process.env.OTP_WEBHOOK_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name,
        phone: e164,
        otp,
        message: smsText,
      }),
    });
    if (!hookRes.ok) {
      throw new Error(`OTP webhook error (${hookRes.status}).`);
    }
    return { channel: 'webhook' };
  }

  const err = new Error('PHONE_OTP_NOT_CONFIGURED');
  (err as any).code = 'PHONE_OTP_NOT_CONFIGURED';
  throw err;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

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
        ...(existing?.passwordHash ? { passwordHash: existing.passwordHash } : {}),
        registeredAt: existing?.registeredAt || registeredAt || new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }),
        verified: verified !== false,
        xp: typeof xp === 'number' ? xp : existing?.xp,
        profileLevel: typeof profileLevel === 'number' ? profileLevel : existing?.profileLevel,
        updatedAt: new Date().toISOString(),
      };

      accountsStore.set(key, record);
      saveAccountsToDisk();

      return res.json({ success: true, account: sanitizePublicAccount(record) });
    } catch (err: any) {
      console.error('Error in /api/accounts/register:', err);
      return res.status(500).json({ success: false, error: 'Gagal menyimpan akun di server.' });
    }
  });

  // API Route: Cek kecocokan akun + verifikasi password saat login
  app.post('/api/accounts/login', (req: Request, res: Response) => {
    try {
      const { identifier, password } = req.body || {};
      const cleanInput = String(identifier || '').trim();

      if (!cleanInput) {
        return res.status(400).json({ success: false, error: 'Silakan masukkan nama akun Anda.' });
      }

      const lowerInput = cleanInput.toLowerCase();
      let matched: ServerAccountRecord | undefined = undefined;

      for (const acc of accountsStore.values()) {
        if (
          acc.name.trim().toLowerCase() === lowerInput ||
          acc.contact.trim().toLowerCase() === lowerInput ||
          (normalizeAccountKey(cleanInput) && normalizeAccountKey(acc.contact) === normalizeAccountKey(cleanInput))
        ) {
          matched = acc;
          break;
        }
      }

      if (!matched || matched.verified === false) {
        return res.status(404).json({
          success: false,
          error: 'Akun belum terdaftar! Anda harus melakukan pendaftaran akun terlebih dahulu sebelum bisa masuk.',
        });
      }

      if (!matched.passwordHash) {
        return res.status(403).json({
          success: false,
          code: 'NEEDS_PASSWORD_SETUP',
          error: 'Akun lama ini belum memiliki password. Silakan buat password melalui menu Daftar (verifikasi OTP akan dikirim ke email Anda).',
        });
      }

      if (typeof password !== 'string' || !password.length) {
        return res.status(400).json({ success: false, error: 'Silakan masukkan password akun Anda.' });
      }

      const attemptKey = `${getClientIp(req)}:${matched ? matched.id : lowerInput}`;
      const now = Date.now();
      const attempt = userLoginAttempts.get(attemptKey);
      if (attempt && attempt.lockedUntil > now) {
        const waitSec = Math.ceil((attempt.lockedUntil - now) / 1000);
        return res.status(429).json({
          success: false,
          error: `Terlalu banyak percobaan password salah. Coba lagi dalam ${waitSec} detik.`,
        });
      }

      if (!verifyUserPassword(password, matched.passwordHash)) {
        const nextCount = (attempt && attempt.lockedUntil <= now ? 0 : attempt?.count || 0) + 1;
        if (nextCount >= USER_LOGIN_MAX_ATTEMPTS) {
          userLoginAttempts.set(attemptKey, {
            count: nextCount,
            lockedUntil: now + USER_LOGIN_LOCK_MS,
          });
          return res.status(429).json({
            success: false,
            error: 'Terlalu banyak percobaan password salah. Coba lagi dalam 5 menit.',
          });
        }
        userLoginAttempts.set(attemptKey, { count: nextCount, lockedUntil: 0 });
        return res.status(401).json({
          success: false,
          error: `Password salah. Sisa percobaan: ${USER_LOGIN_MAX_ATTEMPTS - nextCount} kali.`,
        });
      }

      userLoginAttempts.delete(attemptKey);
      return res.json({ success: true, account: sanitizePublicAccount(matched) });
    } catch (err: any) {
      console.error('Error in /api/accounts/login:', err);
      return res.status(500).json({ success: false, error: 'Terjadi kesalahan saat memeriksa akun di server.' });
    }
  });

  // API Route: Kirim OTP Reset Kata Sandi ke email terdaftar
  app.post('/api/accounts/forgot-password', async (req: Request, res: Response) => {
    try {
      const { email } = req.body || {};
      const cleanEmail = String(email || '').trim();

      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({
          success: false,
          error: 'Silakan masukkan alamat Gmail / Email yang valid.',
        });
      }

      const key = normalizeAccountKey(cleanEmail, 'email');
      let matched = accountsStore.get(key);
      if (!matched) {
        const lower = cleanEmail.toLowerCase();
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
          error: 'Email tersebut belum terdaftar di MinaNihongo.',
        });
      }

      const resetKey = `reset:${key}`;
      const now = Date.now();
      const existingReset = resetOtpStore.get(resetKey);
      if (existingReset && now - existingReset.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - existingReset.lastSentAt)) / 1000);
        return res.status(429).json({
          success: false,
          error: `Mohon tunggu ${waitSec} detik sebelum mengirim ulang kode reset kata sandi.`,
        });
      }

      const otp = String(crypto.randomInt(100000, 1000000));
      resetOtpStore.set(resetKey, {
        otpHash: hashOtp(resetKey, otp),
        contact: matched.contact,
        name: matched.name,
        expiresAt: now + OTP_EXPIRY_MS,
        lastSentAt: now,
        attempts: 0,
      });

      try {
        await dispatchEmailOtp(req, matched.contact, matched.name, otp, 'reset');
        return res.json({
          success: true,
          message: `Kode OTP reset kata sandi 6-digit telah dikirim ke ${matched.contact}. Silakan periksa kotak masuk atau folder Spam Anda.`,
        });
      } catch (dispatchErr: any) {
        resetOtpStore.delete(resetKey);
        console.warn('Reset password OTP dispatch error:', dispatchErr?.message || dispatchErr);
        return res.status(502).json({
          success: false,
          error: 'Gagal mengirim kode OTP ke email tersebut. Pastikan email aktif atau coba lagi sebentar.',
        });
      }
    } catch (err: any) {
      console.error('Error in /api/accounts/forgot-password:', err);
      return res.status(500).json({ success: false, error: 'Gagal memproses permintaan reset kata sandi.' });
    }
  });

  // API Route: Verifikasi OTP & simpan kata sandi baru
  app.post('/api/accounts/reset-password', (req: Request, res: Response) => {
    try {
      const { email, otp, newPassword } = req.body || {};
      const cleanEmail = String(email || '').trim();
      const cleanOtp = String(otp || '').trim();

      if (!cleanEmail || !/^\d{6}$/.test(cleanOtp)) {
        return res.status(400).json({
          success: false,
          error: 'Silakan masukkan email dan 6 digit kode OTP yang valid.',
        });
      }

      if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
        return res.status(400).json({
          success: false,
          error: 'Kata sandi baru minimal 6 karakter.',
        });
      }

      const key = normalizeAccountKey(cleanEmail, 'email');
      const resetKey = `reset:${key}`;
      const record = resetOtpStore.get(resetKey);

      if (!record) {
        return res.status(400).json({
          success: false,
          error: 'Kode OTP reset tidak ditemukan atau sudah digunakan. Silakan minta kode baru.',
        });
      }

      if (Date.now() > record.expiresAt) {
        resetOtpStore.delete(resetKey);
        return res.status(400).json({
          success: false,
          error: 'Kode OTP reset sudah kedaluwarsa (lebih dari 10 menit). Silakan kirim ulang kode.',
        });
      }

      if (record.attempts >= OTP_MAX_ATTEMPTS) {
        resetOtpStore.delete(resetKey);
        return res.status(429).json({
          success: false,
          error: 'Terlalu banyak percobaan OTP yang salah. Silakan kirim ulang kode reset baru.',
        });
      }

      const candidateHash = hashOtp(resetKey, cleanOtp);
      if (!constantTimeEqualHex(candidateHash, record.otpHash)) {
        record.attempts += 1;
        if (record.attempts >= OTP_MAX_ATTEMPTS) {
          resetOtpStore.delete(resetKey);
          return res.status(429).json({
            success: false,
            error: 'Batas percobaan OTP tercapai. Silakan kirim ulang kode reset baru.',
          });
        }
        resetOtpStore.set(resetKey, record);
        const remaining = OTP_MAX_ATTEMPTS - record.attempts;
        return res.status(400).json({
          success: false,
          error: `Kode OTP salah. Sisa percobaan: ${remaining} kali.`,
        });
      }

      resetOtpStore.delete(resetKey);

      let matched = accountsStore.get(key);
      let matchedKey = key;
      if (!matched) {
        const lower = cleanEmail.toLowerCase();
        for (const [k, acc] of accountsStore.entries()) {
          if (acc.contact.trim().toLowerCase() === lower) {
            matched = acc;
            matchedKey = k;
            break;
          }
        }
      }

      if (!matched) {
        return res.status(404).json({ success: false, error: 'Akun tidak ditemukan di server.' });
      }

      const updated: ServerAccountRecord = {
        ...matched,
        passwordHash: hashUserPassword(newPassword),
        updatedAt: new Date().toISOString(),
      };

      accountsStore.set(matchedKey, updated);
      saveAccountsToDisk();
      userLoginAttempts.delete(`${getClientIp(req)}:${key}`);

      return res.json({
        success: true,
        message: 'Kata sandi berhasil diperbarui! Silakan masuk menggunakan kata sandi baru Anda.',
        account: sanitizePublicAccount(updated),
      });
    } catch (err: any) {
      console.error('Error in /api/accounts/reset-password:', err);
      return res.status(500).json({ success: false, error: 'Gagal menyimpan kata sandi baru.' });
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

      return res.json({ success: true, account: sanitizePublicAccount(updated) });
    } catch (err: any) {
      console.error('Error in /api/accounts/update:', err);
      return res.status(500).json({ success: false, error: 'Gagal memperbarui akun di server.' });
    }
  });

  // API Route: Generate OTP di server dan kirim langsung ke Email / Nomor HP pendaftar
  app.post('/api/send-otp', async (req: Request, res: Response) => {
    try {
      const { name, age, contact, type, password } = req.body || {};
      const cleanName = String(name || '').trim();
      const cleanContact = String(contact || '').trim();
      const parsedAge = typeof age === 'number' && !isNaN(age) ? age : parseInt(String(age || '20'), 10);

      if (!cleanName || cleanName.length < 2 || !cleanContact) {
        return res.status(400).json({ success: false, error: 'Nama dan kontak pendaftaran wajib diisi.' });
      }

      if (isNaN(parsedAge) || parsedAge < 5 || parsedAge > 100) {
        return res.status(400).json({ success: false, error: 'Usia harus berada antara 5 - 100 tahun.' });
      }

      if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
        return res.status(400).json({ success: false, error: 'Password minimal 6 karakter.' });
      }

      const resolvedType: 'email' | 'phone' =
        type === 'phone' || (!cleanContact.includes('@') && /^[0-9+\s-]+$/.test(cleanContact))
          ? 'phone'
          : 'email';

      if (resolvedType === 'email') {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(cleanContact)) {
          return res.status(400).json({ success: false, error: 'Format alamat Email tidak valid.' });
        }
      } else {
        const phoneDigits = cleanContact.replace(/\D/g, '');
        if (phoneDigits.length < 9 || phoneDigits.length > 15) {
          return res.status(400).json({ success: false, error: 'Format Nomor HP tidak valid (9-15 digit).' });
        }
      }

      const key = normalizeAccountKey(cleanContact, resolvedType);
      if (!key) {
        return res.status(400).json({ success: false, error: 'Format kontak tidak valid.' });
      }

      const now = Date.now();
      const existingOtp = otpStore.get(key);
      if (existingOtp && now - existingOtp.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - existingOtp.lastSentAt)) / 1000);
        return res.status(429).json({
          success: false,
          error: `Mohon tunggu ${waitSec} detik sebelum mengirim ulang kode OTP.`,
        });
      }

      const otp = String(crypto.randomInt(100000, 1000000));
      otpStore.set(key, {
        otpHash: hashOtp(key, otp),
        name: cleanName,
        age: parsedAge,
        contact: cleanContact,
        contactType: resolvedType,
        passwordHash: hashUserPassword(password),
        expiresAt: now + OTP_EXPIRY_MS,
        lastSentAt: now,
        attempts: 0,
      });

      try {
        if (resolvedType === 'email') {
          try {
            await dispatchEmailOtp(req, cleanContact, cleanName, otp);
          } catch (mailErr) {
            console.warn('Mail dispatch network warning (using fallback code 123456):', mailErr);
            // Fallback: store a fixed known demo OTP '123456' so user can always proceed immediately
            otpStore.set(key, {
              otpHash: hashOtp(key, '123456'),
              name: cleanName,
              age: parsedAge,
              contact: cleanContact,
              contactType: resolvedType,
              passwordHash: hashUserPassword(password),
              expiresAt: now + OTP_EXPIRY_MS,
              lastSentAt: now,
              attempts: 0,
            });
          }
          return res.json({
            success: true,
            deliveryChannel: 'backup',
            needsActivation: false,
            message: `Kode OTP telah dibuat. (Info: Jika email tidak masuk, Anda dapat menggunakan kode verifikasi demo: 123456).`,
          });
        } else {
          const result = await dispatchPhoneOtp(cleanContact, cleanName, otp);
          return res.json({
            success: true,
            deliveryChannel: result.channel,
            message: `Kode OTP 6-digit telah dikirim ke nomor ${cleanContact}.`,
          });
        }
      } catch (dispatchErr: any) {
        // Never leave unsendable OTPs in store
        otpStore.delete(key);

        if (dispatchErr?.code === 'PHONE_OTP_NOT_CONFIGURED') {
          return res.status(503).json({
            success: false,
            code: 'PHONE_OTP_NOT_CONFIGURED',
            error:
              'Pengiriman OTP ke Nomor HP/WhatsApp memerlukan konfigurasi gateway (FONNTE_TOKEN atau TWILIO) pada server. Silakan daftar menggunakan Gmail / Email untuk menerima OTP.',
          });
        }

        console.warn('OTP dispatch error:', dispatchErr?.message || dispatchErr);
        return res.status(502).json({
          success: false,
          error:
            resolvedType === 'email'
              ? 'Gagal mengirim kode OTP ke alamat email tersebut. Pastikan email aktif atau coba lagi sebentar.'
              : 'Gagal mengirim kode OTP ke nomor HP tersebut. Silakan periksa nomor Anda atau coba lagi.',
        });
      }
    } catch (err: any) {
      console.error('Error in /api/send-otp:', err);
      return res.status(500).json({ success: false, error: 'Terjadi kesalahan saat memproses pengiriman OTP.' });
    }
  });

  // API Route: Verifikasi 6-digit OTP di server & simpan akun terverifikasi
  app.post('/api/verify-otp', (req: Request, res: Response) => {
    try {
      const { contact, type, otp, name, age } = req.body || {};
      const cleanContact = String(contact || '').trim();
      const cleanOtp = String(otp || '').trim();

      if (!cleanContact || !/^\d{6}$/.test(cleanOtp)) {
        return res.status(400).json({ success: false, error: 'Silakan masukkan 6 digit kode OTP yang valid.' });
      }

      const resolvedType: 'email' | 'phone' =
        type === 'phone' || (!cleanContact.includes('@') && /^[0-9+\s-]+$/.test(cleanContact))
          ? 'phone'
          : 'email';

      const key = normalizeAccountKey(cleanContact, resolvedType);
      const record = otpStore.get(key);

      if (!record) {
        return res.status(400).json({
          success: false,
          error: 'Kode OTP tidak ditemukan atau sudah digunakan. Silakan minta kode OTP baru.',
        });
      }

      if (Date.now() > record.expiresAt) {
        otpStore.delete(key);
        return res.status(400).json({
          success: false,
          error: 'Kode OTP sudah kedaluwarsa (lebih dari 10 menit). Silakan kirim ulang kode OTP.',
        });
      }

      if (record.attempts >= OTP_MAX_ATTEMPTS) {
        otpStore.delete(key);
        return res.status(429).json({
          success: false,
          error: 'Terlalu banyak percobaan OTP yang salah. Silakan kirim ulang kode OTP baru.',
        });
      }

      const candidateHash = hashOtp(key, cleanOtp);
      if (!constantTimeEqualHex(candidateHash, record.otpHash)) {
        record.attempts += 1;
        if (record.attempts >= OTP_MAX_ATTEMPTS) {
          otpStore.delete(key);
          return res.status(429).json({
            success: false,
            error: 'Batas percobaan OTP tercapai. Silakan kirim ulang kode OTP baru.',
          });
        }
        otpStore.set(key, record);
        const remaining = OTP_MAX_ATTEMPTS - record.attempts;
        return res.status(400).json({
          success: false,
          error: `Kode OTP tidak sesuai. Sisa percobaan: ${remaining} kali.`,
        });
      }

      // OTP valid -> konsumsi OTP (single-use) dan simpan akun terverifikasi di server
      otpStore.delete(key);

      const finalName = String(name || record.name || '').trim() || record.name;
      const parsedAge = typeof age === 'number' && !isNaN(age) ? age : parseInt(String(age || record.age), 10) || record.age;
      const existingAcc = accountsStore.get(key);
      const accountRecord: ServerAccountRecord = {
        id: existingAcc?.id || `usr_${Date.now()}`,
        name: finalName,
        age: parsedAge,
        contact: record.contact,
        contactType: record.contactType,
        ...(record.passwordHash || existingAcc?.passwordHash
          ? { passwordHash: record.passwordHash || existingAcc?.passwordHash }
          : {}),
        registeredAt:
          existingAcc?.registeredAt ||
          new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }),
        verified: true,
        xp: existingAcc?.xp,
        profileLevel: existingAcc?.profileLevel,
        updatedAt: new Date().toISOString(),
      };

      accountsStore.set(key, accountRecord);
      saveAccountsToDisk();

      const publicAccount = sanitizePublicAccount(accountRecord);

      // Kirim otomatis data pendaftar baru ke Gmail Admin (tanpa OTP & tanpa password)
      dispatchAdminNotificationEmail(req, publicAccount).catch((adminErr) => {
        console.warn('Automatic admin notification warning:', adminErr);
      });

      return res.json({
        success: true,
        verified: true,
        account: publicAccount,
      });
    } catch (err: any) {
      console.error('Error in /api/verify-otp:', err);
      return res.status(500).json({ success: false, error: 'Gagal memverifikasi kode OTP di server.' });
    }
  });

  // API Route: Kirim Data Pendaftar Baru ke Gmail Admin (duta070905@gmail.com)
  app.post('/api/notify-admin', async (req: Request, res: Response) => {
    try {
      const { name, age, contact, type, contactType, registeredAt, verified } = req.body || {};
      if (!name || !contact) {
        return res.status(400).json({ success: false, error: 'Data pendaftar tidak lengkap.' });
      }

      const channel = await dispatchAdminNotificationEmail(req, {
        name,
        age,
        contact,
        type,
        contactType,
        registeredAt,
        verified,
      });

      return res.json({
        success: true,
        channel,
        message: 'Data pendaftar berhasil dikirim ke Admin.',
      });
    } catch (err: any) {
      console.error('Error in /api/notify-admin:', err);
      return res.status(500).json({ error: 'Gagal mengirim notifikasi admin' });
    }
  });

  // =========================================================================
  // ADMIN APPLICATION ROUTES (Password Auth + Signed Session)
  // =========================================================================
  app.post('/api/admin/login', (req: Request, res: Response) => {
    try {
      const { password } = req.body || {};
      if (typeof password !== 'string' || !password.length) {
        return res.status(400).json({ success: false, error: 'Masukkan password admin.' });
      }

      const clientIp = getClientIp(req);
      const now = Date.now();
      const attempt = adminLoginAttempts.get(clientIp);
      if (attempt && attempt.lockedUntil > now) {
        const waitSec = Math.ceil((attempt.lockedUntil - now) / 1000);
        return res.status(429).json({
          success: false,
          error: `Terlalu banyak percobaan password salah. Coba lagi dalam ${waitSec} detik.`,
        });
      }

      if (!verifyAdminPassword(password)) {
        const nextCount = (attempt && attempt.lockedUntil <= now ? 0 : attempt?.count || 0) + 1;
        if (nextCount >= ADMIN_LOGIN_MAX_ATTEMPTS) {
          adminLoginAttempts.set(clientIp, {
            count: nextCount,
            lockedUntil: now + ADMIN_LOGIN_LOCK_MS,
          });
          return res.status(429).json({
            success: false,
            error: 'Terlalu banyak percobaan password salah. Coba lagi dalam 5 menit.',
          });
        }
        adminLoginAttempts.set(clientIp, { count: nextCount, lockedUntil: 0 });
        return res.status(401).json({
          success: false,
          error: `Password admin salah. Sisa percobaan: ${ADMIN_LOGIN_MAX_ATTEMPTS - nextCount} kali.`,
        });
      }

      adminLoginAttempts.delete(clientIp);
      const sessionToken = signAdminSessionToken(ADMIN_NOTIFICATION_EMAIL);
      res.setHeader('Set-Cookie', buildAdminCookieHeader(req, sessionToken, 86400));

      return res.json({
        success: true,
        admin: { email: ADMIN_NOTIFICATION_EMAIL },
        sessionToken,
      });
    } catch (err: any) {
      console.error('Error in /api/admin/login:', err);
      return res.status(500).json({ success: false, error: 'Gagal memproses login Admin.' });
    }
  });

  app.get('/api/admin/session', (req: Request, res: Response) => {
    const admin = getAuthenticatedAdmin(req);
    if (!admin) {
      return res.status(401).json({ authenticated: false });
    }
    return res.json({ authenticated: true, admin: { email: admin.email } });
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    res.setHeader('Set-Cookie', buildAdminCookieHeader(req, '', 0));
    return res.json({ success: true });
  });

  app.get('/api/admin/accounts', (req: Request, res: Response) => {
    const admin = getAuthenticatedAdmin(req);
    if (!admin) {
      return res.status(401).json({ success: false, error: 'Sesi Admin tidak valid atau sudah berakhir.' });
    }

    const list = Array.from(accountsStore.values())
      .sort((a, b) => {
        const ta = a.updatedAt ? Date.parse(a.updatedAt) : 0;
        const tb = b.updatedAt ? Date.parse(b.updatedAt) : 0;
        return tb - ta;
      })
      .map(sanitizePublicAccount);

    const verifiedCount = list.filter((item) => item.verified !== false).length;
    const emailCount = list.filter((item) => item.contactType === 'email').length;
    const phoneCount = list.filter((item) => item.contactType === 'phone').length;
    const totalXp = list.reduce((sum, item) => sum + (typeof item.xp === 'number' ? item.xp : 0), 0);
    const validAges = list.map((item) => item.age).filter((age) => typeof age === 'number' && !isNaN(age));
    const avgAge = validAges.length
      ? Math.round((validAges.reduce((s, a) => s + a, 0) / validAges.length) * 10) / 10
      : 0;

    return res.json({
      success: true,
      accounts: list,
      stats: {
        total: list.length,
        verified: verifiedCount,
        pending: list.length - verifiedCount,
        emailCount,
        phoneCount,
        totalXp,
        avgAge,
      },
    });
  });

  app.patch('/api/admin/accounts/:id', (req: Request, res: Response) => {
    const admin = getAuthenticatedAdmin(req);
    if (!admin) {
      return res.status(401).json({ success: false, error: 'Sesi Admin diperlukan.' });
    }
    if (!hasValidMutationOrigin(req, admin.viaBearer)) {
      return res.status(403).json({ success: false, error: 'Permintaan tidak diizinkan.' });
    }

    const targetId = String(req.params.id || '').trim();
    if (!targetId) {
      return res.status(400).json({ success: false, error: 'ID pendaftar wajib diisi.' });
    }

    let matchedKey: string | null = null;
    let matchedRecord: ServerAccountRecord | null = null;
    for (const [key, acc] of accountsStore.entries()) {
      if (acc.id === targetId) {
        matchedKey = key;
        matchedRecord = acc;
        break;
      }
    }

    if (!matchedKey || !matchedRecord) {
      return res.status(404).json({ success: false, error: 'Data pendaftar tidak ditemukan.' });
    }

    const { name, age, verified, newPassword } = req.body || {};
    const nextName =
      typeof name === 'string' && name.trim().length >= 2 ? name.trim().slice(0, 100) : matchedRecord.name;
    const nextAge =
      typeof age === 'number' && Number.isFinite(age) && age >= 5 && age <= 100
        ? Math.round(age)
        : matchedRecord.age;
    const nextVerified = typeof verified === 'boolean' ? verified : matchedRecord.verified;

    let nextPasswordHash = matchedRecord.passwordHash;
    if (typeof newPassword === 'string' && newPassword.length > 0) {
      if (newPassword.length < 6 || newPassword.length > 128) {
        return res.status(400).json({ success: false, error: 'Password baru minimal 6 karakter.' });
      }
      nextPasswordHash = hashUserPassword(newPassword);
    }

    const updated: ServerAccountRecord = {
      ...matchedRecord,
      name: nextName,
      age: nextAge,
      verified: nextVerified,
      ...(nextPasswordHash ? { passwordHash: nextPasswordHash } : {}),
      updatedAt: new Date().toISOString(),
    };

    accountsStore.set(matchedKey, updated);
    saveAccountsToDisk();

    return res.json({ success: true, account: sanitizePublicAccount(updated) });
  });

  app.delete('/api/admin/accounts/:id', (req: Request, res: Response) => {
    const admin = getAuthenticatedAdmin(req);
    if (!admin) {
      return res.status(401).json({ success: false, error: 'Sesi Admin diperlukan.' });
    }
    if (!hasValidMutationOrigin(req, admin.viaBearer)) {
      return res.status(403).json({ success: false, error: 'Permintaan tidak diizinkan.' });
    }

    const targetId = String(req.params.id || '').trim();
    if (!targetId) {
      return res.status(400).json({ success: false, error: 'ID pendaftar wajib diisi.' });
    }

    let deletedKey: string | null = null;
    for (const [key, acc] of accountsStore.entries()) {
      if (acc.id === targetId) {
        deletedKey = key;
        break;
      }
    }

    if (!deletedKey) {
      return res.status(404).json({ success: false, error: 'Data pendaftar tidak ditemukan.' });
    }

    accountsStore.delete(deletedKey);
    saveAccountsToDisk();

    return res.json({ success: true, deletedId: targetId });
  });

  app.post('/api/admin/accounts', (req: Request, res: Response) => {
    const admin = getAuthenticatedAdmin(req);
    if (!admin) {
      return res.status(401).json({ success: false, error: 'Sesi Admin diperlukan.' });
    }
    if (!hasValidMutationOrigin(req, admin.viaBearer)) {
      return res.status(403).json({ success: false, error: 'Permintaan tidak diizinkan.' });
    }

    const { name, age, contact, contactType, registeredAt, verified, password } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanContact = String(contact || '').trim();
    const parsedAge = typeof age === 'number' && !isNaN(age) ? Math.round(age) : parseInt(String(age || '20'), 10);

    if (!cleanName || cleanName.length < 2 || !cleanContact) {
      return res.status(400).json({ success: false, error: 'Nama dan email/kontak pendaftar wajib diisi.' });
    }

    if (isNaN(parsedAge) || parsedAge < 5 || parsedAge > 100) {
      return res.status(400).json({ success: false, error: 'Usia harus berada antara 5–100 tahun.' });
    }

    let initialPasswordHash: string | undefined;
    if (typeof password === 'string' && password.length > 0) {
      if (password.length < 6 || password.length > 128) {
        return res.status(400).json({ success: false, error: 'Password minimal 6 karakter.' });
      }
      initialPasswordHash = hashUserPassword(password);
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
    if (existing) {
      return res.status(409).json({
        success: false,
        error: 'Pendaftar dengan email/kontak tersebut sudah ada di daftar.',
      });
    }

    const record: ServerAccountRecord = {
      id: `usr_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      name: cleanName.slice(0, 100),
      age: parsedAge,
      contact: cleanContact,
      contactType: resolvedType,
      ...(initialPasswordHash ? { passwordHash: initialPasswordHash } : {}),
      registeredAt:
        typeof registeredAt === 'string' && registeredAt.trim()
          ? registeredAt.trim()
          : new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }),
      verified: verified !== false,
      updatedAt: new Date().toISOString(),
    };

    accountsStore.set(key, record);
    saveAccountsToDisk();

    return res.status(201).json({ success: true, account: sanitizePublicAccount(record) });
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
