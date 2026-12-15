import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";
import { Pause, Play } from "lucide-react";
import { HERO_KEYWORDS } from "../data/content.js";

export default function ScrollHero({ onOpenDownload }) {
  const trackRef = useRef(null);
  const [kwIndex, setKwIndex] = useState(0);
  const [motionPlaying, setMotionPlaying] = useState(true);

  useEffect(() => {
    if (!motionPlaying) return undefined;
    const timer = window.setInterval(() => {
      setKwIndex((prev) => (prev + 1) % HERO_KEYWORDS.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [motionPlaying]);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ["start start", "end end"],
  });

  // Matches the 2026 Spotify scrolling hero expansion choreography:
  // Initial copy fades up while the circular 3-arc masked stage expands to full bleed.
  const introOpacity = useTransform(scrollYProgress, [0, 0.34], [1, 0]);
  const introY = useTransform(scrollYProgress, [0, 0.34], [0, -48]);
  const orbScale = useTransform(scrollYProgress, [0.05, 0.62], [1, 2.35]);
  const orbX = useTransform(scrollYProgress, [0.05, 0.62], ["0%", "-18%"]);
  const orbRadius = useTransform(scrollYProgress, [0.25, 0.65], ["50%", "0%"]);
  const arcOpacity = useTransform(scrollYProgress, [0.2, 0.65], [1, 0.24]);
  const statementOpacity = useTransform(scrollYProgress, [0.46, 0.78], [0, 1]);
  const statementY = useTransform(scrollYProgress, [0.46, 0.78], [44, 0]);

  return (
    <section id="top" ref={trackRef} className="hero-scroll-track">
      <div className="hero-sticky-stage">
        <div className="hero-orb-layer" aria-hidden="true">
          <motion.div
            className={`hero-orb-shell${motionPlaying ? " is-animating" : ""}`}
            style={{ scale: orbScale, x: orbX, borderRadius: orbRadius }}
          >
            <div className="hero-orb-backdrop">
              <div className="hero-orb-blob hero-orb-blob-1" />
              <div className="hero-orb-blob hero-orb-blob-2" />
              <div className="hero-orb-blob hero-orb-blob-3" />
              <div className="hero-orb-eq">
                {Array.from({ length: 14 }).map((_, i) => (
                  <span key={i} style={{ "--bar-idx": i }} />
                ))}
              </div>
              <div className="hero-orb-grain" />
            </div>

            <motion.svg
              className="hero-orb-arcs"
              viewBox="0 0 400 400"
              fill="none"
              style={{ opacity: arcOpacity }}
            >
              <path
                d="M72 152C155 124 268 128 338 172"
                stroke="#121212"
                strokeWidth="36"
                strokeLinecap="round"
              />
              <path
                d="M92 216C166 192 258 197 316 234"
                stroke="#121212"
                strokeWidth="30"
                strokeLinecap="round"
              />
              <path
                d="M114 274C174 256 244 260 292 290"
                stroke="#121212"
                strokeWidth="24"
                strokeLinecap="round"
              />
            </motion.svg>
          </motion.div>
        </div>

        <motion.div
          className="hero-content-grid"
          style={{ opacity: introOpacity, y: introY }}
        >
          <div className="hero-copy-col">
            <h1 className="hero-display-title">
              <span className="hero-line">Tempat terbaik</span>
              <span className="hero-line">untuk</span>
              <span className="hero-line hero-keyword-slot">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={HERO_KEYWORDS[kwIndex]}
                    className="hero-kinetic-word"
                    initial={{ y: 36, opacity: 0, filter: "blur(6px)" }}
                    animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                    exit={{ y: -36, opacity: 0, filter: "blur(6px)" }}
                    transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {HERO_KEYWORDS[kwIndex]}
                  </motion.span>
                </AnimatePresence>
              </span>
            </h1>

            <p className="hero-subcopy">
              Dengarkan jutaan lagu penuh, DJ viral, dan chart terbaru tanpa batas.
              Gratis di Android, iOS native AVPlayer, dan browser.
            </p>

            <div className="hero-cta-row">
              <motion.button
                type="button"
                className="pill-btn pill-btn-green"
                onClick={() => onOpenDownload("choose")}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.97 }}
              >
                Download Sekarang
              </motion.button>
              <motion.a
                href="#download"
                className="pill-btn pill-btn-outline"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.98 }}
              >
                Pilih Android & iOS
              </motion.a>
            </div>

            <p className="hero-footnote">
              Tersedia untuk iPhone (Ocify.ipa v1.7.0 dengan audio latar penuh) dan Android.
              Auto-Update OTA aktif tanpa repot.
            </p>
          </div>
        </motion.div>

        <motion.div
          className="hero-statement-overlay"
          style={{ opacity: statementOpacity, y: statementY }}
        >
          <div className="hero-statement-inner">
            <span className="eyebrow-pill">Ocify Music 2026</span>
            <h2 className="hero-statement-title">
              Sebagai ruang musik modern, Ocify membuat penggemar dan artis favoritmu
              selalu terhubung di setiap momen.
            </h2>
          </div>
        </motion.div>

        <button
          type="button"
          className="hero-pause-btn"
          onClick={() => setMotionPlaying((v) => !v)}
          aria-label={motionPlaying ? "Jeda animasi latar" : "Putar animasi latar"}
          title={motionPlaying ? "Jeda animasi" : "Putar animasi"}
        >
          {motionPlaying ? <Pause size={18} /> : <Play size={18} />}
        </button>
      </div>
    </section>
  );
}
