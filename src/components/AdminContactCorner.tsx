import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MessageCircle, X } from 'lucide-react';

interface AdminContactCornerProps {
  context?: 'login' | 'register';
  userEmail?: string;
}

export const AdminContactCorner: React.FC<AdminContactCornerProps> = ({
  context = 'login',
  userEmail = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const trimmedEmail = userEmail.trim();
  const whatsappText =
    context === 'login'
      ? trimmedEmail
        ? `Halo Admin MinaNihongo, saya butuh bantuan untuk masuk ke akun (${trimmedEmail}).`
        : 'Halo Admin MinaNihongo, saya butuh bantuan untuk masuk ke akun saya.'
      : trimmedEmail
      ? `Halo Admin MinaNihongo, saya butuh bantuan pendaftaran akun (${trimmedEmail}).`
      : 'Halo Admin MinaNihongo, saya butuh bantuan pendaftaran akun.';

  const whatsappUrl = `https://wa.me/6281935928784?text=${encodeURIComponent(whatsappText)}`;

  return (
    <>
      {/* Backdrop untuk menutup menu saat klik di luar */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="fixed right-3 top-2.5 sm:right-6 sm:top-4 z-50 flex flex-col items-end">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-label="Hubungi Admin"
          title="Hubungi Admin via WhatsApp"
          className="group flex flex-col items-center cursor-pointer focus:outline-none select-none"
        >
          {/* Tulisan "Hubungi Admin" tepat di atas kepala Doraemon */}
          <div className="relative mb-1">
            <div className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-white text-[#07264d] font-black text-[10px] sm:text-[11px] tracking-tight shadow-[0_4px_14px_rgba(0,0,0,0.45)] border-2 border-sky-400 whitespace-nowrap group-hover:bg-sky-50 transition-colors">
              Hubungi Admin
            </div>
            <div className="w-2 h-2 bg-white border-r-2 border-b-2 border-sky-400 rotate-45 mx-auto -mt-1.5" />
          </div>

          {/* Karakter Doraemon sedang menelepon */}
          <motion.div
            animate={{ y: [0, -3, 0] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
            className="relative w-16 h-16 sm:w-20 sm:h-20 drop-shadow-[0_6px_14px_rgba(0,0,0,0.55)] group-hover:scale-105 group-active:scale-95 transition-transform"
          >
            <svg
              viewBox="0 0 132 124"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-full h-full overflow-visible"
            >
              {/* Kaki Kiri & Kanan */}
              <ellipse cx="44" cy="112" rx="13" ry="6.5" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.4" />
              <ellipse cx="74" cy="112" rx="13" ry="6.5" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.4" />

              {/* Badan */}
              <path
                d="M36 72 C32 90, 34 106, 44 109 L74 109 C84 106, 86 90, 82 72 Z"
                fill="#0095E8"
                stroke="#0F172A"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />

              {/* Perut Putih */}
              <ellipse cx="59" cy="89" rx="18" ry="15" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />

              {/* Kantong Ajaib 4D */}
              <path
                d="M46 89 C46 98, 72 98, 72 89 Z"
                fill="#FFFFFF"
                stroke="#0F172A"
                strokeWidth="2"
                strokeLinejoin="round"
              />

              {/* Tangan Kiri (di samping badan) */}
              <path
                d="M36 76 C27 82, 25 89, 28 94"
                stroke="#0F172A"
                strokeWidth="14"
                strokeLinecap="round"
              />
              <path
                d="M36 76 C27 82, 25 89, 28 94"
                stroke="#0095E8"
                strokeWidth="9.5"
                strokeLinecap="round"
              />
              <circle cx="28" cy="95" r="7.2" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.2" />

              {/* Kepala Biru */}
              <circle cx="59" cy="43" r="32" fill="#0095E8" stroke="#0F172A" strokeWidth="2.5" />
              {/* Highlight Halus di Kepala */}
              <path
                d="M37 25 C43 17, 54 14, 65 15"
                stroke="#7DD3FC"
                strokeWidth="3"
                strokeLinecap="round"
                opacity="0.7"
              />

              {/* Wajah Putih */}
              <ellipse cx="59" cy="48" rx="25.5" ry="22.5" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />

              {/* Mata Kiri & Kanan */}
              <ellipse cx="51.5" cy="29" rx="6.2" ry="7.8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
              <ellipse cx="66.5" cy="29" rx="6.2" ry="7.8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
              {/* Pupil ceria menghadap depan */}
              <ellipse cx="53" cy="29.5" rx="2.3" ry="3.2" fill="#0F172A" />
              <circle cx="53.7" cy="28.3" r="0.9" fill="#FFFFFF" />
              <ellipse cx="65" cy="29.5" rx="2.3" ry="3.2" fill="#0F172A" />
              <circle cx="65.7" cy="28.3" r="0.9" fill="#FFFFFF" />

              {/* Hidung Merah */}
              <circle cx="59" cy="38.5" r="4.8" fill="#EF4444" stroke="#0F172A" strokeWidth="2" />
              <circle cx="57.4" cy="36.9" r="1.4" fill="#FFFFFF" />

              {/* Garis Tengah & Mulut Berbicara Ceria */}
              <line x1="59" y1="43.3" x2="59" y2="51.5" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
              <path
                d="M44 50.5 C49.5 62, 68.5 62, 74 50.5 Z"
                fill="#E11D48"
                stroke="#0F172A"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              {/* Lidah */}
              <path
                d="M51 56 C55.5 52.5, 62.5 52.5, 67 56 C63.5 59.5, 54.5 59.5, 51 56 Z"
                fill="#FB7185"
              />

              {/* Kumis Kiri */}
              <line x1="36" y1="40" x2="48" y2="42" stroke="#0F172A" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="34" y1="46" x2="47" y2="46" stroke="#0F172A" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="36" y1="52" x2="48" y2="50" stroke="#0F172A" strokeWidth="1.8" strokeLinecap="round" />

              {/* Kumis Kanan */}
              <line x1="70" y1="42" x2="82" y2="40" stroke="#0F172A" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="71" y1="46" x2="84" y2="46" stroke="#0F172A" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="70" y1="50" x2="82" y2="52" stroke="#0F172A" strokeWidth="1.8" strokeLinecap="round" />

              {/* Kalung Merah */}
              <rect x="40" y="69" width="38" height="5.5" rx="2.75" fill="#EF4444" stroke="#0F172A" strokeWidth="2" />
              {/* Lonceng Emas */}
              <circle cx="59" cy="75" r="5" fill="#FACC15" stroke="#0F172A" strokeWidth="1.8" />
              <line x1="55" y1="74.5" x2="63" y2="74.5" stroke="#0F172A" strokeWidth="1.4" />
              <circle cx="59" cy="76.8" r="1.2" fill="#0F172A" />

              {/* Kabel Telepon Melingkar */}
              <path
                d="M84 57 C88 64, 82 68, 86 73 C90 77, 84 82, 87 88"
                stroke="#0F172A"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
              />

              {/* Gagang Telepon (Merah/Emerald Klasik di Sisi Telinga & Mulut Kanan) */}
              <g transform="translate(80, 24) rotate(12)">
                <path
                  d="M10 3 C18 3, 21 9, 17 15 L14 29 C18 35, 13 42, 6 41 C2 40, 1 34, 4 30 L7 14 C3 10, 4 3, 10 3 Z"
                  fill="#10B981"
                  stroke="#0F172A"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                {/* Detail Earpiece & Mouthpiece */}
                <circle cx="10.5" cy="9" r="3" fill="#047857" />
                <circle cx="8.5" cy="35.5" r="3" fill="#047857" />
                {/* Kilau Gagang Telepon */}
                <path
                  d="M15 16 L13 27"
                  stroke="#6EE7B7"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </g>

              {/* Tangan Kanan Mengangkat Gagang Telepon ke Telinga */}
              <path
                d="M81 76 C96 74, 104 60, 99 47"
                stroke="#0F172A"
                strokeWidth="14"
                strokeLinecap="round"
              />
              <path
                d="M81 76 C96 74, 104 60, 99 47"
                stroke="#0095E8"
                strokeWidth="9.5"
                strokeLinecap="round"
              />
              {/* Tangan Putih Memegang Gagang Telepon */}
              <circle cx="97" cy="46" r="7.5" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.2" />

              {/* Gelombang Sinyal / Suara Telepon */}
              <path
                d="M108 26 C113 30, 113 37, 108 41"
                stroke="#FACC15"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M114 21 C122 27, 122 39, 114 46"
                stroke="#34D399"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </svg>
          </motion.div>
        </button>

        {/* Popover Pilihan Kontak Admin saat Doraemon diklik */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.94 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="mt-2 w-64 rounded-2xl bg-[#071830]/98 border border-cyan-400/50 shadow-[0_14px_36px_rgba(0,0,0,0.75),0_0_18px_rgba(56,189,248,0.2)] p-3.5 text-left"
            >
              <div className="flex items-start justify-between gap-2 mb-2.5">
                <div>
                  <p className="text-xs font-black text-white">Hubungi Admin</p>
                  <p className="text-[10.5px] text-cyan-200/80 leading-snug mt-0.5">
                    {context === 'login'
                      ? 'Butuh bantuan masuk atau lupa kata sandi?'
                      : 'Butuh bantuan pendaftaran atau kode OTP?'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1 rounded-lg text-cyan-200/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Tutup menu hubungi admin"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setIsOpen(false)}
                  className="w-full py-2.5 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 active:scale-[0.98] border border-emerald-400/45 text-emerald-200 font-bold text-xs flex items-center justify-between transition-all"
                >
                  <span className="flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-emerald-300 shrink-0" />
                    <span>WhatsApp Admin</span>
                  </span>
                  <span className="text-[10px] text-emerald-300/90 font-semibold">081935928784</span>
                </a>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
};
export default AdminContactCorner;
