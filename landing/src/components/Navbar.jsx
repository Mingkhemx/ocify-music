import React from "react";
import { motion } from "framer-motion";
import { Download } from "lucide-react";

export default function Navbar({ onOpenDownload }) {
  return (
    <header className="site-header">
      <div className="header-inner">
        <a href="#top" className="brand-lockup" aria-label="Ocify Music Beranda">
          <img src="/logo.png" alt="" width="34" height="34" className="brand-logo" />
          <span className="brand-name">Ocify</span>
        </a>

        <motion.button
          type="button"
          className="pill-btn pill-btn-green header-download-btn"
          onClick={() => onOpenDownload("choose")}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.97 }}
          transition={{ type: "spring", stiffness: 420, damping: 24 }}
        >
          <Download size={17} strokeWidth={2.4} aria-hidden="true" />
          <span>Download</span>
        </motion.button>
      </div>
    </header>
  );
}
