import React from "react";
import { motion } from "framer-motion";
import { Headphones, Music2, SlidersHorizontal, Sparkles } from "lucide-react";
import { CORE_BENEFITS } from "../data/content.js";

const ICON_MAP = {
  music: Music2,
  headphones: Headphones,
  sparkles: Sparkles,
  sliders: SlidersHorizontal,
};

export default function BenefitGrid({ onOpenDownload }) {
  return (
    <section className="section-block benefit-section">
      <div className="container-narrow">
        <motion.div
          className="section-heading-center"
          initial={{ opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="section-eyebrow">Ocify Music</span>
          <h2 className="display-h2">
            Dirancang untuk pecinta musik yang menginginkan lebih
          </h2>
        </motion.div>

        <div className="benefit-grid-2x2">
          {CORE_BENEFITS.map((item, idx) => {
            const Icon = ICON_MAP[item.icon] || Music2;
            return (
              <motion.article
                key={item.id}
                className="benefit-item"
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{
                  duration: 0.48,
                  delay: idx * 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                <div className="benefit-icon-ring" aria-hidden="true">
                  <Icon size={24} strokeWidth={2.2} />
                </div>
                <h3 className="benefit-title">{item.title}</h3>
                <p className="benefit-desc">{item.desc}</p>
              </motion.article>
            );
          })}
        </div>

        <motion.div
          className="benefit-cta-cluster"
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.45 }}
        >
          <motion.button
            type="button"
            className="pill-btn pill-btn-green"
            onClick={() => onOpenDownload("choose")}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.97 }}
          >
            Download Gratis
          </motion.button>
          <motion.button
            type="button"
            className="pill-btn pill-btn-outline"
            onClick={() => onOpenDownload("ios")}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.98 }}
          >
            Lihat Cara Install iOS
          </motion.button>
        </motion.div>

        <motion.div
          className="floating-vinyl-emblem"
          animate={{ y: [0, -14, 0], rotate: [-2, 2, -2] }}
          transition={{ duration: 5.2, repeat: Infinity, ease: "easeInOut" }}
          aria-hidden="true"
        >
          <div className="vinyl-emblem-glow" />
          <div className="vinyl-emblem-disc">
            <img src="/logo.png" alt="" width="64" height="64" />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
