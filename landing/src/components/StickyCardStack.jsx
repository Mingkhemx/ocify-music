import React, { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { Check, Cloud, Play, Search, SkipBack, SkipForward, SlidersHorizontal, Sparkles } from "lucide-react";

function CardMockup({ type }) {
  if (type === "lockscreen") {
    return (
      <div className="mock-phone-card">
        <div className="mock-dynamic-island">
          <span className="mock-di-dot" />
          <div className="mock-di-bars">
            <i /><i /><i /><i />
          </div>
        </div>
        <div className="mock-lock-time">23:42</div>
        <div className="mock-lock-player">
          <div className="mock-lock-row">
            <div className="mock-cover-sq mock-cover-pink">
              <img src="/logo.png" alt="" width="34" height="34" />
            </div>
            <div className="mock-track-meta">
              <strong>Interaksi</strong>
              <span>Tulus · iOS Native AVPlayer</span>
            </div>
          </div>
          <div className="mock-progress-rail">
            <div className="mock-progress-fill" style={{ width: "62%" }} />
          </div>
          <div className="mock-transport-row">
            <SkipBack size={18} />
            <span className="mock-play-pill"><Play size={16} fill="currentColor" /></span>
            <SkipForward size={18} />
          </div>
        </div>
      </div>
    );
  }

  if (type === "search") {
    return (
      <div className="mock-app-panel">
        <div className="mock-search-bar">
          <Search size={15} />
          <span>Tulus</span>
          <span className="mock-intent-chip">Artis Teratas</span>
        </div>
        <div className="mock-artist-spotlight">
          <div className="mock-artist-circle">TU</div>
          <div>
            <strong>Tulus</strong>
            <span>Artis · 1,8 jt penggemar</span>
          </div>
        </div>
        <div className="mock-mini-tracks">
          <div className="mock-mini-row"><span>1</span><strong>Hati-Hati di Jalan</strong><em>4:02</em></div>
          <div className="mock-mini-row"><span>2</span><strong>Interaksi</strong><em>2:50</em></div>
          <div className="mock-mini-row"><span>3</span><strong>Monokrom</strong><em>3:34</em></div>
        </div>
      </div>
    );
  }

  if (type === "catalog") {
    return (
      <div className="mock-app-panel">
        <div className="mock-chip-strip">
          <span className="is-on">DJ Viral</span>
          <span>Top Indonesia</span>
          <span>Koplo</span>
          <span>Global</span>
        </div>
        <div className="mock-catalog-grid">
          <div className="mock-cat-tile tile-a"><strong>DJ Full Bass 2026</strong><span>49:45</span></div>
          <div className="mock-cat-tile tile-b"><strong>Top Chart ID</strong><span>25 lagu</span></div>
          <div className="mock-cat-tile tile-c"><strong>Dangdut Koplo</strong><span>Full track</span></div>
          <div className="mock-cat-tile tile-d"><strong>Slowed Phonk</strong><span>Mix penuh</span></div>
        </div>
      </div>
    );
  }

  if (type === "cinema") {
    return (
      <div className="mock-app-panel mock-cinema-panel">
        <div className="mock-cinema-top">
          <SlidersHorizontal size={15} />
          <span>Equalizer DSP 5-Band · Bass Hangat</span>
        </div>
        <div className="mock-eq-sliders">
          {[
            { f: "80Hz", h: 86 },
            { f: "250Hz", h: 68 },
            { f: "1kHz", h: 52 },
            { f: "4kHz", h: 46 },
            { f: "12kHz", h: 64 },
          ].map((b) => (
            <div key={b.f} className="mock-eq-col">
              <div className="mock-eq-track">
                <div className="mock-eq-bar" style={{ height: `${b.h}%` }} />
              </div>
              <span>{b.f}</span>
            </div>
          ))}
        </div>
        <div className="mock-lyrics-preview">
          <p className="is-dim">Kukira kita akan bersama...</p>
          <p className="is-active">Begitu banyak yang sama</p>
        </div>
      </div>
    );
  }

  if (type === "wrapped") {
    return (
      <div className="mock-wrapped-card">
        <div className="mock-wrapped-kicker">
          <Sparkles size={14} />
          <span>OCIFY WRAPPED 2026</span>
        </div>
        <div className="mock-wrapped-big">92.876</div>
        <div className="mock-wrapped-sub">Menit Mendengarkan</div>
        <div className="mock-wrapped-top-row">
          <span className="mock-wrapped-tag">#1 Tulus</span>
          <span className="mock-wrapped-tag">#2 Denny Caknan</span>
          <span className="mock-wrapped-tag">#3 Mahalini</span>
        </div>
      </div>
    );
  }

  return (
    <div className="mock-app-panel">
      <div className="mock-profile-head">
        <div className="mock-profile-avatar">MG</div>
        <div>
          <strong>Profil Cloud Anda</strong>
          <span className="mock-cloud-badge"><Cloud size={12} /> Neon PostgreSQL Aktif</span>
        </div>
      </div>
      <div className="mock-profile-checks">
        <div><Check size={14} /> Foto profil tersimpan permanen</div>
        <div><Check size={14} /> Playlist & favorit sinkron otomatis</div>
        <div><Check size={14} /> Riwayat dengar siap untuk Wrapped</div>
      </div>
    </div>
  );
}

function StackCard({ card, index, total, progress }) {
  const start = index / total;
  const end = Math.min(1, (index + 1) / total);
  const scale = useTransform(progress, [start, end], [1, index === total - 1 ? 1 : 0.94]);
  const filter = useTransform(
    progress,
    [start, end],
    ["brightness(1)", index === total - 1 ? "brightness(1)" : "brightness(0.84)"]
  );

  return (
    <div
      className="stack-card-slot"
      style={{ top: `${96 + index * 22}px` }}
    >
      <motion.article
        className="stack-feature-card"
        style={{
          backgroundColor: card.bg,
          scale,
          filter,
        }}
      >
        <div className="stack-card-visual">
          <CardMockup type={card.mockup} />
        </div>
        <div className="stack-card-copy">
          <span className="stack-card-badge" style={{ color: card.accent }}>
            <img src="/logo.png" alt="" width="18" height="18" className="stack-badge-icon" />
            {card.badge}
          </span>
          <h3 className="stack-card-title">{card.title}</h3>
          <p className="stack-card-desc">{card.desc}</p>
        </div>
      </motion.article>
    </div>
  );
}

export default function StickyCardStack({ eyebrow, title, subtitle, cards }) {
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  return (
    <section className="section-block stack-section">
      <div className="container-wide">
        <motion.div
          className="stack-section-header"
          initial={{ opacity: 0, y: 26 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          {eyebrow ? <span className="section-eyebrow">{eyebrow}</span> : null}
          <h2 className="display-h2">{title}</h2>
          {subtitle ? <p className="section-subcopy">{subtitle}</p> : null}
        </motion.div>

        <div ref={containerRef} className="stack-cards-track">
          {cards.map((card, idx) => (
            <StackCard
              key={card.id}
              card={card}
              index={idx}
              total={cards.length}
              progress={scrollYProgress}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
