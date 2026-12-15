import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ChevronRight, Download, ExternalLink, Smartphone, X } from "lucide-react";
import { ANDROID_INSTALL_STEPS, IOS_INSTALL_METHODS, LINKS } from "../data/content.js";

export default function DownloadModal({ open, initialStep = "choose", onClose }) {
  const [step, setStep] = useState(initialStep);
  const [iosMethod, setIosMethod] = useState("sidestore");

  useEffect(() => {
    if (open) setStep(initialStep || "choose");
  }, [open, initialStep]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const activeIos = IOS_INSTALL_METHODS.find((m) => m.id === iosMethod) || IOS_INSTALL_METHODS[0];

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="dl-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dl-modal-title"
            className="dl-modal-panel"
            initial={{ opacity: 0, scale: 0.94, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 18 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
          >
            <div className="dl-modal-header">
              <div className="dl-modal-head-left">
                {step !== "choose" ? (
                  <button
                    type="button"
                    className="dl-back-btn"
                    onClick={() => setStep("choose")}
                    aria-label="Kembali pilih perangkat"
                  >
                    <ArrowLeft size={18} />
                  </button>
                ) : null}
                <div>
                  <span className="dl-modal-eyebrow">Ocify Music v1.7.0</span>
                  <h2 id="dl-modal-title" className="dl-modal-title">
                    {step === "choose"
                      ? "Download Ocify"
                      : step === "ios"
                        ? "Download & Cara Install iOS"
                        : "Download untuk Android"}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                className="dl-close-btn"
                onClick={onClose}
                aria-label="Tutup jendela download"
              >
                <X size={20} />
              </button>
            </div>

            <AnimatePresence mode="wait">
              {step === "choose" ? (
                <motion.div
                  key="choose"
                  className="dl-choose-grid"
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.22 }}
                >
                  <button
                    type="button"
                    className="dl-platform-tile tile-android"
                    onClick={() => setStep("android")}
                  >
                    <span className="dl-tile-badge badge-green">Android</span>
                    <div className="dl-tile-row">
                      <div>
                        <strong>Download Android</strong>
                        <p>Install instan layar penuh + Equalizer 5-Band & Cloud Sync.</p>
                      </div>
                      <ChevronRight size={22} />
                    </div>
                  </button>

                  <button
                    type="button"
                    className="dl-platform-tile tile-ios"
                    onClick={() => setStep("ios")}
                  >
                    <span className="dl-tile-badge badge-yellow">iOS · iPhone (.ipa)</span>
                    <div className="dl-tile-row">
                      <div>
                        <strong>Download iOS + Cara Install</strong>
                        <p>Unduh Ocify.ipa v1.7.0 (audio latar AVPlayer) lengkap dengan panduan langkah demi langkah.</p>
                      </div>
                      <ChevronRight size={22} />
                    </div>
                  </button>
                </motion.div>
              ) : step === "ios" ? (
                <motion.div
                  key="ios"
                  className="dl-detail-body"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ duration: 0.24 }}
                >
                  <div className="dl-ios-hero-cta">
                    <div>
                      <strong>Ocify.ipa v1.7.0 (2,2 MB)</strong>
                      <span>Native Swift AVPlayer · Musik tetap hidup saat layar mati</span>
                    </div>
                    <a href={LINKS.iosIpa} className="pill-btn pill-btn-yellow">
                      <Download size={17} />
                      <span>Download IPA</span>
                    </a>
                  </div>

                  <div className="ios-method-tabs" role="tablist" aria-label="Pilih cara install iOS">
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

                  <p className="guide-summary">{activeIos.summary}</p>
                  <ol className="dl-steps-list">
                    {activeIos.steps.map((s) => (
                      <li key={s.step} className="dl-step-item">
                        <span className="guide-step-num guide-step-num-yellow">{s.step}</span>
                        <div>
                          <strong>{s.title}</strong>
                          <p>{s.desc}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </motion.div>
              ) : (
                <motion.div
                  key="android"
                  className="dl-detail-body"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ duration: 0.24 }}
                >
                  <div className="dl-ios-hero-cta dl-android-hero-cta">
                    <div>
                      <strong>Ocify Android App (v1.7.0)</strong>
                      <span>Ringan, layar penuh, bebas iklan, Auto-Update otomatis</span>
                    </div>
                    <a
                      href={LINKS.webApp}
                      target="_blank"
                      rel="noreferrer"
                      className="pill-btn pill-btn-green"
                    >
                      <Smartphone size={17} />
                      <span>Buka & Install</span>
                    </a>
                  </div>

                  <ol className="dl-steps-list">
                    {ANDROID_INSTALL_STEPS.map((s) => (
                      <li key={s.step} className="dl-step-item">
                        <span className="guide-step-num guide-step-num-green">{s.step}</span>
                        <div>
                          <strong>{s.title}</strong>
                          <p>{s.desc}</p>
                        </div>
                      </li>
                    ))}
                  </ol>

                  <div className="dl-android-footer">
                    <a
                      href={LINKS.webApp}
                      target="_blank"
                      rel="noreferrer"
                      className="pill-btn pill-btn-outline"
                    >
                      <span>Buka ocify-music.vercel.app</span>
                      <ExternalLink size={15} />
                    </a>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
