import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Download, ExternalLink, Smartphone } from "lucide-react";
import { ANDROID_INSTALL_STEPS, IOS_INSTALL_METHODS, LINKS } from "../data/content.js";

export default function DownloadSection({ onOpenDownload }) {
  const [selectedPlatform, setSelectedPlatform] = useState("ios");
  const [iosMethod, setIosMethod] = useState("sidestore");

  const activeIosGuide =
    IOS_INSTALL_METHODS.find((m) => m.id === iosMethod) || IOS_INSTALL_METHODS[0];

  return (
    <section id="download" className="section-block download-spotlight-section">
      <div className="download-orb-backdrop" aria-hidden="true">
        <div className="download-neon-orb">
          <svg viewBox="0 0 400 400" fill="none" className="download-orb-arcs">
            <path
              d="M78 154C160 126 266 132 332 174"
              stroke="#121212"
              strokeWidth="32"
              strokeLinecap="round"
            />
            <path
              d="M98 216C168 193 256 198 312 234"
              stroke="#121212"
              strokeWidth="26"
              strokeLinecap="round"
            />
            <path
              d="M120 272C176 256 244 260 288 288"
              stroke="#121212"
              strokeWidth="20"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      <div className="container-narrow download-spotlight-inner">
        <motion.div
          className="section-heading-center"
          initial={{ opacity: 0, y: 26 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={{ duration: 0.55 }}
        >
          <h2 className="display-h2">
            Inilah tempat kamu mendengarkan musik tanpa batas.
          </h2>
          <p className="section-subcopy">
            Pilih perangkat Android atau iOS (iPhone) untuk mulai mengunduh Ocify Music v1.7.0.
          </p>
        </motion.div>

        <div className="platform-cards-column">
          {/* Android Card: Spotify Green Accent */}
          <motion.article
            className={`plan-card${selectedPlatform === "android" ? " is-selected-green" : ""}`}
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.48 }}
          >
            <div className="plan-corner-ribbon ribbon-green">Gratis · Instalasi 10 Detik</div>
            <div className="plan-card-body">
              <div className="plan-brand-row">
                <img src="/logo.png" alt="" width="22" height="22" className="plan-mini-logo" />
                <span>Ocify untuk Perangkat Mobile</span>
              </div>
              <h3 className="plan-title title-green">Android</h3>
              <p className="plan-price-line">
                <strong>Gratis Selamanya</strong>
                <span>Web App & PWA layar penuh · Auto-Update</span>
              </p>
              <hr className="plan-divider" />
              <ul className="plan-feature-list">
                <li><Check size={16} /> Streaming lagu penuh, DJ remix, koplo, dan chart terbaru</li>
                <li><Check size={16} /> Equalizer DSP 5-Band aktif langsung di perangkat Android</li>
                <li><Check size={16} /> Sinkronisasi foto profil, playlist & Wrapped via Neon Cloud</li>
                <li><Check size={16} /> Ringan, cepat, tanpa memenuhi memori penyimpanan HP</li>
              </ul>
              <div className="plan-actions-row">
                <motion.button
                  type="button"
                  className="pill-btn pill-btn-green pill-btn-full"
                  onClick={() => {
                    setSelectedPlatform("android");
                    onOpenDownload("android");
                  }}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <Download size={18} />
                  <span>Download untuk Android</span>
                </motion.button>
              </div>
              <p className="plan-legal-note">
                Berjalan mulus di Chrome Android. Klik tombol di atas untuk langsung membuka dan melihat panduan install layar penuh.
              </p>
            </div>
          </motion.article>

          {/* iOS Card: Neon Lime-Yellow Accent (2026 Platinum Aesthetic) */}
          <motion.article
            className={`plan-card${selectedPlatform === "ios" ? " is-selected-yellow" : ""}`}
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.48, delay: 0.08 }}
          >
            <div className="plan-corner-ribbon ribbon-yellow">Ocify.ipa v1.7.0 · Native AVPlayer</div>
            <div className="plan-card-body">
              <div className="plan-brand-row">
                <img src="/logo.png" alt="" width="22" height="22" className="plan-mini-logo" />
                <span>Aplikasi Native iPhone (IPA)</span>
              </div>
              <h3 className="plan-title title-yellow">iOS / iPhone</h3>
              <p className="plan-price-line">
                <strong>Ocify.ipa (2,2 MB)</strong>
                <span>Tanpa Jailbreak · Musik tetap jalan saat layar mati</span>
              </p>
              <hr className="plan-divider" />
              <ul className="plan-feature-list">
                <li><Check size={16} /> Mesin audio native Swift AVPlayer di luar browser</li>
                <li><Check size={16} /> Musik tetap hidup saat keluar aplikasi & mengunci layar</li>
                <li><Check size={16} /> Kontrol penuh di Lock Screen, Dynamic Island & AirPods</li>
                <li><Check size={16} /> Auto-Update OTA untuk tampilan, profil cloud & fitur baru</li>
              </ul>
              <div className="plan-actions-row">
                <motion.a
                  href={LINKS.iosIpa}
                  className="pill-btn pill-btn-yellow pill-btn-full"
                  onClick={() => setSelectedPlatform("ios")}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <Download size={18} />
                  <span>Download Ocify.ipa untuk iOS</span>
                </motion.a>
                <button
                  type="button"
                  className="pill-btn pill-btn-outline pill-btn-full"
                  onClick={() => setSelectedPlatform("ios")}
                >
                  <Smartphone size={17} />
                  <span>Lihat Cara Install iOS</span>
                </button>
              </div>
              <p className="plan-legal-note">
                Mendukung iOS 14 ke atas. Tidak memerlukan jailbreak, dapat dipasang melalui SideStore, AltStore, atau Sideloadly.
              </p>
            </div>
          </motion.article>
        </div>

        {/* Inline Interactive Guide Switcher right below the platform cards */}
        <motion.div
          className="inline-guide-box"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.48 }}
        >
          <div className="inline-guide-head">
            <div>
              <span className="section-eyebrow">Panduan Instalasi</span>
              <h3 className="inline-guide-title">
                {selectedPlatform === "ios"
                  ? "Cara Download & Install Ocify di iOS (iPhone)"
                  : "Cara Install Ocify di Android"}
              </h3>
            </div>
            <div className="guide-platform-switch" role="tablist" aria-label="Pilih panduan platform">
              <button
                type="button"
                role="tab"
                aria-selected={selectedPlatform === "ios"}
                className={selectedPlatform === "ios" ? "is-active-yellow" : ""}
                onClick={() => setSelectedPlatform("ios")}
              >
                Panduan iOS
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={selectedPlatform === "android"}
                className={selectedPlatform === "android" ? "is-active-green" : ""}
                onClick={() => setSelectedPlatform("android")}
              >
                Panduan Android
              </button>
            </div>
          </div>

          <AnimatePresence mode="wait">
            {selectedPlatform === "ios" ? (
              <motion.div
                key="ios-guide"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.26 }}
              >
                <div className="ios-method-tabs" role="tablist" aria-label="Metode instalasi iOS">
                  {IOS_INSTALL_METHODS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={iosMethod === m.id}
                      className={`ios-method-chip${iosMethod === m.id ? " is-active" : ""}`}
                      onClick={() => setIosMethod(m.id)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <p className="guide-summary">{activeIosGuide.summary}</p>
                <ol className="guide-steps-grid">
                  {activeIosGuide.steps.map((s) => (
                    <li key={s.step} className="guide-step-card">
                      <span className="guide-step-num guide-step-num-yellow">{s.step}</span>
                      <div>
                        <strong>{s.title}</strong>
                        <p>{s.desc}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="guide-footer-cta">
                  <a href={LINKS.iosIpa} className="pill-btn pill-btn-yellow">
                    <Download size={17} />
                    <span>Download Ocify.ipa (v1.7.0)</span>
                  </a>
                  <a
                    href={LINKS.sidestoreSite}
                    target="_blank"
                    rel="noreferrer"
                    className="pill-btn pill-btn-outline"
                  >
                    <span>Buka SideStore</span>
                    <ExternalLink size={15} />
                  </a>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="android-guide"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.26 }}
              >
                <p className="guide-summary">
                  Pasang Ocify langsung dari Google Chrome Android agar tampil layar penuh seperti aplikasi Play Store.
                </p>
                <ol className="guide-steps-grid">
                  {ANDROID_INSTALL_STEPS.map((s) => (
                    <li key={s.step} className="guide-step-card">
                      <span className="guide-step-num guide-step-num-green">{s.step}</span>
                      <div>
                        <strong>{s.title}</strong>
                        <p>{s.desc}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="guide-footer-cta">
                  <a
                    href={LINKS.webApp}
                    target="_blank"
                    rel="noreferrer"
                    className="pill-btn pill-btn-green"
                  >
                    <span>Buka & Install untuk Android</span>
                    <ExternalLink size={16} />
                  </a>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <div className="web-player-fallback-link">
          <a href={LINKS.webApp} target="_blank" rel="noreferrer">
            Atau langsung dengarkan Ocify lewat browser secara gratis.
          </a>
        </div>
      </div>
    </section>
  );
}
