import React, { useRef } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MOMENTS_CARDS } from "../data/content.js";

export default function MomentsBand() {
  const railRef = useRef(null);

  const scrollRail = (dir) => {
    if (!railRef.current) return;
    railRef.current.scrollBy({ left: dir * 360, behavior: "smooth" });
  };

  return (
    <section className="moments-purple-band">
      <div className="container-wide">
        <div className="moments-header-row">
          <motion.div
            initial={{ opacity: 0, y: 26 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
            <h2 className="display-h2 moments-title">
              Menciptakan momen besar dalam setiap putaran musik
            </h2>
            <p className="moments-subtitle">
              Dibangun ringan namun bertenaga untuk menemani aktivitasmu dari pagi hingga larut malam.
            </p>
          </motion.div>

          <div className="moments-nav-btns">
            <button
              type="button"
              className="moments-arrow-btn"
              onClick={() => scrollRail(-1)}
              aria-label="Geser galeri ke kiri"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              className="moments-arrow-btn"
              onClick={() => scrollRail(1)}
              aria-label="Geser galeri ke kanan"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
      </div>

      <div ref={railRef} className="moments-gallery-rail">
        {MOMENTS_CARDS.map((card, idx) => (
          <motion.article
            key={card.id}
            className="moment-card"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: idx * 0.06 }}
            whileHover={{ y: -6 }}
          >
            <div className="moment-card-art" style={{ background: card.gradient }}>
              <span className="moment-tag">{card.tag}</span>
              <div className="moment-art-ring" aria-hidden="true" />
              <span className="moment-stat-pill">{card.stat}</span>
            </div>
            <h3 className="moment-card-title">{card.title}</h3>
            <p className="moment-card-caption">{card.caption}</p>
          </motion.article>
        ))}
      </div>
    </section>
  );
}
