import React, { useState } from "react";
import { Globe } from "lucide-react";
import Navbar from "./components/Navbar.jsx";
import ScrollHero from "./components/ScrollHero.jsx";
import BenefitGrid from "./components/BenefitGrid.jsx";
import StickyCardStack from "./components/StickyCardStack.jsx";
import MomentsBand from "./components/MomentsBand.jsx";
import DownloadSection from "./components/DownloadSection.jsx";
import DownloadModal from "./components/DownloadModal.jsx";
import { LINKS, STACK_ONE_CARDS, STACK_TWO_CARDS } from "./data/content.js";

export default function App() {
  const [downloadModal, setDownloadModal] = useState({ open: false, step: "choose" });

  const openDownload = (step = "choose") => {
    setDownloadModal({ open: true, step });
  };

  const closeDownload = () => {
    setDownloadModal((prev) => ({ ...prev, open: false }));
  };

  return (
    <div className="page-root">
      <Navbar onOpenDownload={openDownload} />

      <main>
        <ScrollHero onOpenDownload={openDownload} />
        <BenefitGrid onOpenDownload={openDownload} />

        <StickyCardStack
          eyebrow="Pengalaman Mendengarkan"
          title="Tempat terbaik untuk menikmati musik setiap saat"
          subtitle="Dari latar belakang iOS native hingga pencarian artis cerdas, semua dirancang terasa cepat dan natural."
          cards={STACK_ONE_CARDS}
        />

        <StickyCardStack
          eyebrow="Dibuat untukmu, bersamamu"
          title="Cara baru menyimpan dan merayakan musikmu"
          subtitle="Equalizer 5-Band, profil cloud dengan foto pilihanmu, hingga statistik Ocify Wrapped sepanjang tahun."
          cards={STACK_TWO_CARDS}
        />

        <MomentsBand />
        <DownloadSection onOpenDownload={openDownload} />
      </main>

      <footer className="site-footer">
        <div className="container-wide footer-inner">
          <div className="footer-top">
            <a href="#top" className="brand-lockup">
              <img src="/logo.png" alt="" width="34" height="34" className="brand-logo" />
              <span className="brand-name">Ocify</span>
            </a>

            <div className="footer-links-row">
              <button type="button" onClick={() => openDownload("android")}>
                Download Android
              </button>
              <button type="button" onClick={() => openDownload("ios")}>
                Download iOS (.ipa)
              </button>
              <a href="#download">Cara Install iOS</a>
              <a href={LINKS.webApp} target="_blank" rel="noreferrer">
                Buka Web Player
              </a>
            </div>
          </div>

          <div className="footer-bottom">
            <span className="footer-region">
              <Globe size={14} /> Indonesia (Bahasa Indonesia)
            </span>
            <span className="footer-copy">© 2026 Ocify Music · v1.7.0</span>
          </div>
        </div>
      </footer>

      <DownloadModal
        open={downloadModal.open}
        initialStep={downloadModal.step}
        onClose={closeDownload}
      />
    </div>
  );
}
