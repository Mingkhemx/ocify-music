import { api } from "./api.js";
import { audioEngine, EQ_BANDS, EQ_PRESETS } from "./audio.js";
import { createIcon, FALLBACK_COVER, setButtonIcon } from "./icons.js";
import { store } from "./store.js";

const viewRoot = document.getElementById("view-root");
const appShell = document.getElementById("app-shell");
const liveStatus = document.getElementById("live-status");
const utilityDrawer = document.getElementById("utility-drawer");
const playerBar = document.getElementById("player-bar");

const APP_VERSION = "v1.7.2";

const APP_CHANGELOG = [
  {
    version: "v1.7.2",
    date: "Desember 2026",
    tag: "Terbaru",
    title: "Perbaikan Total Lagu Penuh iOS (VISIONOS HLS + Anti 403)",
    items: [
      "Mengganti klien InnerTube iOS yang terkena 403 mid-stream (penyebab lagu jatuh ke 30 detik) menjadi VISIONOS dengan Audio-Only HLS (.m3u8) & AAC-LC 128kbps.",
      "Pemutaran lagu penuh 3 menit hingga set DJ 2 jam kini langsung jalan penuh di iPhone tanpa terpotong 30 detik, tetap hidup di background dan Lock Screen.",
      "Memangkas buffer awal AVPlayer ke 2 detik dengan playImmediately agar lagu mulai jauh lebih cepat.",
    ],
  },
  {
    version: "v1.7.1",
    date: "Desember 2026",
    tag: "Performa",
    title: "Akselerasi Muat Lagu iOS & Perbaikan Antrean Chart",
    items: [
      "Memperbaiki bug video_id Audius yang sebelumnya membuat lagu chart tertentu menunggu 10 sampai 15 detik sebelum mulai.",
      "Prioritas resolusi langsung audio resmi YouTube AAC-LC dengan circuit breaker cepat di server (~350ms).",
      "Memangkas buffer awal AVPlayer dari 12 detik menjadi 2 detik dengan playImmediately agar lagu di iPhone mulai jauh lebih cepat.",
    ],
  },
  {
    version: "v1.7.0",
    date: "Desember 2026",
    tag: "Cloud",
    title: "Database Cloud Neon, Halaman Profil & Pencarian Cerdas",
    items: [
      "Database cloud Neon PostgreSQL untuk menyimpan akun, foto profil, lagu disukai, playlist, dan riwayat dengar lintas perangkat.",
      "Halaman Profil khusus (bukan overlay) lengkap dengan upload foto profil, edit bio, pratinjau Ocify Wrapped, dan riwayat versi aplikasi.",
      "Pencarian cerdas otomatis memprioritaskan Artis teratas saat Anda mencari nama penyanyi, atau Lagu lebih dulu saat mencari judul musik / DJ remix.",
      "Penyempurnaan efisiensi baterai & sinkronisasi Lock Screen pada mesin audio native iOS AVPlayer.",
    ],
  },
  {
    version: "v1.6.0",
    date: "Desember 2026",
    tag: "Audio iOS",
    title: "Mesin Audio Native Swift AVPlayer untuk iPhone",
    items: [
      "Pemutaran musik native di luar WKWebView menggunakan AVPlayer agar audio tetap hidup saat keluar aplikasi dan saat layar terkunci.",
      "Kontrol Lock Screen & Dynamic Island (Play, Pause, Next, Previous, Seek, cover artwork) beserta antrean otomatis di latar belakang.",
      "Resolusi stream AAC-LC audio/mp4 langsung dari perangkat iPhone untuk pemutaran lagu penuh yang lebih stabil.",
    ],
  },
  {
    version: "v1.5.0",
    date: "Desember 2026",
    tag: "Performa",
    title: "Animasi Scroll 120Hz iOS & Auto-Update OTA",
    items: [
      "Optimalisasi GPU untuk scroll mulus dan geser indikator tab tanpa patah di iPhone.",
      "Kunci skala viewport 1:1 tanpa auto-zoom saat ketuk ganda atau mengetik pencarian.",
      "Dukungan Auto-Update OTA agar pembaruan antarmuka langsung masuk tanpa install ulang IPA.",
    ],
  },
  {
    version: "v1.4.0",
    date: "Desember 2026",
    tag: "Desain",
    title: "Liquid Glass iOS 26, Splash Screen & Katalog DJ Lengkap",
    items: [
      "Splash screen animasi Liquid Glass, floating bar ala Apple Music mobile, dan Cinema Stage layar penuh.",
      "Katalog musik lengkap termasuk DJ TikTok, Remix Full Bass, Dangdut Koplo, Pop Indonesia, dan Chart Global.",
    ],
  },
];

const els = {
  sidebarToggle: document.getElementById("sidebar-toggle-btn"),
  sidebarNewPlaylist: document.getElementById("sidebar-new-playlist-btn"),
  sidebarPlaylistList: document.getElementById("sidebar-playlist-list"),
  themeToggle: document.getElementById("theme-toggle-btn"),
  themeToggleIcon: document.getElementById("theme-toggle-icon"),
  themeToggleLabel: document.getElementById("theme-toggle-label"),
  mobileThemeBtn: document.getElementById("mobile-theme-btn"),
  topbarSearchForm: document.getElementById("topbar-search-form"),
  topbarSearchInput: document.getElementById("topbar-search-input"),
  toggleDrawerBtn: document.getElementById("toggle-drawer-btn"),
  accountBtn: document.getElementById("account-btn"),
  accountBtnAvatar: document.getElementById("account-btn-avatar"),
  accountBtnLabel: document.getElementById("account-btn-label"),
  accountDialog: document.getElementById("account-dialog"),
  accountDialogTitle: document.getElementById("account-dialog-title"),
  authView: document.getElementById("auth-view"),
  authTabs: document.getElementById("auth-tabs"),
  authTabIndicator: document.getElementById("auth-tab-indicator"),
  authTabLogin: document.getElementById("auth-tab-login"),
  authTabRegister: document.getElementById("auth-tab-register"),
  authForm: document.getElementById("auth-form"),
  authNameGroup: document.getElementById("auth-name-group"),
  authNameInput: document.getElementById("auth-name-input"),
  authEmailInput: document.getElementById("auth-email-input"),
  authPasswordInput: document.getElementById("auth-password-input"),
  authError: document.getElementById("auth-error"),
  authSubmitBtn: document.getElementById("auth-submit-btn"),
  appPlatformLabel: document.getElementById("app-platform-label"),
  appVersionPill: document.getElementById("app-version-pill"),
  closeDrawerBtn: document.getElementById("close-drawer-btn"),
  lyricsContent: document.getElementById("lyrics-content"),
  queueList: document.getElementById("queue-list"),
  queueCountLabel: document.getElementById("queue-count-label"),
  clearQueueBtn: document.getElementById("clear-queue-btn"),
  eqPresets: document.getElementById("eq-presets"),
  eqSliders: document.getElementById("eq-sliders"),
  eqResetBtn: document.getElementById("eq-reset-btn"),
  eqDspStatus: document.getElementById("eq-dsp-status"),
  eqDirectBtn: document.getElementById("eq-direct-btn"),
  eqCanvas: document.getElementById("eq-visualizer"),
  playerArt: document.getElementById("player-artwork"),
  playerTitle: document.getElementById("player-title"),
  playerArtist: document.getElementById("player-artist"),
  playerLikeBtn: document.getElementById("player-like-btn"),
  playerAddPlaylistBtn: document.getElementById("player-add-playlist-btn"),
  btnShuffle: document.getElementById("btn-shuffle"),
  btnPrev: document.getElementById("btn-prev"),
  btnPlay: document.getElementById("btn-play"),
  btnNext: document.getElementById("btn-next"),
  btnRepeat: document.getElementById("btn-repeat"),
  seekSlider: document.getElementById("seek-slider"),
  timeCurrent: document.getElementById("time-current"),
  timeDuration: document.getElementById("time-duration"),
  btnOpenLyrics: document.getElementById("btn-open-lyrics"),
  btnOpenQueue: document.getElementById("btn-open-queue"),
  btnOpenEq: document.getElementById("btn-open-eq"),
  btnMute: document.getElementById("btn-mute"),
  volumeSlider: document.getElementById("volume-slider"),
  openCinemaBtn: document.getElementById("open-cinema-btn"),
  btnExpandCinema: document.getElementById("btn-expand-cinema"),
  dockWaveformWrap: document.getElementById("dock-waveform-wrap"),
  dockWaveform: document.getElementById("dock-waveform"),
  dockSeekTooltip: document.getElementById("dock-seek-tooltip"),
  createPlaylistDialog: document.getElementById("create-playlist-dialog"),
  createPlaylistForm: document.getElementById("create-playlist-form"),
  playlistNameInput: document.getElementById("playlist-name-input"),
  playlistNameError: document.getElementById("playlist-name-error"),
  addToPlaylistDialog: document.getElementById("add-to-playlist-dialog"),
  addToPlaylistTrackLabel: document.getElementById("add-to-playlist-track-label"),
  addToPlaylistList: document.getElementById("add-to-playlist-list"),
  quickNewPlaylistBtn: document.getElementById("quick-new-playlist-btn"),
  cinemaDialog: document.getElementById("now-playing-stage"),
  cinemaBackdropImg: document.getElementById("cinema-backdrop-img"),
  cinemaAlbumContext: document.getElementById("cinema-album-context"),
  cinemaThemeBtn: document.getElementById("cinema-theme-btn"),
  cinemaTurntableStage: document.getElementById("cinema-turntable-stage"),
  cinemaVinylAssembly: document.getElementById("cinema-vinyl-assembly"),
  cinemaArt: document.getElementById("cinema-artwork"),
  cinemaTitle: document.getElementById("cinema-title"),
  cinemaArtist: document.getElementById("cinema-artist"),
  cinemaLikeBtn: document.getElementById("cinema-like-btn"),
  cinemaAddPlBtn: document.getElementById("cinema-add-pl-btn"),
  cinemaWaveformWrap: document.getElementById("cinema-waveform-wrap"),
  cinemaWaveform: document.getElementById("cinema-waveform"),
  cinemaSeekTooltip: document.getElementById("cinema-seek-tooltip"),
  cinemaSeekSlider: document.getElementById("cinema-seek-slider"),
  cinemaTimeCurrent: document.getElementById("cinema-time-current"),
  cinemaTimeDuration: document.getElementById("cinema-time-duration"),
  cinemaShuffle: document.getElementById("cinema-shuffle"),
  cinemaPrev: document.getElementById("cinema-prev"),
  cinemaPlay: document.getElementById("cinema-play"),
  cinemaNext: document.getElementById("cinema-next"),
  cinemaRepeat: document.getElementById("cinema-repeat"),
  cinemaMuteBtn: document.getElementById("cinema-mute-btn"),
  cinemaVolumeSlider: document.getElementById("cinema-volume-slider"),
  cinemaLyricsList: document.getElementById("cinema-lyrics-list"),
  cinemaQueueCount: document.getElementById("cinema-queue-count"),
  cinemaClearQueueBtn: document.getElementById("cinema-clear-queue-btn"),
  cinemaQueueList: document.getElementById("cinema-queue-list"),
  cinemaVisualizer: document.getElementById("cinema-visualizer"),
  cinemaEqStatus: document.getElementById("cinema-eq-status"),
  cinemaEqDirectBtn: document.getElementById("cinema-eq-direct-btn"),
  cinemaEqResetBtn: document.getElementById("cinema-eq-reset-btn"),
  cinemaEqPresets: document.getElementById("cinema-eq-presets"),
  cinemaEqSliders: document.getElementById("cinema-eq-sliders"),
  cinemaSheetBackdrop: document.getElementById("cinema-sheet-backdrop"),
  cinemaSheetCloseBtn: document.getElementById("cinema-sheet-close-btn"),
  cinemaMobileQueueBtn: document.getElementById("cinema-mobile-queue-btn"),
  cinemaMobileLyricsBtn: document.getElementById("cinema-mobile-lyrics-btn"),
  cinemaMobileStudioBtn: document.getElementById("cinema-mobile-studio-btn"),
};

const uiState = {
  route: { name: "home" },
  chartRegion: "id",
  chartGenre: "",
  searchScope: "all",
  libraryTab: "liked",
  activeDrawerTab: "lyrics",
  drawerOpen: false,
  cinemaTab: "queue",
  cinemaSheetOpen: false,
  vizMode: "bars",
  pendingTrackForPlaylist: null,
  currentLyrics: null,
  lyricsTrackId: null,
  activeLyricIndex: -1,
  viewAbort: null,
  lyricsAbort: null,
  eqRaf: 0,
  cinemaRaf: 0,
  isSeeking: false,
  hoverDockPct: null,
  hoverCinemaPct: null,
  waveformCache: new Map(),
  recSeed: 0,
};

const QUICK_SEARCH_TOPICS = [
  "DJ Viral TikTok",
  "DJ Remix Full Bass",
  "DJ Slow Bass",
  "Dangdut Koplo",
  "Pop Indonesia",
  "Phonk Slowed",
  "Acoustic Cover",
  "K-Pop Terbaru",
  "EDM Club",
  "Lo-Fi Chill",
  "R&B Soul",
  "Indie Indonesia",
  "Jazz",
  "Hip-Hop",
];

const YOUTUBE_CATEGORIES = [
  { value: "dj-viral", label: "DJ Viral TikTok" },
  { value: "dj-remix", label: "DJ Remix Full Bass" },
  { value: "dj-slow", label: "DJ Slow Bass" },
  { value: "koplo", label: "Dangdut Koplo" },
  { value: "pop-id", label: "Pop Indonesia" },
  { value: "kpop", label: "K-Pop Hits" },
  { value: "phonk", label: "Phonk & Drift" },
  { value: "edm", label: "EDM & Club" },
  { value: "acoustic", label: "Acoustic & Cover" },
  { value: "lofi", label: "Lo-Fi & Chill" },
  { value: "indie", label: "Indie & Rock ID" },
  { value: "hiphop", label: "Hip-Hop & R&B" },
];

const AUDIUS_GENRES = [
  { value: "", label: "Semua Genre" },
  { value: "Electronic", label: "Electronic" },
  { value: "Pop", label: "Pop" },
  { value: "Hip-Hop/Rap", label: "Hip-Hop" },
  { value: "R&B/Soul", label: "R&B & Soul" },
  { value: "Rock", label: "Rock" },
  { value: "Ambient", label: "Ambient" },
  { value: "Jazz", label: "Jazz" },
];

function announce(text) {
  if (!liveStatus) return;
  liveStatus.textContent = "";
  requestAnimationFrame(() => {
    liveStatus.textContent = text;
  });
}

function formatDuration(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return "0:00";
  const whole = Math.floor(sec);
  const hours = Math.floor(whole / 3600);
  const mins = Math.floor((whole % 3600) / 60);
  const rem = whole % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

function safeArt(url) {
  return url && url.trim() ? url : FALLBACK_COVER;
}

function attachImgFallback(img) {
  img.addEventListener("error", () => {
    if (img.src !== FALLBACK_COVER) {
      img.src = FALLBACK_COVER;
    }
  });
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function hydrateStaticIcons() {
  document.querySelectorAll("[data-icon]").forEach((holder) => {
    const iconName = holder.getAttribute("data-icon");
    if (iconName) holder.replaceChildren(createIcon(iconName, 18));
  });
  setButtonIcon(els.sidebarToggle, "sidebar", 18);
  setButtonIcon(els.sidebarNewPlaylist, "plus", 18);
  setButtonIcon(els.closeDrawerBtn, "close", 18);
  setButtonIcon(els.playerLikeBtn, "heart", 18);
  setButtonIcon(els.playerAddPlaylistBtn, "plus", 18);
  setButtonIcon(els.btnShuffle, "shuffle", 16);
  setButtonIcon(els.btnPrev, "prev", 18);
  setButtonIcon(els.btnPlay, "play", 20);
  setButtonIcon(els.btnNext, "next", 18);
  setButtonIcon(els.btnRepeat, "repeat", 16);
  setButtonIcon(els.btnOpenLyrics, "lyrics", 18);
  setButtonIcon(els.btnOpenQueue, "queue", 18);
  setButtonIcon(els.btnOpenEq, "eq", 18);
  setButtonIcon(els.btnMute, "volume", 18);
  setButtonIcon(els.btnExpandCinema, "expand", 16);
  setButtonIcon(els.cinemaLikeBtn, "heart", 18);
  setButtonIcon(els.cinemaAddPlBtn, "plus", 18);
  setButtonIcon(els.cinemaShuffle, "shuffle", 18);
  setButtonIcon(els.cinemaPrev, "prev", 22);
  setButtonIcon(els.cinemaPlay, "play", 26);
  setButtonIcon(els.cinemaNext, "next", 22);
  setButtonIcon(els.cinemaRepeat, "repeat", 18);
  setButtonIcon(els.cinemaMuteBtn, "volume", 18);
  setButtonIcon(els.cinemaSheetCloseBtn, "close", 18);
  document.querySelectorAll("[data-close-dialog]").forEach((btn) => {
    if (btn.classList.contains("icon-btn")) {
      setButtonIcon(btn, "close", 18);
    }
  });
  els.playerArt.src = FALLBACK_COVER;
  els.cinemaArt.src = FALLBACK_COVER;
  els.cinemaBackdropImg.src = FALLBACK_COVER;
  attachImgFallback(els.playerArt);
  attachImgFallback(els.cinemaArt);
  attachImgFallback(els.cinemaBackdropImg);
}

function applyTheme() {
  const isLight = store.state.theme === "light";
  document.documentElement.dataset.theme = isLight ? "light" : "dark";
  els.themeToggle.setAttribute("aria-pressed", String(isLight));
  const metaTheme = document.getElementById("meta-theme-color");
  if (metaTheme) metaTheme.setAttribute("content", isLight ? "#F7F3ED" : "#131110");
  els.mobileThemeBtn.setAttribute("aria-pressed", String(isLight));
  els.cinemaThemeBtn.setAttribute("aria-pressed", String(isLight));
  els.themeToggleLabel.textContent = isLight ? "Mode Gelap" : "Mode Terang";
  const iconName = isLight ? "moon" : "sun";
  setButtonIcon(els.themeToggleIcon, iconName, 18);
  setButtonIcon(els.mobileThemeBtn, iconName, 18);
  setButtonIcon(els.cinemaThemeBtn, iconName, 18);
  renderWaveforms();
  if (uiState.drawerOpen && uiState.activeDrawerTab === "eq") {
    startVisualizerLoop();
  }
  if (els.cinemaDialog.open && uiState.cinemaTab === "studio") {
    startCinemaVisualizerLoop();
  }
}

function applySidebarState() {
  const collapsed = store.state.sidebarCollapsed;
  appShell.classList.toggle("sidebar-collapsed", collapsed);
  els.sidebarToggle.setAttribute("aria-expanded", String(!collapsed));
  els.sidebarToggle.setAttribute(
    "aria-label",
    collapsed ? "Perluas bilah navigasi" : "Ciutkan bilah navigasi"
  );
  els.sidebarToggle.title = collapsed ? "Perluas bilah navigasi" : "Ciutkan bilah navigasi";
}

function renderSidebarPlaylists() {
  els.sidebarPlaylistList.replaceChildren();
  const playlists = store.state.playlists;
  if (playlists.length === 0) {
    const empty = el("li", "sidebar-empty-note", "Belum ada playlist tersimpan.");
    els.sidebarPlaylistList.appendChild(empty);
    return;
  }
  const activePlaylistId =
    uiState.route.name === "playlist" ? uiState.route.id : null;
  for (const pl of playlists) {
    const li = document.createElement("li");
    const link = el("a", "playlist-nav-link");
    link.href = `#playlist/${encodeURIComponent(pl.id)}`;
    if (activePlaylistId === pl.id) {
      link.setAttribute("aria-current", "page");
    }
    link.append(
      el("span", "playlist-nav-name", pl.name),
      el("span", "playlist-nav-count", String(pl.tracks.length))
    );
    li.appendChild(link);
    els.sidebarPlaylistList.appendChild(li);
  }
}

function setDrawerState(open, tabName) {
  uiState.drawerOpen = open;
  if (open) setMobileNavMinimized(false);
  if (tabName) uiState.activeDrawerTab = tabName;
  utilityDrawer.hidden = !open;
  appShell.classList.toggle("drawer-open", open);
  els.toggleDrawerBtn.setAttribute("aria-expanded", String(open));
  els.btnOpenLyrics.setAttribute(
    "aria-pressed",
    String(open && uiState.activeDrawerTab === "lyrics")
  );
  els.btnOpenQueue.setAttribute(
    "aria-pressed",
    String(open && uiState.activeDrawerTab === "queue")
  );
  els.btnOpenEq.setAttribute(
    "aria-pressed",
    String(open && uiState.activeDrawerTab === "eq")
  );

  const tabs = [
    { id: "lyrics", tab: document.getElementById("tab-lyrics"), panel: document.getElementById("panel-lyrics") },
    { id: "queue", tab: document.getElementById("tab-queue"), panel: document.getElementById("panel-queue") },
    { id: "eq", tab: document.getElementById("tab-eq"), panel: document.getElementById("panel-eq") },
  ];
  for (const item of tabs) {
    const selected = item.id === uiState.activeDrawerTab;
    item.tab.setAttribute("aria-selected", String(selected));
    item.tab.tabIndex = selected ? 0 : -1;
    item.panel.hidden = !selected;
  }

  if (open) {
    requestAnimationFrame(() => {
      syncSegmentedIndicator(
        document.getElementById("drawer-tabs"),
        document.getElementById("drawer-tab-indicator"),
        false
      );
    });
  }

  if (open && uiState.activeDrawerTab === "eq") {
    startVisualizerLoop();
  } else {
    stopVisualizerLoop();
  }
}

function parseRoute() {
  const raw = window.location.hash.replace(/^#/, "") || "beranda";
  const [pathPart, queryPart = ""] = raw.split("?");
  const segments = pathPart.split("/").filter(Boolean);
  const params = new URLSearchParams(queryPart);
  const head = (segments[0] || "beranda").toLowerCase();

  if (head === "cari") {
    return {
      name: "search",
      query: params.get("q") || "",
      scope: params.get("scope") || uiState.searchScope,
    };
  }
  if (head === "chart") {
    return {
      name: "charts",
      region: params.get("region") || uiState.chartRegion,
      genre: params.get("genre") || "",
    };
  }
  if (head === "koleksi") {
    return {
      name: "library",
      tab: params.get("tab") || uiState.libraryTab,
    };
  }
  if (head === "profil" || head === "profile" || head === "akun") {
    return { name: "profile" };
  }
  if (head === "album" && segments[1] && segments[2]) {
    return {
      name: "album",
      source: decodeURIComponent(segments[1]),
      id: decodeURIComponent(segments[2]),
    };
  }
  if (head === "artis" && segments[1]) {
    return {
      name: "artist",
      id: decodeURIComponent(segments[1]),
    };
  }
  if (head === "playlist" && segments[1]) {
    return {
      name: "playlist",
      id: decodeURIComponent(segments[1]),
    };
  }
  return { name: "home" };
}

const isMobileNavViewport = () =>
  window.matchMedia("(max-width: 680px)").matches;

let mobileGlideTimer = 0;

function syncMobileNavIndicator(immediate = false) {
  const pill = document.getElementById("mobile-tab-pill");
  const indicator = document.getElementById("mobile-nav-indicator");
  if (!pill || !indicator) return;
  if (
    !isMobileNavViewport() ||
    document.body.classList.contains("mobile-nav-minimized")
  ) {
    indicator.classList.remove("is-ready");
    return;
  }
  const active = pill.querySelector('.mobile-nav-item[aria-current="page"]');
  if (!active || active.offsetWidth <= 0) {
    indicator.classList.remove("is-ready");
    return;
  }
  const nextX = active.offsetLeft;
  const nextW = active.offsetWidth;
  const prevX = parseFloat(indicator.dataset.indX || "NaN");

  if (immediate || !indicator.classList.contains("is-ready")) {
    indicator.classList.add("no-animate");
    indicator.style.setProperty("--ind-x", `${nextX}px`);
    indicator.style.setProperty("--ind-w", `${nextW}px`);
    indicator.dataset.indX = String(nextX);
    indicator.classList.add("is-ready");
    void indicator.offsetWidth;
    indicator.classList.remove("no-animate");
    return;
  }

  if (Number.isFinite(prevX) && Math.abs(nextX - prevX) > 2 && !prefersReducedMotion()) {
    indicator.classList.add("is-gliding");
    clearTimeout(mobileGlideTimer);
    mobileGlideTimer = window.setTimeout(() => {
      indicator.classList.remove("is-gliding");
    }, 240);
  }
  indicator.style.setProperty("--ind-x", `${nextX}px`);
  indicator.style.setProperty("--ind-w", `${nextW}px`);
  indicator.dataset.indX = String(nextX);
  indicator.classList.add("is-ready");
}

function syncSidebarNavIndicator(immediate = false) {
  const list = document.getElementById("primary-nav-list");
  const indicator = document.getElementById("sidebar-nav-indicator");
  if (!list || !indicator) return;
  const active = list.querySelector('.nav-item[aria-current="page"]');
  if (!active || active.offsetHeight <= 0) {
    indicator.classList.remove("is-ready");
    return;
  }
  const listRect = list.getBoundingClientRect();
  const activeRect = active.getBoundingClientRect();
  if (activeRect.height <= 0) {
    indicator.classList.remove("is-ready");
    return;
  }
  const top = activeRect.top - listRect.top;
  const height = activeRect.height;

  if (immediate || !indicator.classList.contains("is-ready")) {
    indicator.classList.add("no-animate");
    indicator.style.transform = `translate3d(0, ${top}px, 0)`;
    indicator.style.height = `${height}px`;
    indicator.classList.add("is-ready");
    void indicator.offsetWidth;
    indicator.classList.remove("no-animate");
    return;
  }
  indicator.style.transform = `translate3d(0, ${top}px, 0)`;
  indicator.style.height = `${height}px`;
  indicator.classList.add("is-ready");
}

function syncSegmentedIndicator(tablist, indicator, immediate = false) {
  if (!tablist || !indicator) return;
  const active = tablist.querySelector('[role="tab"][aria-selected="true"]');
  if (!active || active.offsetWidth <= 0) {
    indicator.classList.remove("is-ready");
    return;
  }
  const left = active.offsetLeft;
  const width = active.offsetWidth;
  if (immediate || !indicator.classList.contains("is-ready")) {
    indicator.classList.add("no-animate");
    indicator.style.transform = `translate3d(${left}px, 0, 0)`;
    indicator.style.width = `${width}px`;
    indicator.classList.add("is-ready");
    void indicator.offsetWidth;
    indicator.classList.remove("no-animate");
    return;
  }
  indicator.style.transform = `translate3d(${left}px, 0, 0)`;
  indicator.style.width = `${width}px`;
  indicator.classList.add("is-ready");
}

function syncAllLiquidIndicators(immediate = false) {
  syncMobileNavIndicator(immediate);
  syncSidebarNavIndicator(immediate);
  syncSegmentedIndicator(
    document.getElementById("drawer-tabs"),
    document.getElementById("drawer-tab-indicator"),
    immediate
  );
  syncSegmentedIndicator(
    document.getElementById("cinema-tabs"),
    document.getElementById("cinema-tab-indicator"),
    immediate
  );
}

function setMobileNavMinimized(minimized) {
  const shouldMinimize =
    Boolean(minimized) &&
    isMobileNavViewport() &&
    !uiState.drawerOpen &&
    !els.cinemaDialog.open;
  const changed = document.body.classList.contains("mobile-nav-minimized") !== shouldMinimize;
  document.body.classList.toggle("mobile-nav-minimized", shouldMinimize);
  if (changed && !shouldMinimize) {
    requestAnimationFrame(() => syncMobileNavIndicator(false));
    window.setTimeout(() => syncMobileNavIndicator(false), 410);
  }
}

function updateNavActiveState(routeName) {
  document.body.classList.toggle("is-search-route", routeName === "search");
  setMobileNavMinimized(false);
  document.querySelectorAll("[data-nav]").forEach((link) => {
    const target = link.getAttribute("data-nav");
    if (target === routeName) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });
  const pillPrimary = ["home", "charts", "library"].includes(routeName)
    ? routeName
    : "home";
  document.querySelectorAll("#mobile-tab-pill .mobile-nav-item").forEach((link) => {
    if (link.getAttribute("data-nav") === pillPrimary) {
      link.setAttribute("data-pill-primary", "true");
    } else {
      link.removeAttribute("data-pill-primary");
    }
  });
  renderSidebarPlaylists();
  requestAnimationFrame(() => {
    syncMobileNavIndicator(false);
    syncSidebarNavIndicator(false);
  });
}

function renderLoading(message, rowCount = 6) {
  viewRoot.replaceChildren();
  const status = el("p", "muted-meta", message);
  status.setAttribute("role", "status");
  const list = el("div", "skeleton-list");
  list.setAttribute("aria-hidden", "true");
  for (let i = 0; i < rowCount; i += 1) {
    list.appendChild(el("div", "skeleton-row"));
  }
  viewRoot.append(status, list);
}

function renderError(title, detail, onRetry) {
  viewRoot.replaceChildren();
  const box = el("section", "state-panel state-panel-error");
  box.setAttribute("role", "alert");
  box.append(el("h1", "state-title", title), el("p", "state-desc", detail));
  if (onRetry) {
    const btn = el("button", "btn-primary", "Coba lagi");
    btn.type = "button";
    btn.addEventListener("click", onRetry);
    box.appendChild(btn);
  }
  viewRoot.appendChild(box);
}

function renderEmpty(title, detail, ctaLabel, onCta) {
  const box = el("div", "state-panel");
  box.append(el("h2", "state-title", title), el("p", "state-desc", detail));
  if (ctaLabel && onCta) {
    const btn = el("button", "btn-primary", ctaLabel);
    btn.type = "button";
    btn.addEventListener("click", onCta);
    box.appendChild(btn);
  }
  return box;
}

function buildTrackRow(track, index, trackList, options = {}) {
  const row = el("div", "track-row");
  row.dataset.trackId = track.id;
  if (audioEngine.currentTrack && audioEngine.currentTrack.id === track.id) {
    row.classList.add("is-playing");
  }

  const rankNum = track.rank || index + 1;
  row.appendChild(el("span", "track-rank", String(rankNum)));

  const coverBtn = el("button", "track-cover-btn");
  coverBtn.type = "button";
  coverBtn.setAttribute("aria-label", `Putar ${track.title} oleh ${track.artist}`);
  const img = document.createElement("img");
  img.className = "track-cover";
  img.src = safeArt(track.artwork);
  img.alt = `Sampul ${track.title}`;
  img.width = 44;
  img.height = 44;
  img.loading = "lazy";
  attachImgFallback(img);
  coverBtn.appendChild(img);
  coverBtn.addEventListener("click", () => {
    audioEngine.playList(trackList, index);
    announce(`Memutar ${track.title} oleh ${track.artist}`);
  });
  row.appendChild(coverBtn);

  const main = el("div", "track-main");
  const titleBtn = el("button", "track-play-link", track.title);
  titleBtn.type = "button";
  titleBtn.addEventListener("click", () => {
    audioEngine.playList(trackList, index);
    announce(`Memutar ${track.title} oleh ${track.artist}`);
  });

  const sub = el("div", "track-sub");
  if (track.artist_id && track.artist_id.startsWith("deezer:")) {
    const artistLink = el("a", "inline-entity-link", track.artist);
    artistLink.href = `#artis/${encodeURIComponent(track.artist_id.slice(7))}`;
    sub.appendChild(artistLink);
  } else {
    sub.appendChild(el("span", "", track.artist));
  }
  main.append(titleBtn, sub);
  row.appendChild(main);

  row.appendChild(el("span", "track-duration", formatDuration(track.duration_sec)));

  const actions = el("div", "track-actions");

  const liked = store.isLiked(track.id);
  const likeBtn = el("button", "icon-btn icon-btn-sm");
  likeBtn.type = "button";
  likeBtn.setAttribute("aria-label", liked ? `Hapus suka ${track.title}` : `Sukai ${track.title}`);
  likeBtn.setAttribute("aria-pressed", String(liked));
  setButtonIcon(likeBtn, liked ? "heartFill" : "heart", 16);
  likeBtn.addEventListener("click", () => {
    const nowLiked = store.toggleLike(track);
    likeBtn.setAttribute("aria-pressed", String(nowLiked));
    likeBtn.setAttribute(
      "aria-label",
      nowLiked ? `Hapus suka ${track.title}` : `Sukai ${track.title}`
    );
    setButtonIcon(likeBtn, nowLiked ? "heartFill" : "heart", 16);
    syncPlayerControls();
    announce(nowLiked ? `${track.title} disimpan ke Lagu Disukai` : `${track.title} dihapus dari Lagu Disukai`);
  });

  const queueBtn = el("button", "icon-btn icon-btn-sm");
  queueBtn.type = "button";
  queueBtn.setAttribute("aria-label", `Tambahkan ${track.title} ke antrean`);
  queueBtn.title = "Tambah ke antrean";
  setButtonIcon(queueBtn, "queue", 16);
  queueBtn.addEventListener("click", () => {
    audioEngine.enqueue(track);
    announce(`${track.title} ditambahkan ke antrean putar`);
  });

  const addPlBtn = el("button", "icon-btn icon-btn-sm");
  addPlBtn.type = "button";
  addPlBtn.setAttribute("aria-label", `Simpan ${track.title} ke playlist`);
  addPlBtn.title = "Simpan ke playlist";
  setButtonIcon(addPlBtn, "plus", 16);
  addPlBtn.addEventListener("click", () => openAddToPlaylistDialog(track));

  actions.append(likeBtn, queueBtn, addPlBtn);

  if (options.playlistId) {
    const upBtn = el("button", "icon-btn icon-btn-sm");
    upBtn.type = "button";
    upBtn.disabled = index === 0;
    upBtn.setAttribute("aria-label", `Pindahkan ${track.title} ke atas`);
    setButtonIcon(upBtn, "up", 16);
    upBtn.addEventListener("click", () => {
      store.moveTrackInPlaylist(options.playlistId, index, -1);
      renderCurrentRoute();
    });

    const downBtn = el("button", "icon-btn icon-btn-sm");
    downBtn.type = "button";
    downBtn.disabled = index === trackList.length - 1;
    downBtn.setAttribute("aria-label", `Pindahkan ${track.title} ke bawah`);
    setButtonIcon(downBtn, "down", 16);
    downBtn.addEventListener("click", () => {
      store.moveTrackInPlaylist(options.playlistId, index, 1);
      renderCurrentRoute();
    });

    const removeBtn = el("button", "icon-btn icon-btn-sm");
    removeBtn.type = "button";
    removeBtn.setAttribute("aria-label", `Hapus ${track.title} dari playlist`);
    setButtonIcon(removeBtn, "trash", 16);
    removeBtn.addEventListener("click", () => {
      store.removeTrackFromPlaylist(options.playlistId, track.id);
      announce(`${track.title} dihapus dari playlist`);
      renderCurrentRoute();
    });
    actions.append(upBtn, downBtn, removeBtn);
  }

  row.appendChild(actions);
  return row;
}

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const isFinePointer = () =>
  window.matchMedia("(hover: hover) and (pointer: fine)").matches;

function attach3DTilt(stageEl, targetEl, maxDeg = 9) {
  if (!stageEl || !targetEl) return;
  stageEl.addEventListener("pointermove", (e) => {
    if (prefersReducedMotion() || !isFinePointer()) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = ((0.5 - py) * 2 * maxDeg).toFixed(2);
    const ry = ((px - 0.5) * 2 * maxDeg).toFixed(2);
    targetEl.style.setProperty("--rx", `${rx}deg`);
    targetEl.style.setProperty("--ry", `${ry}deg`);
    targetEl.style.setProperty("--tz", "8px");
    targetEl.style.setProperty("--glare-x", `${(px * 100).toFixed(1)}%`);
    targetEl.style.setProperty("--glare-y", `${(py * 100).toFixed(1)}%`);
  });
  stageEl.addEventListener("pointerleave", () => {
    targetEl.style.setProperty("--rx", "0deg");
    targetEl.style.setProperty("--ry", "0deg");
    targetEl.style.setProperty("--tz", "0px");
  });
}

function attachLiquidSheen(surfaceEl) {
  if (!surfaceEl) return;
  surfaceEl.addEventListener("pointermove", (e) => {
    if (prefersReducedMotion() || !isFinePointer()) return;
    const rect = surfaceEl.getBoundingClientRect();
    surfaceEl.style.setProperty("--mx", `${(e.clientX - rect.left).toFixed(1)}px`);
    surfaceEl.style.setProperty("--my", `${(e.clientY - rect.top).toFixed(1)}px`);
  });
}

function buildHeroAmbientBackdrop(artworkUrl) {
  const wrap = el("div", "hero-ambient-bg");
  wrap.setAttribute("aria-hidden", "true");
  const img = document.createElement("img");
  img.className = "hero-ambient-img";
  img.src = safeArt(artworkUrl);
  img.alt = "";
  attachImgFallback(img);
  wrap.appendChild(img);
  return wrap;
}

function buildHeroVinylStage(artworkUrl, altText, trackId) {
  const stage = el("div", "hero-vinyl-stage");
  const assembly = el("div", "hero-vinyl-assembly");
  if (trackId) assembly.dataset.vinylTrackId = trackId;

  const disc = el("div", "vinyl-disc-3d");
  disc.setAttribute("aria-hidden", "true");
  disc.appendChild(el("div", "vinyl-disc-rotor"));

  const frame = el("div", "hero-cover-frame");
  const img = document.createElement("img");
  img.className = "hero-cover";
  img.src = safeArt(artworkUrl);
  img.alt = altText;
  img.width = 260;
  img.height = 260;
  img.setAttribute("fetchpriority", "high");
  attachImgFallback(img);

  const glare = el("span", "sleeve-glare");
  glare.setAttribute("aria-hidden", "true");
  frame.append(img, glare);

  assembly.append(disc, frame);
  stage.appendChild(assembly);
  attach3DTilt(stage, assembly, 10);
  return stage;
}

function triggerViewEnter() {
  if (prefersReducedMotion()) return;
  viewRoot.classList.remove("view-enter");
  void viewRoot.offsetWidth;
  viewRoot.classList.add("view-enter");
}

function buildReleaseCard(track, index, list) {
  const item = el("article", "release-item");
  const artBtn = el("button", "release-art-trigger");
  artBtn.type = "button";
  artBtn.setAttribute("aria-label", `Putar ${track.title} oleh ${track.artist}`);

  const img = document.createElement("img");
  img.className = "release-art";
  img.src = safeArt(track.artwork);
  img.alt = `Sampul ${track.title}`;
  img.width = 240;
  img.height = 240;
  img.loading = "lazy";
  attachImgFallback(img);

  const glare = el("span", "sleeve-glare");
  glare.setAttribute("aria-hidden", "true");

  const chip = el("span", "release-play-chip");
  chip.setAttribute("aria-hidden", "true");
  chip.appendChild(createIcon("play", 18));

  artBtn.append(img, glare, chip);
  attach3DTilt(item, artBtn, 8);
  artBtn.addEventListener("click", () => {
    audioEngine.playList(list, index);
    announce(`Memutar ${track.title} oleh ${track.artist}`);
  });

  const info = el("div", "release-info");
  info.append(
    el("h3", "release-title", track.title),
    el("p", "release-artist", track.artist)
  );

  const foot = el("div", "release-foot");
  foot.append(el("span", "track-duration", formatDuration(track.duration_sec)));

  item.append(artBtn, info, foot);
  return item;
}

function buildAlbumCard(album) {
  const link = el("a", "album-card-link");
  link.href = `#album/${encodeURIComponent(album.source)}/${encodeURIComponent(album.id)}`;

  const artFrame = el("div", "album-art-frame");
  const img = document.createElement("img");
  img.className = "album-art";
  img.src = safeArt(album.artwork);
  img.alt = `Sampul album ${album.title}`;
  img.width = 220;
  img.height = 220;
  img.loading = "lazy";
  attachImgFallback(img);

  const glare = el("span", "sleeve-glare");
  glare.setAttribute("aria-hidden", "true");
  artFrame.append(img, glare);
  attach3DTilt(link, artFrame, 7);

  link.append(
    artFrame,
    el("h3", "release-title", album.title),
    el("p", "release-artist", album.artist)
  );
  return link;
}

function buildFrequentCard(entry, index, list) {
  const { track, plays } = entry;
  const btn = el("button", "frequent-card");
  btn.type = "button";
  btn.setAttribute("aria-label", `Putar ${track.title} oleh ${track.artist}`);

  const img = document.createElement("img");
  img.className = "frequent-cover";
  img.src = safeArt(track.artwork);
  img.alt = "";
  img.width = 56;
  img.height = 56;
  img.loading = "lazy";
  attachImgFallback(img);

  const meta = el("span", "frequent-meta");
  meta.append(
    el("span", "frequent-title", track.title),
    el(
      "span",
      "frequent-sub",
      plays > 1 ? `${track.artist} · Diputar ${plays}x` : track.artist
    )
  );

  const chip = el("span", "frequent-play-chip");
  chip.setAttribute("aria-hidden", "true");
  chip.appendChild(createIcon("play", 15));

  btn.append(img, meta, chip);
  btn.addEventListener("click", () => {
    audioEngine.playList(list, index);
    announce(`Memutar ${track.title} oleh ${track.artist}`);
  });
  return btn;
}

async function renderHomeView(signal) {
  renderLoading("Memuat katalog musik dan chart terbaru...", 6);
  try {
    const profile = store.getTasteProfile();
    const [homeRes, recRes] = await Promise.allSettled([
      api.getHome(signal),
      api.getRecommendations(profile, uiState.recSeed, signal),
    ]);
    if (homeRes.status !== "fulfilled") {
      throw homeRes.reason;
    }
    const data = homeRes.value;
    const recTracks =
      recRes.status === "fulfilled" && Array.isArray(recRes.value?.tracks)
        ? recRes.value.tracks
        : [];
    viewRoot.replaceChildren();
    triggerViewEnter();

    const topPlayed = store.getTopPlayed(6);
    const hasPersonalHistory = topPlayed.length > 0;
    const popularFallback =
      data.chart_indonesia[0] ||
      data.chart_global[0] ||
      (data.dj_viral && data.dj_viral[0]) ||
      data.featured ||
      null;
    const heroTrack = hasPersonalHistory ? topPlayed[0].track : popularFallback;
    const heroPlays = hasPersonalHistory ? topPlayed[0].plays : 0;

    if (heroTrack) {
      const hero = el("section", "hero-spotlight");
      const ambient = buildHeroAmbientBackdrop(heroTrack.artwork);
      const stage = buildHeroVinylStage(
        heroTrack.artwork,
        `Sampul ${heroTrack.title}`,
        heroTrack.id
      );

      const copy = el("div", "hero-copy");
      const kickerText = hasPersonalHistory
        ? heroPlays > 1
          ? "Paling Sering Anda Dengar"
          : "Terakhir Anda Dengar"
        : "Paling Sering Didengar Hari Ini";
      const heroTitleEl = el("h1", "hero-title", heroTrack.title);
      heroTitleEl.title = heroTrack.title;
      copy.append(
        el("p", "hero-kicker", kickerText),
        heroTitleEl
      );

      const meta = el("p", "hero-meta");
      meta.append(el("span", "", heroTrack.artist));
      if (hasPersonalHistory && heroPlays > 1) {
        meta.append(el("span", "muted-meta", `· Diputar ${heroPlays}x`));
      }
      meta.append(el("span", "track-duration", `· ${formatDuration(heroTrack.duration_sec)}`));
      copy.appendChild(meta);

      const actions = el("div", "hero-actions");
      const playBtn = el("button", "btn-primary", "Putar Sekarang");
      playBtn.type = "button";
      playBtn.prepend(createIcon("play", 16));
      playBtn.addEventListener("click", () => {
        const list = hasPersonalHistory
          ? topPlayed.map((item) => item.track)
          : data.chart_indonesia.length > 0
          ? data.chart_indonesia
          : data.chart_global.length > 0
          ? data.chart_global
          : [heroTrack];
        audioEngine.playList(list, 0);
        announce(`Memutar ${heroTrack.title}`);
      });

      const queueBtn = el("button", "btn-outline hero-secondary-btn");
      queueBtn.type = "button";
      queueBtn.setAttribute("aria-label", `Tambahkan ${heroTrack.title} ke antrean`);
      queueBtn.title = "Tambah ke Antrean";
      queueBtn.append(
        createIcon("queue", 16),
        el("span", "hero-btn-label", "Tambah ke Antrean")
      );
      queueBtn.addEventListener("click", () => {
        audioEngine.enqueue(heroTrack);
        announce(`${heroTrack.title} ditambahkan ke antrean`);
      });

      const plBtn = el("button", "btn-outline hero-secondary-btn");
      plBtn.type = "button";
      plBtn.setAttribute("aria-label", `Simpan ${heroTrack.title} ke playlist`);
      plBtn.title = "Simpan ke Playlist";
      plBtn.append(
        createIcon("plus", 16),
        el("span", "hero-btn-label", "Simpan ke Playlist")
      );
      plBtn.addEventListener("click", () => openAddToPlaylistDialog(heroTrack));

      actions.append(playBtn, queueBtn, plBtn);
      copy.appendChild(actions);
      hero.append(ambient, stage, copy);
      viewRoot.appendChild(hero);
      syncPlayerControls();
    } else {
      const header = el("div", "page-header");
      header.appendChild(el("h1", "page-title", "Beranda Ocify"));
      viewRoot.appendChild(header);
    }

    if (topPlayed.length >= 2) {
      const sec = el("section");
      const head = el("div", "section-head");
      const left = el("div");
      left.append(
        el("h2", "section-title", "Sering Anda Dengar"),
        el("p", "section-note", "Lagu yang paling sering Anda putar, siap dilanjutkan satu klik.")
      );
      const more = el("a", "btn-text", "Lihat riwayat");
      more.href = "#koleksi?tab=recent";
      head.append(left, more);

      const freqGrid = el("div", "frequent-grid");
      const freqTracks = topPlayed.map((item) => item.track);
      topPlayed.forEach((entry, idx) => {
        freqGrid.appendChild(buildFrequentCard(entry, idx, freqTracks));
      });
      sec.append(head, freqGrid);
      viewRoot.appendChild(sec);
    }

    if (recTracks.length > 0) {
      const sec = el("section");
      const head = el("div", "section-head");
      const left = el("div");
      const noteEl = el("p", "section-note", profile.summaryReason);
      left.append(el("h2", "section-title", "Rekomendasi untuk Anda"), noteEl);

      const refreshBtn = el("button", "btn-text", "Segarkan");
      refreshBtn.type = "button";
      head.append(left, refreshBtn);

      const grid = el("div", "release-grid");
      const populateRecs = (tracks) => {
        grid.replaceChildren();
        tracks.slice(0, 8).forEach((track, idx) => {
          grid.appendChild(buildReleaseCard(track, idx, tracks));
        });
      };
      populateRecs(recTracks);

      refreshBtn.addEventListener("click", async () => {
        refreshBtn.disabled = true;
        refreshBtn.textContent = "Memuat...";
        uiState.recSeed += 1;
        const freshProfile = store.getTasteProfile();
        noteEl.textContent = freshProfile.summaryReason;
        try {
          const fresh = await api.getRecommendations(freshProfile, uiState.recSeed);
          if (fresh && Array.isArray(fresh.tracks) && fresh.tracks.length > 0) {
            populateRecs(fresh.tracks);
            announce("Rekomendasi musik diperbarui sesuai kebiasaan dengar Anda");
          }
        } catch {
          announce("Gagal menyegarkan rekomendasi saat ini");
        } finally {
          refreshBtn.disabled = false;
          refreshBtn.textContent = "Segarkan";
        }
      });

      sec.append(head, grid);
      viewRoot.appendChild(sec);
    }

    if (data.full_trending.length > 0) {
      const sec = el("section");
      const head = el("div", "section-head");
      const left = el("div");
      left.append(
        el("h2", "section-title", "Lagu Penuh Trending"),
        el("p", "section-note", "Diputar penuh dari awal hingga akhir lewat jaringan terbuka Audius.")
      );
      const more = el("a", "btn-text", "Lihat semua");
      more.href = "#chart?region=audius";
      head.append(left, more);

      const grid = el("div", "release-grid");
      data.full_trending.slice(0, 8).forEach((track, idx) => {
        grid.appendChild(buildReleaseCard(track, idx, data.full_trending));
      });
      sec.append(head, grid);
      viewRoot.appendChild(sec);
    }

    if (data.chart_indonesia.length > 0 || data.chart_global.length > 0) {
      const split = el("section", "charts-split");

      if (data.chart_indonesia.length > 0) {
        const col = el("div");
        const head = el("div", "section-head");
        const left = el("div");
        left.append(
          el("h2", "section-title", "Top Indonesia"),
          el("p", "section-note", "Tangga lagu Apple Music Indonesia (diputar penuh otomatis via yt-dlp lokal).")
        );
        const link = el("a", "btn-text", "Buka chart");
        link.href = "#chart?region=id";
        head.append(left, link);

        const table = el("div", "track-table");
        data.chart_indonesia.slice(0, 8).forEach((track, idx) => {
          table.appendChild(buildTrackRow(track, idx, data.chart_indonesia));
        });
        col.append(head, table);
        split.appendChild(col);
      }

      if (data.chart_global.length > 0) {
        const col = el("div");
        const head = el("div", "section-head");
        const left = el("div");
        left.append(
          el("h2", "section-title", "Top Global"),
          el("p", "section-note", "Lagu paling banyak diputar di tangga lagu global.")
        );
        const link = el("a", "btn-text", "Buka chart");
        link.href = "#chart?region=global";
        head.append(left, link);

        const table = el("div", "track-table");
        data.chart_global.slice(0, 8).forEach((track, idx) => {
          table.appendChild(buildTrackRow(track, idx, data.chart_global));
        });
        col.append(head, table);
        split.appendChild(col);
      }

      viewRoot.appendChild(split);
    }

    if (data.albums.length > 0) {
      const sec = el("section");
      const head = el("div", "section-head");
      const left = el("div");
      left.append(
        el("h2", "section-title", "Album Chart Global"),
        el("p", "section-note", "Buka sampul untuk melihat daftar lagu lengkap tiap album.")
      );
      head.appendChild(left);
      const shelf = el("div", "album-shelf");
      data.albums.slice(0, 10).forEach((album) => shelf.appendChild(buildAlbumCard(album)));
      sec.append(head, shelf);
      viewRoot.appendChild(sec);
    }
  } catch (err) {
    if (err.name === "AbortError") return;
    renderError(
      "Beranda gagal dimuat",
      err.message || "Tidak dapat terhubung ke server musik lokal.",
      () => renderCurrentRoute()
    );
  }
}

async function renderChartsView(region, genre, signal) {
  uiState.chartRegion = region;
  uiState.chartGenre = genre;
  viewRoot.replaceChildren();

  const header = el("div", "page-header");
  const titleBox = el("div");
  titleBox.append(
    el("h1", "page-title", "Chart Terbaru"),
    el("p", "page-subtitle", "Tangga lagu lengkap dari YouTube & DJ, Apple Music, Deezer, dan katalog lagu penuh Audius.")
  );
  header.appendChild(titleBox);
  viewRoot.appendChild(header);

  const tabs = [
    { id: "id", label: "Top Indonesia" },
    { id: "youtube", label: "DJ & YouTube" },
    { id: "global", label: "Top Global" },
    { id: "deezer", label: "Global Deezer" },
    { id: "audius", label: "Lagu Penuh (Audius)" },
  ];

  const tabBar = el("div", "filter-bar");
  tabBar.setAttribute("role", "tablist");
  tabBar.setAttribute("aria-label", "Pilih tangga lagu");

  tabs.forEach((tab) => {
    const btn = el("button", "filter-tab", tab.label);
    btn.type = "button";
    btn.setAttribute("role", "tab");
    const active = tab.id === region;
    btn.setAttribute("aria-selected", String(active));
    btn.tabIndex = active ? 0 : -1;
    btn.addEventListener("click", () => {
      const suffix = tab.id === "youtube" ? "&genre=dj-viral" : "";
      window.location.hash = `#chart?region=${encodeURIComponent(tab.id)}${suffix}`;
    });
    tabBar.appendChild(btn);
  });
  wireTablistKeys(tabBar);
  viewRoot.appendChild(tabBar);

  if (region === "youtube") {
    const activeSlug = genre || "dj-viral";
    const catBar = el("div", "genre-chips");
    catBar.setAttribute("role", "group");
    catBar.setAttribute("aria-label", "Pilih kategori YouTube dan DJ");
    for (const item of YOUTUBE_CATEGORIES) {
      const btn = el("button", "filter-tab", item.label);
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(item.value === activeSlug));
      btn.addEventListener("click", () => {
        window.location.hash = `#chart?region=youtube&genre=${encodeURIComponent(item.value)}`;
      });
      catBar.appendChild(btn);
    }
    viewRoot.appendChild(catBar);
  }

  if (region === "audius") {
    const genreBar = el("div", "genre-chips");
    genreBar.setAttribute("role", "group");
    genreBar.setAttribute("aria-label", "Filter genre lagu penuh");
    for (const item of AUDIUS_GENRES) {
      const btn = el("button", "filter-tab", item.label);
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(item.value === genre));
      btn.addEventListener("click", () => {
        const suffix = item.value ? `&genre=${encodeURIComponent(item.value)}` : "";
        window.location.hash = `#chart?region=audius${suffix}`;
      });
      genreBar.appendChild(btn);
    }
    viewRoot.appendChild(genreBar);
  }

  const bodySlot = el("div");
  const status = el("p", "muted-meta", "Mengambil daftar tangga lagu terbaru...");
  status.setAttribute("role", "status");
  bodySlot.appendChild(status);
  viewRoot.appendChild(bodySlot);

  try {
    const payload = await api.getCharts(region, genre, signal);
    bodySlot.replaceChildren();

    const metaRow = el("div", "section-head");
    const metaInfo = el("div");
    metaInfo.append(
      el("h2", "section-title", payload.label),
      el("p", "section-note", payload.source_note)
    );
    metaRow.appendChild(metaInfo);

    if (payload.tracks.length > 0) {
      const playAll = el("button", "btn-primary", "Putar Semua");
      playAll.type = "button";
      playAll.prepend(createIcon("play", 16));
      playAll.addEventListener("click", () => {
        audioEngine.playList(payload.tracks, 0);
        announce(`Memutar tangga lagu ${payload.label}`);
      });
      metaRow.appendChild(playAll);
    }
    bodySlot.appendChild(metaRow);

    if (payload.tracks.length === 0) {
      bodySlot.appendChild(
        renderEmpty(
          "Belum ada lagu untuk filter ini",
          "Pilih genre lain atau pindah ke tangga lagu regional lain.",
          "Lihat Top Indonesia",
          () => {
            window.location.hash = "#chart?region=id";
          }
        )
      );
      return;
    }

    const table = el("div", "track-table");
    payload.tracks.forEach((track, idx) => {
      table.appendChild(buildTrackRow(track, idx, payload.tracks));
    });
    bodySlot.appendChild(table);
  } catch (err) {
    if (err.name === "AbortError") return;
    bodySlot.replaceChildren();
    const errBox = el("div", "state-panel state-panel-error");
    errBox.setAttribute("role", "alert");
    errBox.append(
      el("h2", "state-title", "Gagal memuat chart"),
      el("p", "state-desc", err.message || "Layanan upstream sedang tidak tersedia.")
    );
    const retry = el("button", "btn-primary", "Coba lagi");
    retry.type = "button";
    retry.addEventListener("click", () => renderCurrentRoute());
    errBox.appendChild(retry);
    bodySlot.appendChild(errBox);
  }
}

async function renderSearchView(query, _scope, signal) {
  uiState.searchScope = "all";
  els.topbarSearchInput.value = query;
  viewRoot.replaceChildren();

  if (!query.trim()) {
    const promptSec = el("section");
    promptSec.append(
      el("h1", "section-title", "Pencarian cepat menurut gaya musik"),
      el("p", "section-note", "Pilih salah satu topik di bawah atau ketik judul lagu di bilah pencarian atas.")
    );
    const chips = el("div", "genre-chips");
    for (const topic of QUICK_SEARCH_TOPICS) {
      const btn = el("button", "genre-chip", topic);
      btn.type = "button";
      btn.addEventListener("click", () => {
        window.location.hash = `#cari?q=${encodeURIComponent(topic)}`;
      });
      chips.appendChild(btn);
    }
    promptSec.appendChild(chips);
    viewRoot.appendChild(promptSec);
    return;
  }

  const resultsSlot = el("div");
  const loading = el("p", "muted-meta", `Mencari "${query}"...`);
  loading.setAttribute("role", "status");
  resultsSlot.appendChild(loading);
  viewRoot.appendChild(resultsSlot);

  try {
    const data = await api.search(query, "all", signal);
    resultsSlot.replaceChildren();

    if (
      data.tracks.length === 0 &&
      data.albums.length === 0 &&
      data.artists.length === 0
    ) {
      resultsSlot.appendChild(
        renderEmpty(
          `Tidak ditemukan hasil untuk "${query}"`,
          "Coba kata kunci lain atau pilih topik musik populer.",
          "Jelajahi Topik Musik",
          () => {
            window.location.hash = "#cari";
          }
        )
      );
      return;
    }

    const intent = data.intent === "artist" && data.artists.length > 0 ? "artist" : "track";

    const intentNote = el(
      "p",
      "search-intent-note",
      intent === "artist"
        ? `Menampilkan Artis teratas lebih dulu untuk "${query}"`
        : `Menampilkan Lagu teratas lebih dulu untuk "${query}"`
    );
    resultsSlot.appendChild(intentNote);

    const buildArtistsSection = (isPrimary) => {
      if (data.artists.length === 0) return null;
      const sec = el("section", isPrimary ? "search-primary-section" : "");
      sec.appendChild(
        el(isPrimary ? "h1" : "h2", "section-title", isPrimary ? "Artis Teratas" : "Artis")
      );

      if (isPrimary && data.artists[0]) {
        const topArtist = data.top_artist || data.artists[0];
        const spotlight = el("div", "artist-spotlight-card liquid-glass-panel");
        const artWrap = el("a", "artist-spotlight-avatar-link");
        artWrap.href = `#artis/${encodeURIComponent(topArtist.id)}`;
        const img = document.createElement("img");
        img.className = "artist-spotlight-avatar";
        img.src = safeArt(topArtist.image);
        img.alt = `Foto artis ${topArtist.name}`;
        img.width = 112;
        img.height = 112;
        attachImgFallback(img);
        artWrap.appendChild(img);

        const info = el("div", "artist-spotlight-info");
        info.appendChild(el("span", "hero-eyebrow", "Artis Teratas"));
        const nameLink = el("a", "artist-spotlight-name", topArtist.name);
        nameLink.href = `#artis/${encodeURIComponent(topArtist.id)}`;
        info.appendChild(nameLink);
        const fansText =
          topArtist.fans && topArtist.fans > 0
            ? `${Number(topArtist.fans).toLocaleString("id-ID")} penggemar`
            : "Profil artis terverifikasi";
        info.appendChild(el("p", "muted-meta", fansText));

        const actions = el("div", "artist-spotlight-actions");
        if (data.tracks.length > 0) {
          const playBtn = el("button", "btn-primary", "Putar Lagu Populer");
          playBtn.type = "button";
          playBtn.prepend(createIcon("play", 15));
          playBtn.addEventListener("click", () => {
            audioEngine.playList(data.tracks, 0);
            announce(`Memutar lagu populer ${topArtist.name}`);
          });
          actions.appendChild(playBtn);
        }
        const openBtn = el("a", "btn-outline", "Lihat Profil Artis");
        openBtn.href = `#artis/${encodeURIComponent(topArtist.id)}`;
        actions.appendChild(openBtn);
        info.appendChild(actions);

        spotlight.append(artWrap, info);
        sec.appendChild(spotlight);

        const others = data.artists.slice(1);
        if (others.length > 0) {
          sec.appendChild(el("h3", "search-sub-title", "Artis Terkait"));
          const shelf = el("div", "artist-shelf");
          for (const artist of others) {
            const link = el("a", "artist-card-link");
            link.href = `#artis/${encodeURIComponent(artist.id)}`;
            const aImg = document.createElement("img");
            aImg.className = "artist-avatar";
            aImg.src = safeArt(artist.image);
            aImg.alt = `Foto artis ${artist.name}`;
            aImg.width = 132;
            aImg.height = 132;
            aImg.loading = "lazy";
            attachImgFallback(aImg);
            link.append(aImg, el("span", "release-title", artist.name));
            shelf.appendChild(link);
          }
          sec.appendChild(shelf);
        }
        return sec;
      }

      const shelf = el("div", "artist-shelf");
      for (const artist of data.artists) {
        const link = el("a", "artist-card-link");
        link.href = `#artis/${encodeURIComponent(artist.id)}`;
        const img = document.createElement("img");
        img.className = "artist-avatar";
        img.src = safeArt(artist.image);
        img.alt = `Foto artis ${artist.name}`;
        img.width = 132;
        img.height = 132;
        img.loading = "lazy";
        attachImgFallback(img);
        link.append(img, el("span", "release-title", artist.name));
        shelf.appendChild(link);
      }
      sec.appendChild(shelf);
      return sec;
    };

    const buildTracksSection = (isPrimary) => {
      if (data.tracks.length === 0) return null;
      const sec = el("section");
      const head = el("div", "section-head");
      const titleText =
        !isPrimary && data.top_artist
          ? `Lagu dari ${data.top_artist.name} & Terkait (${data.tracks.length})`
          : `Lagu (${data.tracks.length})`;
      head.appendChild(el(isPrimary ? "h1" : "h2", "section-title", titleText));
      const playAll = el("button", "btn-outline", "Putar Hasil");
      playAll.type = "button";
      playAll.addEventListener("click", () => {
        audioEngine.playList(data.tracks, 0);
        announce(`Memutar hasil pencarian ${query}`);
      });
      head.appendChild(playAll);

      const table = el("div", "track-table");
      data.tracks.forEach((track, idx) => {
        table.appendChild(buildTrackRow(track, idx, data.tracks));
      });
      sec.append(head, table);
      return sec;
    };

    const orderedBlocks =
      intent === "artist"
        ? [buildArtistsSection(true), buildTracksSection(false)]
        : [buildTracksSection(true), buildArtistsSection(false)];

    orderedBlocks.forEach((node) => {
      if (node) resultsSlot.appendChild(node);
    });

    if (data.albums.length > 0) {
      const sec = el("section");
      sec.appendChild(el("h2", "section-title", "Album"));
      const shelf = el("div", "album-shelf");
      data.albums.forEach((album) => shelf.appendChild(buildAlbumCard(album)));
      sec.appendChild(shelf);
      resultsSlot.appendChild(sec);
    }
  } catch (err) {
    if (err.name === "AbortError") return;
    resultsSlot.replaceChildren();
    const errBox = el("div", "state-panel state-panel-error");
    errBox.setAttribute("role", "alert");
    errBox.append(
      el("h2", "state-title", "Pencarian gagal"),
      el("p", "state-desc", err.message || "Terjadi kendala saat mencari musik.")
    );
    const retry = el("button", "btn-primary", "Coba lagi");
    retry.type = "button";
    retry.addEventListener("click", () => renderCurrentRoute());
    errBox.appendChild(retry);
    resultsSlot.appendChild(errBox);
  }
}

function renderLibraryView(tab) {
  uiState.libraryTab = tab;
  viewRoot.replaceChildren();

  const header = el("div", "page-header");
  const left = el("div");
  left.append(
    el("h1", "page-title", "Koleksi Anda"),
    el("p", "page-subtitle", "Lagu disukai, playlist pribadi, dan riwayat putar tersimpan lokal di peramban.")
  );
  const createBtn = el("button", "btn-primary", "Buat Playlist Baru");
  createBtn.type = "button";
  createBtn.prepend(createIcon("plus", 16));
  createBtn.addEventListener("click", () => openCreatePlaylistDialog());
  header.append(left, createBtn);
  viewRoot.appendChild(header);

  const tabs = [
    { id: "liked", label: `Lagu Disukai (${store.state.liked.length})` },
    { id: "playlists", label: `Playlist (${store.state.playlists.length})` },
    { id: "recent", label: `Baru Diputar (${store.state.recent.length})` },
  ];
  const tabBar = el("div", "filter-bar");
  tabBar.setAttribute("role", "tablist");
  tabBar.setAttribute("aria-label", "Bagian koleksi");
  tabs.forEach((item) => {
    const btn = el("button", "filter-tab", item.label);
    btn.type = "button";
    btn.setAttribute("role", "tab");
    const active = item.id === tab;
    btn.setAttribute("aria-selected", String(active));
    btn.tabIndex = active ? 0 : -1;
    btn.addEventListener("click", () => {
      window.location.hash = `#koleksi?tab=${encodeURIComponent(item.id)}`;
    });
    tabBar.appendChild(btn);
  });
  wireTablistKeys(tabBar);
  viewRoot.appendChild(tabBar);

  if (tab === "liked") {
    if (store.state.liked.length === 0) {
      viewRoot.appendChild(
        renderEmpty(
          "Belum ada lagu disukai",
          "Tekan tombol hati pada lagu mana pun di Beranda, Cari, atau Chart Terbaru agar tersimpan di sini.",
          "Buka Chart Terbaru",
          () => {
            window.location.hash = "#chart";
          }
        )
      );
      return;
    }
    const table = el("div", "track-table");
    store.state.liked.forEach((track, idx) => {
      table.appendChild(buildTrackRow(track, idx, store.state.liked));
    });
    viewRoot.appendChild(table);
    return;
  }

  if (tab === "recent") {
    if (store.state.recent.length === 0) {
      viewRoot.appendChild(
        renderEmpty(
          "Belum ada riwayat pemutaran",
          "Setiap lagu yang Anda putar akan muncul otomatis di daftar ini.",
          "Mulai dari Beranda",
          () => {
            window.location.hash = "#beranda";
          }
        )
      );
      return;
    }
    const table = el("div", "track-table");
    store.state.recent.forEach((track, idx) => {
      table.appendChild(buildTrackRow(track, idx, store.state.recent));
    });
    viewRoot.appendChild(table);
    return;
  }

  if (store.state.playlists.length === 0) {
    viewRoot.appendChild(
      renderEmpty(
        "Belum ada playlist pribadi",
        "Buat playlist untuk mengelompokkan lagu penuh dan pilihan favorit Anda.",
        "Buat Playlist Pertama",
        () => openCreatePlaylistDialog()
      )
    );
    return;
  }

  const grid = el("div", "library-grid");
  for (const pl of store.state.playlists) {
    const card = el("article", "playlist-card");
    const head = el("div", "playlist-card-head");
    const info = el("div");
    info.append(
      el("h2", "playlist-card-title", pl.name),
      el("p", "muted-meta", `${pl.tracks.length} lagu`)
    );
    const delBtn = el("button", "icon-btn icon-btn-sm");
    delBtn.type = "button";
    delBtn.setAttribute("aria-label", `Hapus playlist ${pl.name}`);
    setButtonIcon(delBtn, "trash", 16);
    delBtn.addEventListener("click", () => {
      store.deletePlaylist(pl.id);
      announce(`Playlist ${pl.name} dihapus`);
      renderSidebarPlaylists();
      renderCurrentRoute();
    });
    head.append(info, delBtn);

    const actions = el("div", "playlist-card-actions");
    const openLink = el("a", "btn-outline", "Buka Playlist");
    openLink.href = `#playlist/${encodeURIComponent(pl.id)}`;
    const playBtn = el("button", "btn-primary", "Putar");
    playBtn.type = "button";
    playBtn.disabled = pl.tracks.length === 0;
    playBtn.addEventListener("click", () => {
      audioEngine.playList(pl.tracks, 0);
      announce(`Memutar playlist ${pl.name}`);
    });
    actions.append(playBtn, openLink);
    card.append(head, actions);
    grid.appendChild(card);
  }
  viewRoot.appendChild(grid);
}

function renderPlaylistDetailView(playlistId) {
  const playlist = store.getPlaylist(playlistId);
  if (!playlist) {
    renderError("Playlist tidak ditemukan", "Playlist ini mungkin sudah dihapus.", () => {
      window.location.hash = "#koleksi?tab=playlists";
    });
    return;
  }
  viewRoot.replaceChildren();

  const header = el("div", "page-header");
  const left = el("div");
  const backLink = el("a", "btn-text", "Kembali ke Koleksi");
  backLink.href = "#koleksi?tab=playlists";
  backLink.prepend(createIcon("back", 16));
  left.append(
    backLink,
    el("h1", "page-title", playlist.name),
    el("p", "page-subtitle", `${playlist.tracks.length} lagu tersimpan di playlist ini.`)
  );

  const actions = el("div", "hero-actions");
  const playBtn = el("button", "btn-primary", "Putar Semua");
  playBtn.type = "button";
  playBtn.disabled = playlist.tracks.length === 0;
  playBtn.prepend(createIcon("play", 16));
  playBtn.addEventListener("click", () => {
    audioEngine.playList(playlist.tracks, 0);
    announce(`Memutar playlist ${playlist.name}`);
  });
  const delBtn = el("button", "btn-outline", "Hapus Playlist");
  delBtn.type = "button";
  delBtn.addEventListener("click", () => {
    store.deletePlaylist(playlist.id);
    announce(`Playlist ${playlist.name} dihapus`);
    window.location.hash = "#koleksi?tab=playlists";
  });
  actions.append(playBtn, delBtn);
  header.append(left, actions);
  viewRoot.appendChild(header);

  if (playlist.tracks.length === 0) {
    viewRoot.appendChild(
      renderEmpty(
        "Playlist ini masih kosong",
        "Tambahkan lagu lewat tombol tanda tambah (+) di baris lagu mana pun.",
        "Cari Lagu",
        () => {
          window.location.hash = "#cari";
        }
      )
    );
    return;
  }

  const table = el("div", "track-table");
  playlist.tracks.forEach((track, idx) => {
    table.appendChild(
      buildTrackRow(track, idx, playlist.tracks, { playlistId: playlist.id })
    );
  });
  viewRoot.appendChild(table);
}

async function renderAlbumView(source, id, signal) {
  renderLoading("Memuat detail album dan daftar lagu...", 8);
  try {
    const album = await api.getAlbum(source, id, signal);
    viewRoot.replaceChildren();
    triggerViewEnter();

    const hero = el("section", "hero-spotlight");
    const ambient = buildHeroAmbientBackdrop(album.artwork);
    const stage = buildHeroVinylStage(
      album.artwork,
      `Sampul album ${album.title}`,
      album.tracks[0]?.id || ""
    );

    const copy = el("div", "hero-copy");
    const back = el("a", "btn-text", "Kembali ke Beranda");
    back.href = "#beranda";
    back.prepend(createIcon("back", 16));
    copy.append(back, el("h1", "hero-title", album.title));

    const metaParts = [album.artist];
    if (album.release_date) metaParts.push(album.release_date);
    if (album.tracks.length > 0) metaParts.push(`${album.tracks.length} lagu`);
    copy.appendChild(el("p", "hero-meta", metaParts.join(" · ")));

    const actions = el("div", "hero-actions");
    const playAll = el("button", "btn-primary", "Putar Album");
    playAll.type = "button";
    playAll.disabled = album.tracks.length === 0;
    playAll.prepend(createIcon("play", 16));
    playAll.addEventListener("click", () => {
      audioEngine.playList(album.tracks, 0);
      announce(`Memutar album ${album.title}`);
    });
    actions.appendChild(playAll);
    copy.appendChild(actions);

    hero.append(ambient, stage, copy);
    viewRoot.appendChild(hero);
    syncPlayerControls();

    if (album.tracks.length === 0) {
      viewRoot.appendChild(
        renderEmpty("Daftar lagu tidak tersedia", "Album ini belum menyediakan audio pratinjau.", "Kembali", () => {
          window.history.back();
        })
      );
      return;
    }

    const table = el("div", "track-table");
    album.tracks.forEach((track, idx) => {
      table.appendChild(buildTrackRow(track, idx, album.tracks));
    });
    viewRoot.appendChild(table);
  } catch (err) {
    if (err.name === "AbortError") return;
    renderError("Album gagal dimuat", err.message, () => renderCurrentRoute());
  }
}

async function renderArtistView(id, signal) {
  renderLoading("Memuat profil artis dan lagu populer...", 8);
  try {
    const artist = await api.getArtist(id, signal);
    viewRoot.replaceChildren();

    const hero = el("section", "hero-spotlight");
    const frame = el("div", "hero-cover-frame");
    const img = document.createElement("img");
    img.className = "hero-cover";
    img.src = safeArt(artist.image);
    img.alt = `Foto artis ${artist.name}`;
    img.width = 260;
    img.height = 260;
    img.setAttribute("fetchpriority", "high");
    attachImgFallback(img);
    frame.appendChild(img);

    const copy = el("div", "hero-copy");
    const back = el("a", "btn-text", "Kembali ke Pencarian");
    back.href = "#cari";
    back.prepend(createIcon("back", 16));
    copy.append(back, el("h1", "hero-title", artist.name));

    if (artist.fans) {
      copy.appendChild(
        el("p", "hero-meta", `${artist.fans.toLocaleString("id-ID")} penggemar di Deezer`)
      );
    }

    const actions = el("div", "hero-actions");
    const playAll = el("button", "btn-primary", "Putar Lagu Populer");
    playAll.type = "button";
    playAll.disabled = artist.tracks.length === 0;
    playAll.prepend(createIcon("play", 16));
    playAll.addEventListener("click", () => {
      audioEngine.playList(artist.tracks, 0);
      announce(`Memutar lagu populer ${artist.name}`);
    });
    actions.appendChild(playAll);
    copy.appendChild(actions);

    hero.append(frame, copy);
    viewRoot.appendChild(hero);

    if (artist.tracks.length === 0) {
      viewRoot.appendChild(
        renderEmpty("Belum ada lagu tersedia", "Artis ini tidak memiliki pratinjau yang dapat diputar.", "Buka Pencarian", () => {
          window.location.hash = "#cari";
        })
      );
      return;
    }

    const table = el("div", "track-table");
    artist.tracks.forEach((track, idx) => {
      table.appendChild(buildTrackRow(track, idx, artist.tracks));
    });
    viewRoot.appendChild(table);
  } catch (err) {
    if (err.name === "AbortError") return;
    renderError("Profil artis gagal dimuat", err.message, () => renderCurrentRoute());
  }
}

function compressAvatarFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith("image/")) {
      reject(new Error("Pilih file gambar (JPG, PNG, atau WebP)."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file foto."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format gambar tidak dapat dibaca."));
      img.onload = () => {
        const size = 320;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Kanvas tidak tersedia di browser."));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = Math.floor((img.width - side) / 2);
        const sy = Math.floor((img.height - side) / 2);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
        resolve(dataUrl);
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

const MONTH_SHORT_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agt", "Sep", "Okt", "Nov", "Des"];

function buildChangelogSection() {
  const sec = el("section", "profile-card app-changelog-card liquid-glass-panel");
  const head = el("div", "changelog-head");

  const brandBlock = el("div", "changelog-brand");
  const logo = document.createElement("img");
  logo.src = "/logo.png";
  logo.alt = "Logo Ocify Music";
  logo.width = 48;
  logo.height = 48;
  logo.className = "changelog-logo";
  const brandCopy = el("div");
  brandCopy.append(
    el("h2", "changelog-app-name", "Ocify Music"),
    el("p", "muted-meta", `${getAppPlatformText()} · Neon PostgreSQL Cloud`)
  );
  brandBlock.append(logo, brandCopy);

  const verCluster = el("div", "changelog-ver-cluster");
  verCluster.append(
    el("span", "app-version-pill app-version-pill-lg", APP_VERSION),
    el("span", "changelog-channel-pill", "Rilis Stabil")
  );
  head.append(brandBlock, verCluster);
  sec.appendChild(head);

  sec.appendChild(el("h3", "profile-subhead", "Riwayat Pembaruan (Changelog)"));

  const timeline = el("ol", "changelog-timeline");
  APP_CHANGELOG.forEach((entry, idx) => {
    const li = el("li", `changelog-entry${idx === 0 ? " is-latest" : ""}`);
    const meta = el("div", "changelog-entry-meta");
    meta.append(
      el("span", "changelog-entry-ver", entry.version),
      el("span", "changelog-entry-tag", entry.tag),
      el("span", "changelog-entry-date", entry.date)
    );
    li.append(meta, el("h4", "changelog-entry-title", entry.title));
    const ul = el("ul", "changelog-entry-list");
    entry.items.forEach((text) => {
      ul.appendChild(el("li", "", text));
    });
    li.appendChild(ul);
    timeline.appendChild(li);
  });
  sec.appendChild(timeline);
  return sec;
}

function buildWrappedCard(wrappedData, onRefresh) {
  const sec = el("section", "profile-card wrapped-showcase-card liquid-glass-panel");
  const head = el("div", "wrapped-head");
  const titleWrap = el("div");
  const eyebrow = el("span", "hero-eyebrow");
  eyebrow.append(createIcon("sparkle", 13), document.createTextNode(` Ocify Wrapped ${wrappedData?.year || new Date().getFullYear()}`));
  titleWrap.append(
    eyebrow,
    el("h2", "profile-section-title", "Ringkasan Dengar & Persiapan Wrapped")
  );
  const refreshBtn = el("button", "btn-outline btn-sm");
  refreshBtn.type = "button";
  refreshBtn.append(createIcon("refresh", 14), document.createTextNode("Segarkan"));
  refreshBtn.addEventListener("click", () => onRefresh(refreshBtn));
  head.append(titleWrap, refreshBtn);
  sec.appendChild(head);

  const stats = wrappedData || {
    total_plays: store.getListeningStats().totalPlays,
    total_minutes: store.getListeningStats().totalMinutes,
    unique_artists: store.getListeningStats().uniqueArtists,
    unique_tracks: store.state.recent.length,
    active_days: 0,
    liked_count: store.state.liked.length,
    playlist_count: store.state.playlists.length,
    listening_vibe: {
      title: "Mulai Eksplorasi",
      subtitle: "Putar beberapa lagu agar pola dengar Ocify Wrapped Anda terekam di cloud.",
    },
    top_artists: [],
    top_tracks: [],
    monthly_activity: [],
  };

  const kpiGrid = el("div", "wrapped-kpi-grid");
  const kpis = [
    { val: String(stats.total_plays || 0), label: "Total Diputar" },
    { val: `${stats.total_minutes || 0} mnt`, label: "Waktu Mendengar" },
    { val: String(stats.unique_artists || 0), label: "Artis Unik" },
    { val: `${stats.liked_count || 0} / ${stats.playlist_count || 0}`, label: "Disukai / Playlist" },
  ];
  kpis.forEach((item) => {
    const tile = el("div", "wrapped-kpi-tile");
    tile.append(
      el("span", "wrapped-kpi-val", item.val),
      el("span", "wrapped-kpi-label", item.label)
    );
    kpiGrid.appendChild(tile);
  });
  sec.appendChild(kpiGrid);

  if (stats.listening_vibe) {
    const vibeBox = el("div", "wrapped-vibe-banner");
    vibeBox.append(
      el("span", "wrapped-vibe-kicker", "Gaya Mendengarkan Anda"),
      el("strong", "wrapped-vibe-title", stats.listening_vibe.title),
      el("p", "muted-meta", stats.listening_vibe.subtitle)
    );
    sec.appendChild(vibeBox);
  }

  const cols = el("div", "wrapped-lists-grid");

  const artistsCol = el("div", "wrapped-list-col");
  artistsCol.appendChild(el("h3", "profile-subhead", "Top Artis Anda"));
  if (Array.isArray(stats.top_artists) && stats.top_artists.length > 0) {
    const ol = el("ol", "wrapped-rank-list");
    stats.top_artists.forEach((item, idx) => {
      const li = el("li", "wrapped-rank-item");
      const thumb = document.createElement("img");
      thumb.src = safeArt(item.artwork);
      thumb.alt = item.artist;
      thumb.width = 40;
      thumb.height = 40;
      thumb.className = "wrapped-rank-art wrapped-rank-art-round";
      attachImgFallback(thumb);
      const body = el("div", "wrapped-rank-body");
      body.append(
        el("span", "wrapped-rank-title", item.artist),
        el("span", "muted-meta", `${item.plays}x diputar · ${item.minutes || 1} mnt`)
      );
      li.append(el("span", "wrapped-rank-num", String(idx + 1)), thumb, body);
      li.addEventListener("click", () => {
        window.location.hash = `#cari?q=${encodeURIComponent(item.artist)}&scope=all`;
      });
      ol.appendChild(li);
    });
    artistsCol.appendChild(ol);
  } else {
    artistsCol.appendChild(
      el("p", "muted-meta", "Belum ada riwayat putar cloud. Putar lagu favorit Anda untuk mengisi Top Artis.")
    );
  }

  const tracksCol = el("div", "wrapped-list-col");
  tracksCol.appendChild(el("h3", "profile-subhead", "Top Lagu Anda"));
  if (Array.isArray(stats.top_tracks) && stats.top_tracks.length > 0) {
    const ol = el("ol", "wrapped-rank-list");
    stats.top_tracks.forEach((item, idx) => {
      const li = el("li", "wrapped-rank-item");
      const thumb = document.createElement("img");
      thumb.src = safeArt(item.artwork);
      thumb.alt = item.title;
      thumb.width = 40;
      thumb.height = 40;
      thumb.className = "wrapped-rank-art";
      attachImgFallback(thumb);
      const body = el("div", "wrapped-rank-body");
      body.append(
        el("span", "wrapped-rank-title", item.title),
        el("span", "muted-meta", `${item.artist} · ${item.plays}x diputar`)
      );
      li.append(el("span", "wrapped-rank-num", String(idx + 1)), thumb, body);
      li.addEventListener("click", () => {
        const trackObj = {
          id: item.track_id,
          title: item.title,
          artist: item.artist,
          album: "Ocify Wrapped",
          artwork: item.artwork || "",
          duration_sec: item.duration_sec || 0,
          stream_kind: item.track_id.startsWith("yt:") ? "full" : "preview",
          source: item.track_id.startsWith("yt:") ? "youtube" : "deezer",
          audio_url: item.track_id.startsWith("yt:")
            ? `/api/stream/yt/${encodeURIComponent(item.track_id.slice(3))}`
            : "",
        };
        audioEngine.playList([trackObj], 0);
      });
      ol.appendChild(li);
    });
    tracksCol.appendChild(ol);
  } else {
    tracksCol.appendChild(
      el("p", "muted-meta", "Lagu yang paling sering Anda putar otomatis tercatat di sini untuk Wrapped.")
    );
  }

  cols.append(artistsCol, tracksCol);
  sec.appendChild(cols);

  if (Array.isArray(stats.monthly_activity) && stats.monthly_activity.length === 12) {
    const maxPlays = Math.max(1, ...stats.monthly_activity.map((m) => m.plays || 0));
    const chartWrap = el("div", "wrapped-monthly-wrap");
    chartWrap.appendChild(el("h3", "profile-subhead", `Aktivitas Bulanan ${stats.year}`));
    const bars = el("div", "wrapped-monthly-bars");
    stats.monthly_activity.forEach((m, idx) => {
      const col = el("div", "wrapped-month-col");
      const pct = Math.max(6, Math.round(((m.plays || 0) / maxPlays) * 100));
      const track = el("div", "wrapped-month-track");
      const fill = el("div", `wrapped-month-fill${m.plays > 0 ? " has-data" : ""}`);
      fill.style.height = `${pct}%`;
      fill.title = `${MONTH_SHORT_ID[idx]}: ${m.plays}x diputar (${m.minutes} mnt)`;
      track.appendChild(fill);
      col.append(track, el("span", "wrapped-month-label", MONTH_SHORT_ID[idx]));
      bars.appendChild(col);
    });
    chartWrap.appendChild(bars);
    sec.appendChild(chartWrap);
  }

  return sec;
}

async function renderProfilePageView(signal) {
  viewRoot.replaceChildren();
  const page = el("div", "profile-page");

  const header = el("div", "page-header profile-page-header");
  const headerLeft = el("div");
  headerLeft.append(
    el("h1", "page-title", "Profil & Aplikasi"),
    el("p", "page-subtitle", "Kelola akun cloud Neon Anda, foto profil, statistik Ocify Wrapped, dan versi aplikasi.")
  );
  header.appendChild(headerLeft);
  page.appendChild(header);

  const user = store.getUser();

  if (!user) {
    const guestCard = el("section", "profile-card profile-guest-card liquid-glass-panel");
    const badge = el("span", "hero-eyebrow");
    badge.append(createIcon("cloud", 14), document.createTextNode(" Database Cloud Neon Aktif"));
    guestCard.append(
      badge,
      el("h2", "profile-section-title", "Masuk untuk Menyimpan Profil & Ocify Wrapped"),
      el(
        "p",
        "muted-meta",
        "Buat akun atau masuk untuk mengunggah foto profil, menyinkronkan lagu disukai serta playlist lintas perangkat, dan merekam riwayat dengar untuk Ocify Wrapped."
      )
    );
    const actions = el("div", "profile-guest-actions");
    const loginBtn = el("button", "btn-primary", "Masuk Akun");
    loginBtn.type = "button";
    loginBtn.addEventListener("click", () => openAccountDialog("login"));
    const regBtn = el("button", "btn-outline", "Daftar Akun Baru");
    regBtn.type = "button";
    regBtn.addEventListener("click", () => openAccountDialog("register"));
    actions.append(loginBtn, regBtn);
    guestCard.appendChild(actions);

    page.append(guestCard, buildChangelogSection());
    viewRoot.appendChild(page);
    return;
  }

  const heroCard = el("section", "profile-card profile-page-hero liquid-glass-panel");
  const heroMain = el("div", "profile-hero-main");

  const avatarWrap = el("div", "profile-avatar-uploader");
  const avatarFrame = el("div", "profile-page-avatar");
  const renderAvatarInto = (avatarUrl, displayName) => {
    avatarFrame.replaceChildren();
    if (avatarUrl) {
      const img = document.createElement("img");
      img.src = avatarUrl;
      img.alt = `Foto profil ${displayName}`;
      img.className = "profile-page-avatar-img";
      avatarFrame.appendChild(img);
    } else {
      avatarFrame.appendChild(el("span", "profile-page-avatar-initials", getUserInitials(displayName)));
    }
  };
  renderAvatarInto(user.avatar, user.name);

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/jpeg,image/png,image/webp,image/*";
  fileInput.className = "sr-only";
  fileInput.id = "profile-avatar-file";

  const uploadBtn = el("button", "profile-avatar-cam-btn liquid-glass-orb");
  uploadBtn.type = "button";
  uploadBtn.setAttribute("aria-label", "Unggah foto profil");
  uploadBtn.title = "Ganti foto profil";
  uploadBtn.appendChild(createIcon("camera", 16));
  uploadBtn.addEventListener("click", () => fileInput.click());

  avatarWrap.append(avatarFrame, uploadBtn, fileInput);

  const identity = el("div", "profile-page-identity");
  const syncPill = el("span", "profile-cloud-pill");
  syncPill.append(createIcon("cloud", 13), document.createTextNode(" Tersinkron ke Database Neon"));
  const nameHeading = el("h2", "profile-page-name", user.name);
  const emailP = el("p", "muted-meta", user.email);
  const bioP = el("p", "profile-page-bio", user.bio || "Belum ada bio. Tambahkan bio singkat di bawah.");

  const heroBtnRow = el("div", "profile-hero-btn-row");
  const changePhotoBtn = el("button", "btn-outline btn-sm");
  changePhotoBtn.type = "button";
  changePhotoBtn.append(createIcon("camera", 14), document.createTextNode("Upload Foto"));
  changePhotoBtn.addEventListener("click", () => fileInput.click());
  heroBtnRow.appendChild(changePhotoBtn);

  const removePhotoBtn = el("button", "btn-text btn-sm", "Hapus Foto");
  removePhotoBtn.type = "button";
  removePhotoBtn.hidden = !user.avatar;
  heroBtnRow.appendChild(removePhotoBtn);

  const logoutBtn = el("button", "btn-outline btn-sm profile-page-logout");
  logoutBtn.type = "button";
  logoutBtn.append(createIcon("logout", 14), document.createTextNode("Keluar"));
  logoutBtn.addEventListener("click", async () => {
    await store.logoutAccount();
    syncAccountUI();
    renderCurrentRoute();
    announce("Anda telah keluar dari akun Ocify");
  });
  heroBtnRow.appendChild(logoutBtn);

  identity.append(syncPill, nameHeading, emailP, bioP, heroBtnRow);
  heroMain.append(avatarWrap, identity);
  heroCard.appendChild(heroMain);

  const editForm = el("form", "profile-edit-grid");
  editForm.noValidate = true;

  const nameGroup = el("div", "field-group");
  const nameLabel = el("label", "", "Nama Tampilan");
  nameLabel.setAttribute("for", "profile-page-name-input");
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.id = "profile-page-name-input";
  nameInput.maxLength = 60;
  nameInput.value = user.name;
  nameInput.placeholder = "Nama tampilan Anda";
  nameGroup.append(nameLabel, nameInput);

  const bioGroup = el("div", "field-group");
  const bioLabel = el("label", "", "Bio Singkat");
  bioLabel.setAttribute("for", "profile-page-bio-input");
  const bioInput = document.createElement("input");
  bioInput.type = "text";
  bioInput.id = "profile-page-bio-input";
  bioInput.maxLength = 180;
  bioInput.value = user.bio || "";
  bioInput.placeholder = "Misalnya: Penikmat pop Indonesia & DJ full bass";
  bioGroup.append(bioLabel, bioInput);

  const saveActions = el("div", "profile-edit-actions");
  const saveBtn = el("button", "btn-primary", "Simpan Profil");
  saveBtn.type = "submit";
  const statusMsg = el("span", "profile-save-status");
  statusMsg.setAttribute("role", "status");
  saveActions.append(saveBtn, statusMsg);

  editForm.append(nameGroup, bioGroup, saveActions);
  heroCard.appendChild(editForm);

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    statusMsg.textContent = "Memproses & mengunggah foto...";
    statusMsg.classList.remove("is-error");
    try {
      const dataUrl = await compressAvatarFile(file);
      const res = await store.updateProfile({ avatar: dataUrl });
      if (!res.ok) throw new Error(res.error);
      renderAvatarInto(res.user.avatar, res.user.name);
      removePhotoBtn.hidden = false;
      syncAccountUI();
      statusMsg.textContent = "Foto profil tersimpan di database Neon.";
      announce("Foto profil berhasil diperbarui");
    } catch (err) {
      statusMsg.textContent = err.message || "Gagal mengunggah foto profil.";
      statusMsg.classList.add("is-error");
    }
  });

  removePhotoBtn.addEventListener("click", async () => {
    statusMsg.textContent = "Menghapus foto...";
    statusMsg.classList.remove("is-error");
    const res = await store.updateProfile({ avatar: "" });
    if (res.ok) {
      renderAvatarInto("", res.user.name);
      removePhotoBtn.hidden = true;
      syncAccountUI();
      statusMsg.textContent = "Foto profil dihapus.";
    } else {
      statusMsg.textContent = res.error;
      statusMsg.classList.add("is-error");
    }
  });

  editForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    saveBtn.disabled = true;
    statusMsg.textContent = "Menyimpan ke cloud...";
    statusMsg.classList.remove("is-error");
    const res = await store.updateProfile({
      name: nameInput.value,
      bio: bioInput.value,
    });
    saveBtn.disabled = false;
    if (!res.ok) {
      statusMsg.textContent = res.error;
      statusMsg.classList.add("is-error");
      return;
    }
    nameHeading.textContent = res.user.name;
    bioP.textContent = res.user.bio || "Belum ada bio. Tambahkan bio singkat di bawah.";
    renderAvatarInto(res.user.avatar, res.user.name);
    syncAccountUI();
    statusMsg.textContent = "Profil berhasil disimpan di database cloud.";
    announce("Profil berhasil diperbarui");
  });

  const wrappedSlot = el("div", "wrapped-slot");
  const mountWrapped = (data) => {
    wrappedSlot.replaceChildren(
      buildWrappedCard(data, async (btn) => {
        btn.disabled = true;
        try {
          const fresh = await store.refreshWrapped();
          if (fresh) mountWrapped(fresh);
          announce("Statistik Ocify Wrapped diperbarui");
        } catch {
          // Keep existing wrapped card on transient network issue.
        } finally {
          btn.disabled = false;
        }
      })
    );
  };
  mountWrapped(store.state.wrapped);

  page.append(heroCard, wrappedSlot, buildChangelogSection());
  viewRoot.appendChild(page);

  // Hydrate fresh Wrapped stats directly from Neon DB without blocking initial paint.
  if (store.getAuthToken()) {
    api
      .getWrapped(store.getAuthToken(), new Date().getFullYear(), signal)
      .then((fresh) => {
        if (signal && signal.aborted) return;
        store.state.wrapped = fresh;
        store.save();
        if (uiState.route.name === "profile") {
          mountWrapped(fresh);
        }
      })
      .catch(() => {
        // Keep cached or local fallback stats.
      });
  }
}

function renderCurrentRoute() {
  if (uiState.viewAbort) uiState.viewAbort.abort();
  uiState.viewAbort = new AbortController();
  const { signal } = uiState.viewAbort;

  const route = parseRoute();
  uiState.route = route;
  updateNavActiveState(route.name);

  if (route.name === "home") {
    return renderHomeView(signal);
  } else if (route.name === "charts") {
    return renderChartsView(route.region, route.genre, signal);
  } else if (route.name === "search") {
    return renderSearchView(route.query, route.scope, signal);
  } else if (route.name === "library") {
    renderLibraryView(route.tab);
    return Promise.resolve();
  } else if (route.name === "profile") {
    return renderProfilePageView(signal);
  } else if (route.name === "playlist") {
    renderPlaylistDetailView(route.id);
    return Promise.resolve();
  } else if (route.name === "album") {
    return renderAlbumView(route.source, route.id, signal);
  } else if (route.name === "artist") {
    return renderArtistView(route.id, signal);
  }
  return Promise.resolve();
}

const waveformFreqScratch = new Uint8Array(64);

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getWaveformBars(trackId, count) {
  const key = `${trackId || "idle"}::${count}`;
  const cached = uiState.waveformCache.get(key);
  if (cached) return cached;

  const bars = new Float32Array(count);
  if (!trackId) {
    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1);
      bars[i] = 0.22 + 0.18 * Math.sin(t * Math.PI) + 0.06 * Math.cos(i * 0.9);
    }
    uiState.waveformCache.set(key, bars);
    return bars;
  }

  let seed = hashSeed(trackId);
  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const macro =
      0.42 +
      0.32 * Math.sin(t * Math.PI) +
      0.16 * Math.sin(t * Math.PI * 3.2 + (seed % 5)) +
      0.1 * Math.cos(t * Math.PI * 6.5);
    const detail = 0.25 + nextRand() * 0.75;
    const val = Math.max(0.16, Math.min(0.98, macro * 0.65 + detail * 0.35));
    bars[i] = val;
  }

  if (uiState.waveformCache.size > 60) {
    const firstKey = uiState.waveformCache.keys().next().value;
    if (firstKey) uiState.waveformCache.delete(firstKey);
  }
  uiState.waveformCache.set(key, bars);
  return bars;
}

function drawRoundedBar(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  ctx.fill();
}

function drawWaveformCanvas(canvas, barCount, progressFrac, hoverFrac, isPlaying, isCinema) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = rect.width > 10 ? rect.width : canvas.width;
  const cssH = rect.height > 6 ? rect.height : canvas.height;
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssW, cssH);

  const track = audioEngine.currentTrack;
  const bars = getWaveformBars(track ? track.id : "", barCount);
  const style = getComputedStyle(document.documentElement);
  const isLight = store.state.theme === "light";
  const accent = style.getPropertyValue("--accent").trim() || "#E86A44";
  const accentTop = style.getPropertyValue("--accent-text").trim() || "#FF9B7D";
  const playheadColor = isCinema
    ? style.getPropertyValue("--cinema-text").trim() || "#F5F0EB"
    : style.getPropertyValue("--glass-text").trim() || "#F5F0EB";
  const unplayedColor = isLight ? "rgba(26, 23, 21, 0.2)" : "rgba(245, 240, 235, 0.24)";
  const hoverFillColor = isLight ? "rgba(196, 67, 29, 0.48)" : "rgba(232, 106, 68, 0.52)";

  const hasLiveAudio = isPlaying && !prefersReducedMotion() && audioEngine.getFrequencyData(waveformFreqScratch);
  const gap = isCinema ? 3.2 : 2.5;
  const barW = Math.max(2, (cssW - gap * (barCount - 1)) / barCount);
  const maxBarH = cssH - 4;
  const progressX = Math.max(0, Math.min(cssW, progressFrac * cssW));
  const hoverX = hoverFrac !== null ? Math.max(0, Math.min(cssW, hoverFrac * cssW)) : -1;

  const activeGrad = ctx.createLinearGradient(0, 2, 0, cssH - 2);
  activeGrad.addColorStop(0, accentTop);
  activeGrad.addColorStop(1, accent);

  for (let i = 0; i < barCount; i += 1) {
    const x = i * (barW + gap);
    const barCenterFrac = (x + barW / 2) / cssW;
    let amp = bars[i];

    if (hasLiveAudio && track) {
      const dist = Math.abs(barCenterFrac - progressFrac);
      if (dist < 0.14) {
        const freqIdx = Math.min(waveformFreqScratch.length - 1, Math.floor((i / barCount) * 32));
        const liveBoost = (waveformFreqScratch[freqIdx] / 255) * (1 - dist / 0.14) * 0.24;
        amp = Math.min(1, amp + liveBoost);
      }
    }

    const barH = Math.max(3, amp * maxBarH);
    const y = (cssH - barH) / 2;

    if (track && barCenterFrac <= progressFrac) {
      ctx.fillStyle = activeGrad;
    } else if (track && hoverX >= 0 && barCenterFrac <= hoverFrac) {
      ctx.fillStyle = hoverFillColor;
    } else {
      ctx.fillStyle = unplayedColor;
    }
    drawRoundedBar(ctx, x, y, barW, barH, barW / 2);
  }

  if (track) {
    const headX = Math.max(1, Math.min(cssW - 2, progressX));
    ctx.fillStyle = playheadColor;
    drawRoundedBar(ctx, headX - 1, 1, 2.2, cssH - 2, 1.1);
  }

  if (track && hoverX >= 0) {
    ctx.fillStyle = accentTop;
    ctx.globalAlpha = 0.72;
    drawRoundedBar(ctx, Math.max(0, hoverX - 0.75), 2, 1.5, cssH - 4, 0.75);
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

function getEffectiveDuration() {
  return audioEngine.duration || 0;
}

function renderWaveforms() {
  const dur = getEffectiveDuration();
  const cur = audioEngine.currentTime || 0;
  const pct = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;
  const playing = audioEngine.isPlaying;

  drawWaveformCanvas(els.dockWaveform, 48, pct, uiState.hoverDockPct, playing, false);
  if (els.cinemaDialog.open) {
    drawWaveformCanvas(els.cinemaWaveform, 68, pct, uiState.hoverCinemaPct, playing, true);
  }
}

function wireWaveformHover(wrapEl, tooltipEl, isCinema) {
  if (!wrapEl || !tooltipEl) return;
  wrapEl.addEventListener("pointermove", (e) => {
    const dur = getEffectiveDuration();
    if (!audioEngine.currentTrack || dur <= 0) {
      tooltipEl.hidden = true;
      return;
    }
    const rect = wrapEl.getBoundingClientRect();
    if (rect.width <= 0) return;
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const clampedTip = Math.max(7, Math.min(93, frac * 100));
    tooltipEl.style.setProperty("--tip-x", `${clampedTip.toFixed(1)}%`);
    tooltipEl.textContent = formatDuration(frac * dur);
    tooltipEl.hidden = false;
    if (isCinema) uiState.hoverCinemaPct = frac;
    else uiState.hoverDockPct = frac;
    renderWaveforms();
  });

  const clearHover = () => {
    tooltipEl.hidden = true;
    if (isCinema) uiState.hoverCinemaPct = null;
    else uiState.hoverDockPct = null;
    renderWaveforms();
  };
  wrapEl.addEventListener("pointerleave", clearHover);
  wrapEl.addEventListener("pointercancel", clearHover);
}

const isMobileCinemaLayout = () =>
  window.matchMedia("(max-width: 900px)").matches;

function syncMobileCinemaButtons() {
  const open = uiState.cinemaSheetOpen;
  if (els.cinemaMobileQueueBtn) {
    els.cinemaMobileQueueBtn.setAttribute("aria-expanded", String(open && uiState.cinemaTab === "queue"));
  }
  if (els.cinemaMobileLyricsBtn) {
    els.cinemaMobileLyricsBtn.setAttribute("aria-expanded", String(open && uiState.cinemaTab === "lyrics"));
  }
  if (els.cinemaMobileStudioBtn) {
    els.cinemaMobileStudioBtn.setAttribute("aria-expanded", String(open && uiState.cinemaTab === "studio"));
  }
}

function setCinemaSheetOpen(open, tabName) {
  uiState.cinemaSheetOpen = Boolean(open);
  els.cinemaDialog.classList.toggle("is-sheet-open", uiState.cinemaSheetOpen);
  if (uiState.cinemaSheetOpen && tabName) {
    setCinemaTab(tabName);
  } else {
    syncMobileCinemaButtons();
  }

  if (uiState.cinemaSheetOpen) {
    requestAnimationFrame(() => {
      syncSegmentedIndicator(
        document.getElementById("cinema-tabs"),
        document.getElementById("cinema-tab-indicator"),
        true
      );
    });
  }

  if (uiState.cinemaSheetOpen && uiState.cinemaTab === "studio") {
    requestAnimationFrame(() => startCinemaVisualizerLoop());
  } else if (!uiState.cinemaSheetOpen && isMobileCinemaLayout()) {
    stopCinemaVisualizerLoop();
  }
}

function setCinemaTab(tabName) {
  uiState.cinemaTab = tabName;
  const tabs = [
    { id: "lyrics", tab: document.getElementById("cinema-tab-lyrics"), panel: document.getElementById("cinema-panel-lyrics") },
    { id: "queue", tab: document.getElementById("cinema-tab-queue"), panel: document.getElementById("cinema-panel-queue") },
    { id: "studio", tab: document.getElementById("cinema-tab-studio"), panel: document.getElementById("cinema-panel-studio") },
  ];
  for (const item of tabs) {
    const selected = item.id === tabName;
    item.tab.setAttribute("aria-selected", String(selected));
    item.tab.tabIndex = selected ? 0 : -1;
    item.panel.hidden = !selected;
  }
  syncMobileCinemaButtons();
  requestAnimationFrame(() => {
    syncSegmentedIndicator(
      document.getElementById("cinema-tabs"),
      document.getElementById("cinema-tab-indicator"),
      false
    );
  });

  const studioVisible =
    els.cinemaDialog.open &&
    tabName === "studio" &&
    (!isMobileCinemaLayout() || uiState.cinemaSheetOpen);
  if (studioVisible) {
    startCinemaVisualizerLoop();
  } else {
    stopCinemaVisualizerLoop();
  }
}

function setVizMode(mode) {
  uiState.vizMode = mode;
  document.querySelectorAll("[data-viz-mode]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.getAttribute("data-viz-mode") === mode));
  });
  if (
    els.cinemaDialog.open &&
    uiState.cinemaTab === "studio" &&
    (!isMobileCinemaLayout() || uiState.cinemaSheetOpen)
  ) {
    startCinemaVisualizerLoop();
  }
}

function formatCinemaContext(track) {
  const raw = (track?.album || "").trim();
  const generic = new Set(["youtube music", "youtube", "audius", "single"]);
  if (raw && !generic.has(raw.toLowerCase())) {
    return raw;
  }
  return "Ocify Music";
}

function openCinemaStage(tabName) {
  if (!audioEngine.currentTrack) {
    announce("Pilih lagu terlebih dahulu untuk membuka pemutar.");
    return;
  }
  if (uiState.drawerOpen) {
    setDrawerState(false);
  }
  setMobileNavMinimized(false);
  setCinemaSheetOpen(false);
  setCinemaTab(tabName || "queue");
  if (!els.cinemaDialog.open) {
    els.cinemaDialog.showModal();
  }
  syncPlayerControls();
  syncTimeControls();
  requestAnimationFrame(() => {
    renderWaveforms();
    syncSegmentedIndicator(
      document.getElementById("cinema-tabs"),
      document.getElementById("cinema-tab-indicator"),
      true
    );
    if (uiState.cinemaTab === "studio" && !isMobileCinemaLayout()) {
      startCinemaVisualizerLoop();
    }
  });
}

function syncPlayerControls() {
  const track = audioEngine.currentTrack;
  const playing = audioEngine.isPlaying;
  const busy = audioEngine.isBusy && !playing;
  const hasTrack = Boolean(track);

  playerBar.classList.toggle("is-playing", playing);
  playerBar.classList.toggle("is-loading", busy);
  els.btnPlay.classList.toggle("is-loading", busy);
  els.cinemaPlay.classList.toggle("is-loading", busy);
  els.btnPlay.disabled = !hasTrack;
  els.btnPrev.disabled = !hasTrack;
  els.btnNext.disabled = !hasTrack;
  els.seekSlider.disabled = !hasTrack || audioEngine.resolving;
  els.playerLikeBtn.disabled = !hasTrack;
  els.playerAddPlaylistBtn.disabled = !hasTrack;
  els.openCinemaBtn.disabled = !hasTrack;
  els.btnExpandCinema.disabled = !hasTrack;

  els.cinemaPlay.disabled = !hasTrack;
  els.cinemaPrev.disabled = !hasTrack;
  els.cinemaNext.disabled = !hasTrack;
  els.cinemaSeekSlider.disabled = !hasTrack || audioEngine.resolving;
  els.cinemaLikeBtn.disabled = !hasTrack;
  els.cinemaAddPlBtn.disabled = !hasTrack;

  setButtonIcon(els.btnPlay, playing ? "pause" : "play", 20);
  setButtonIcon(els.cinemaPlay, playing ? "pause" : "play", 26);
  const playLabel = playing ? "Jeda lagu" : busy ? "Memuat audio" : "Putar lagu";
  els.btnPlay.setAttribute("aria-label", playLabel);
  els.cinemaPlay.setAttribute("aria-label", playLabel);

  els.btnShuffle.setAttribute("aria-pressed", String(store.state.shuffle));
  els.cinemaShuffle.setAttribute("aria-pressed", String(store.state.shuffle));

  const repeatMode = store.state.repeat;
  const repeatActive = repeatMode !== "off";
  const repeatIcon = repeatMode === "one" ? "repeatOne" : "repeat";
  const repeatLabel =
    repeatMode === "one"
      ? "Mode ulang: satu lagu"
      : repeatMode === "all"
      ? "Mode ulang: semua antrean"
      : "Mode ulang: mati";
  els.btnRepeat.setAttribute("aria-pressed", String(repeatActive));
  els.btnRepeat.setAttribute("aria-label", repeatLabel);
  els.cinemaRepeat.setAttribute("aria-pressed", String(repeatActive));
  els.cinemaRepeat.setAttribute("aria-label", repeatLabel);
  setButtonIcon(els.btnRepeat, repeatIcon, 16);
  setButtonIcon(els.cinemaRepeat, repeatIcon, 18);

  if (track) {
    const art = safeArt(track.artwork);
    const resolving = audioEngine.resolving;
    const buffering = audioEngine.buffering && !playing;
    const statusArtist = resolving
      ? `Menyiapkan audio untuk ${track.artist}...`
      : buffering
      ? "Memuat audio..."
      : track.artist;
    els.playerArt.src = art;
    els.playerArt.alt = `Sampul ${track.title}`;
    els.playerTitle.textContent = track.title;
    els.playerArtist.textContent = statusArtist;

    els.cinemaArt.src = art;
    els.cinemaArt.alt = `Sampul ${track.title}`;
    els.cinemaBackdropImg.src = art;
    els.cinemaTitle.textContent = track.title;
    els.cinemaArtist.textContent = resolving
      ? "Menyiapkan audio..."
      : buffering
      ? "Memuat audio..."
      : track.artist;
    els.cinemaAlbumContext.textContent = formatCinemaContext(track);

    const liked = store.isLiked(track.id);
    els.playerLikeBtn.setAttribute("aria-pressed", String(liked));
    els.playerLikeBtn.setAttribute("aria-label", liked ? "Hapus dari Lagu Disukai" : "Sukai lagu ini");
    setButtonIcon(els.playerLikeBtn, liked ? "heartFill" : "heart", 18);
    els.cinemaLikeBtn.setAttribute("aria-pressed", String(liked));
    els.cinemaLikeBtn.setAttribute("aria-label", liked ? "Hapus dari Lagu Disukai" : "Sukai lagu ini");
    setButtonIcon(els.cinemaLikeBtn, liked ? "heartFill" : "heart", 18);
  } else {
    els.playerArt.src = FALLBACK_COVER;
    els.playerTitle.textContent = "Belum ada lagu diputar";
    els.playerArtist.textContent = "Pilih lagu dari Beranda, Cari, atau Chart Terbaru";
    els.cinemaArt.src = FALLBACK_COVER;
    els.cinemaBackdropImg.src = FALLBACK_COVER;
    els.cinemaTitle.textContent = "Belum ada lagu diputar";
    els.cinemaArtist.textContent = "";
    els.cinemaAlbumContext.textContent = "";
    els.cinemaLikeBtn.setAttribute("aria-pressed", "false");
    setButtonIcon(els.cinemaLikeBtn, "heart", 18);
  }

  els.cinemaVinylAssembly.classList.toggle("is-spinning", Boolean(playing && hasTrack));

  document.querySelectorAll(".track-row").forEach((row) => {
    const matches = Boolean(track && row.dataset.trackId === track.id);
    row.classList.toggle("is-playing", matches);
  });

  document.querySelectorAll(".hero-vinyl-assembly").forEach((assembly) => {
    const targetId = assembly.dataset.vinylTrackId;
    const active = playing && (!targetId || (track && track.id === targetId));
    assembly.classList.toggle("is-spinning", Boolean(active));
  });

  syncEqDspStatus();
  renderWaveforms();

  if (uiState.drawerOpen && uiState.activeDrawerTab === "eq") {
    if (playing) startVisualizerLoop();
    else {
      stopVisualizerLoop();
      drawDrawerEqFrame();
    }
  }

  if (
    els.cinemaDialog.open &&
    uiState.cinemaTab === "studio" &&
    (!isMobileCinemaLayout() || uiState.cinemaSheetOpen)
  ) {
    if (playing) startCinemaVisualizerLoop();
    else {
      stopCinemaVisualizerLoop();
      drawCinemaStudioFrame();
    }
  }
}

function syncVolumeControls() {
  const muted = audioEngine.muted || audioEngine.volume === 0;
  const val = String(muted ? 0 : audioEngine.volume);
  const label = muted ? "Aktifkan suara" : "Bisukan suara";
  const icon = muted ? "mute" : "volume";

  els.volumeSlider.value = val;
  els.btnMute.setAttribute("aria-pressed", String(muted));
  els.btnMute.setAttribute("aria-label", label);
  setButtonIcon(els.btnMute, icon, 18);

  els.cinemaVolumeSlider.value = val;
  els.cinemaMuteBtn.setAttribute("aria-pressed", String(muted));
  els.cinemaMuteBtn.setAttribute("aria-label", label);
  setButtonIcon(els.cinemaMuteBtn, icon, 18);
}

function syncTimeControls() {
  const cur = audioEngine.currentTime || 0;
  const dur = getEffectiveDuration();

  els.timeCurrent.textContent = formatDuration(cur);
  els.timeDuration.textContent = formatDuration(dur);
  els.cinemaTimeCurrent.textContent = formatDuration(cur);
  els.cinemaTimeDuration.textContent = formatDuration(dur);

  if (!uiState.isSeeking && dur > 0) {
    const pct = Math.min(100, (cur / dur) * 100);
    els.seekSlider.value = String(pct);
    els.cinemaSeekSlider.value = String(pct);
  }
  renderWaveforms();
  updateActiveLyric(cur * 1000);
}

function populateQueueContainer(container, queue) {
  container.replaceChildren();
  if (queue.length === 0) {
    container.appendChild(
      el("p", "muted-meta", "Antrean kosong. Putar lagu atau klik ikon antrean pada lagu mana pun.")
    );
    return;
  }

  queue.forEach((track, idx) => {
    const item = el("div", `queue-item${idx === audioEngine.currentIndex ? " is-current" : ""}`);

    const img = document.createElement("img");
    img.src = safeArt(track.artwork);
    img.alt = "";
    img.width = 36;
    img.height = 36;
    img.className = "track-cover";
    attachImgFallback(img);

    const meta = el("div", "track-main");
    const btn = el("button", "track-play-link", track.title);
    btn.type = "button";
    btn.addEventListener("click", () => audioEngine.playAt(idx));
    meta.append(btn, el("span", "track-sub", track.artist));

    const ctrls = el("div", "queue-item-controls");
    const up = el("button", "icon-btn icon-btn-sm");
    up.type = "button";
    up.disabled = idx === 0;
    up.setAttribute("aria-label", `Naikkan ${track.title} di antrean`);
    setButtonIcon(up, "up", 14);
    up.addEventListener("click", () => audioEngine.moveQueueItem(idx, -1));

    const down = el("button", "icon-btn icon-btn-sm");
    down.type = "button";
    down.disabled = idx === queue.length - 1;
    down.setAttribute("aria-label", `Turunkan ${track.title} di antrean`);
    setButtonIcon(down, "down", 14);
    down.addEventListener("click", () => audioEngine.moveQueueItem(idx, 1));

    const del = el("button", "icon-btn icon-btn-sm");
    del.type = "button";
    del.setAttribute("aria-label", `Hapus ${track.title} dari antrean`);
    setButtonIcon(del, "close", 14);
    del.addEventListener("click", () => audioEngine.removeFromQueue(idx));

    ctrls.append(up, down, del);
    item.append(img, meta, ctrls);
    container.appendChild(item);
  });
}

function renderQueuePanel() {
  const queue = audioEngine.queue;
  const label = `${queue.length} lagu di antrean`;
  els.queueCountLabel.textContent = label;
  els.clearQueueBtn.disabled = queue.length === 0;
  els.cinemaQueueCount.textContent = label;
  els.cinemaClearQueueBtn.disabled = queue.length === 0;

  populateQueueContainer(els.queueList, queue);
  populateQueueContainer(els.cinemaQueueList, queue);
}

function setLyricsMessage(text) {
  els.lyricsContent.replaceChildren(el("p", "muted-meta", text));
  els.cinemaLyricsList.replaceChildren(el("p", "cinema-muted", text));
}

async function loadLyricsForCurrentTrack() {
  const track = audioEngine.currentTrack;
  if (!track) {
    uiState.currentLyrics = null;
    uiState.lyricsTrackId = null;
    setLyricsMessage("Putar sebuah lagu untuk menampilkan lirik sinkron dari LRCLIB.");
    return;
  }
  if (uiState.lyricsTrackId === track.id) return;
  uiState.lyricsTrackId = track.id;
  uiState.activeLyricIndex = -1;

  if (uiState.lyricsAbort) uiState.lyricsAbort.abort();
  uiState.lyricsAbort = new AbortController();

  setLyricsMessage(`Mencari lirik "${track.title}"...`);

  try {
    const data = await api.getLyrics(
      track.artist,
      track.title,
      track.duration_sec,
      uiState.lyricsAbort.signal
    );
    uiState.currentLyrics = data;
    renderLyricsPanel(data);
  } catch (err) {
    if (err.name === "AbortError") return;
    setLyricsMessage("Lirik gagal dimuat. Periksa koneksi lalu coba putar ulang.");
  }
}

function renderLyricsPanel(data) {
  els.lyricsContent.replaceChildren();
  els.cinemaLyricsList.replaceChildren();

  if (!data || !data.found) {
    setLyricsMessage("Lirik belum tersedia di LRCLIB untuk lagu ini.");
    return;
  }

  if (data.synced && data.synced.length > 0) {
    els.lyricsContent.appendChild(
      el("p", "muted-meta", "Klik baris lirik untuk melompat ke bagian lagu tersebut.")
    );
    els.cinemaLyricsList.appendChild(
      el("p", "cinema-muted", "Klik baris lirik untuk melompat ke momen lagu tersebut.")
    );
    data.synced.forEach((line, idx) => {
      const seekLine = () => {
        audioEngine.seek(line.time_ms / 1000);
        if (audioEngine.isPaused) audioEngine.play();
      };

      const drawerBtn = el("button", "lyric-line-btn", line.text);
      drawerBtn.type = "button";
      drawerBtn.dataset.lyricIndex = String(idx);
      drawerBtn.addEventListener("click", seekLine);
      els.lyricsContent.appendChild(drawerBtn);

      const cinemaBtn = el("button", "cinema-lyric-btn", line.text);
      cinemaBtn.type = "button";
      cinemaBtn.dataset.lyricIndex = String(idx);
      cinemaBtn.addEventListener("click", seekLine);
      els.cinemaLyricsList.appendChild(cinemaBtn);
    });
    return;
  }

  if (data.plain) {
    els.lyricsContent.appendChild(el("p", "plain-lyrics", data.plain));
    els.cinemaLyricsList.appendChild(el("p", "plain-lyrics", data.plain));
  }
}

function updateActiveLyric(currentMs) {
  const data = uiState.currentLyrics;
  if (!data || !data.synced || data.synced.length === 0) return;
  let active = -1;
  for (let i = 0; i < data.synced.length; i += 1) {
    if (currentMs >= data.synced[i].time_ms) active = i;
    else break;
  }
  if (active === uiState.activeLyricIndex) return;
  uiState.activeLyricIndex = active;

  const scrollBehavior = prefersReducedMotion() ? "auto" : "smooth";

  els.lyricsContent.querySelectorAll(".lyric-line-btn").forEach((btn) => {
    const idx = Number(btn.dataset.lyricIndex);
    const isNow = idx === active;
    btn.classList.toggle("is-active", isNow);
    if (isNow && uiState.drawerOpen && uiState.activeDrawerTab === "lyrics") {
      btn.scrollIntoView({ block: "nearest", behavior: scrollBehavior });
    }
  });

  els.cinemaLyricsList.querySelectorAll(".cinema-lyric-btn").forEach((btn) => {
    const idx = Number(btn.dataset.lyricIndex);
    const isNow = idx === active;
    btn.classList.toggle("is-active", isNow);
    if (isNow && els.cinemaDialog.open && uiState.cinemaTab === "lyrics") {
      btn.scrollIntoView({ block: "center", behavior: scrollBehavior });
    }
  });
}

function populateEqControls(presetsEl, slidersEl, idPrefix) {
  presetsEl.replaceChildren();
  for (const name of Object.keys(EQ_PRESETS)) {
    const btn = el("button", "eq-preset-btn", name);
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(store.state.eqPreset === name));
    btn.addEventListener("click", () => {
      audioEngine.applyEqPreset(name);
      syncEqSliderValues();
      announce(`Preset equalizer ${name} aktif`);
    });
    presetsEl.appendChild(btn);
  }

  slidersEl.replaceChildren();
  EQ_BANDS.forEach((band, idx) => {
    const row = el("div", "eq-band-row");
    const id = `${idPrefix}-${idx}`;
    const label = el("label", "eq-band-label", band.label);
    label.htmlFor = id;

    const slider = document.createElement("input");
    slider.type = "range";
    slider.id = id;
    slider.className = "range-slider";
    slider.min = "-12";
    slider.max = "12";
    slider.step = "0.5";
    slider.value = String(store.state.eqGains[idx] || 0);

    const val = el("span", "eq-band-val", formatDb(store.state.eqGains[idx] || 0));
    slider.addEventListener("input", () => {
      const num = Number(slider.value);
      audioEngine.applyEqBand(idx, num);
      syncEqSliderValues();
    });

    row.append(label, slider, val);
    slidersEl.appendChild(row);
  });
}

function syncEqDspStatus() {
  const info = audioEngine.eqDspStatus;
  if (els.eqDspStatus) els.eqDspStatus.textContent = info.text;
  if (els.eqDirectBtn) els.eqDirectBtn.hidden = !info.canSwitchDirect;
  if (els.cinemaEqStatus) els.cinemaEqStatus.textContent = info.text;
  if (els.cinemaEqDirectBtn) els.cinemaEqDirectBtn.hidden = !info.canSwitchDirect;
}

function syncEqSliderValues() {
  [els.eqPresets, els.cinemaEqPresets].forEach((presetsEl) => {
    presetsEl.querySelectorAll(".eq-preset-btn").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.textContent === store.state.eqPreset));
    });
  });

  [els.eqSliders, els.cinemaEqSliders].forEach((slidersEl) => {
    const rows = slidersEl.querySelectorAll(".eq-band-row");
    rows.forEach((row, idx) => {
      const num = store.state.eqGains[idx] || 0;
      const input = row.querySelector("input");
      const val = row.querySelector(".eq-band-val");
      if (input && Number(input.value) !== num) input.value = String(num);
      if (val) val.textContent = formatDb(num);
    });
  });
  syncEqDspStatus();
}

function renderEqPanel() {
  populateEqControls(els.eqPresets, els.eqSliders, "eq-band");
  populateEqControls(els.cinemaEqPresets, els.cinemaEqSliders, "cinema-eq-band");
  syncEqDspStatus();
}

function formatDb(num) {
  const sign = num > 0 ? "+" : "";
  return `${sign}${Number(num).toFixed(1)} dB`;
}

const drawerEqBins = new Uint8Array(64);
const drawerEqPeaks = new Float32Array(24);

function stopVisualizerLoop() {
  if (uiState.eqRaf) {
    cancelAnimationFrame(uiState.eqRaf);
    uiState.eqRaf = 0;
  }
}

function drawDrawerEqFrame() {
  const canvas = els.eqCanvas;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = rect.width > 20 ? rect.width : 300;
  const cssH = rect.height > 20 ? rect.height : 82;
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const style = getComputedStyle(document.documentElement);
  const bg = style.getPropertyValue("--bg").trim() || "#131110";
  const accent = style.getPropertyValue("--accent").trim() || "#E86A44";
  const accentTop = style.getPropertyValue("--accent-text").trim() || "#FF9B7D";
  const muted = style.getPropertyValue("--border-ctrl").trim() || "#4F4640";

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cssW, cssH);

  const count = 24;
  const active = audioEngine.getFrequencyData(drawerEqBins);
  const gap = 4;
  const barW = Math.max(3, (cssW - gap * (count + 1)) / count);
  const gains = store.state.eqGains || [0, 0, 0, 0, 0];

  for (let i = 0; i < count; i += 1) {
    const bandIdx = Math.min(4, Math.floor((i / count) * 5));
    const idleLevel = Math.max(0.08, Math.min(0.85, 0.28 + (gains[bandIdx] || 0) / 28));
    const level = active ? drawerEqBins[i] / 255 : idleLevel;
    const barH = Math.max(4, level * (cssH - 16));
    drawerEqPeaks[i] = active ? Math.max(barH, drawerEqPeaks[i] - 0.9) : barH;
    const x = gap + i * (barW + gap);
    const y = cssH - barH - 4;

    if (active) {
      const grad = ctx.createLinearGradient(x, y, x, cssH - 4);
      grad.addColorStop(0, accentTop);
      grad.addColorStop(1, accent);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = muted;
    }
    drawRoundedBar(ctx, x, y, barW, barH, Math.min(2.5, barW / 2));

    if (active) {
      ctx.fillStyle = accentTop;
      drawRoundedBar(ctx, x, Math.max(2, cssH - drawerEqPeaks[i] - 7), barW, 2.5, 1);
    }
  }
  ctx.restore();
}

function startVisualizerLoop() {
  stopVisualizerLoop();
  drawDrawerEqFrame();
  if (prefersReducedMotion()) return;

  const tick = () => {
    if (!uiState.drawerOpen || uiState.activeDrawerTab !== "eq" || !audioEngine.isPlaying) {
      uiState.eqRaf = 0;
      return;
    }
    drawDrawerEqFrame();
    uiState.eqRaf = requestAnimationFrame(tick);
  };

  if (uiState.drawerOpen && uiState.activeDrawerTab === "eq" && audioEngine.isPlaying) {
    uiState.eqRaf = requestAnimationFrame(tick);
  }
}

const cinemaFreqBins = new Uint8Array(64);
const cinemaTimeBins = new Uint8Array(128);
const cinemaPeaks = new Float32Array(32);

function stopCinemaVisualizerLoop() {
  if (uiState.cinemaRaf) {
    cancelAnimationFrame(uiState.cinemaRaf);
    uiState.cinemaRaf = 0;
  }
}

function drawCinemaStudioFrame() {
  const canvas = els.cinemaVisualizer;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = rect.width > 20 ? rect.width : canvas.width;
  const cssH = rect.height > 20 ? rect.height : canvas.height;
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const style = getComputedStyle(document.documentElement);
  const bg = style.getPropertyValue("--bg").trim() || "#131110";
  const accent = style.getPropertyValue("--accent").trim() || "#E86A44";
  const accentTop = style.getPropertyValue("--accent-text").trim() || "#FF9B7D";
  const muted = style.getPropertyValue("--border-ctrl").trim() || "#4F4640";
  const isLight = store.state.theme === "light";

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cssW, cssH);

  const mode = uiState.vizMode;

  if (mode === "bars") {
    const active = audioEngine.getFrequencyData(cinemaFreqBins);
    const count = 32;
    const gap = 4;
    const barW = Math.max(3, (cssW - gap * (count + 1)) / count);
    const floorY = cssH - 18;

    const gains = store.state.eqGains || [0, 0, 0, 0, 0];
    for (let i = 0; i < count; i += 1) {
      const bandIdx = Math.min(4, Math.floor((i / count) * 5));
      const idleLevel = Math.max(0.08, Math.min(0.86, 0.3 + (gains[bandIdx] || 0) / 26));
      const level = active ? cinemaFreqBins[i] / 255 : idleLevel;
      const barH = Math.max(5, level * (floorY - 14));
      cinemaPeaks[i] = active ? Math.max(barH, cinemaPeaks[i] - 1.1) : barH;
      const x = gap + i * (barW + gap);
      const y = floorY - barH;

      const grad = ctx.createLinearGradient(x, y, x, floorY);
      grad.addColorStop(0, active ? accentTop : muted);
      grad.addColorStop(1, active ? accent : muted);
      ctx.fillStyle = grad;
      drawRoundedBar(ctx, x, y, barW, barH, Math.min(3, barW / 2));

      ctx.globalAlpha = 0.22;
      ctx.fillStyle = active ? accent : muted;
      drawRoundedBar(ctx, x, floorY + 2, barW, Math.min(12, barH * 0.22), 2);
      ctx.globalAlpha = 1;

      if (active) {
        ctx.fillStyle = accentTop;
        drawRoundedBar(ctx, x, Math.max(4, floorY - cinemaPeaks[i] - 5), barW, 2.5, 1);
      }
    }
  } else if (mode === "wave") {
    const active = audioEngine.getTimeDomainData(cinemaTimeBins);
    const midY = cssH / 2;
    ctx.strokeStyle = isLight ? "rgba(26, 23, 21, 0.12)" : "rgba(245, 240, 235, 0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(cssW, midY);
    ctx.stroke();

    const samples = 64;
    const step = cssW / (samples - 1);
    ctx.beginPath();
    for (let i = 0; i < samples; i += 1) {
      const x = i * step;
      let norm = 0;
      if (active) {
        const raw = cinemaTimeBins[Math.floor((i / samples) * cinemaTimeBins.length)];
        norm = (raw - 128) / 128;
      } else {
        norm = Math.sin((i / samples) * Math.PI * 4) * 0.18 * Math.sin((i / samples) * Math.PI);
      }
      const y = midY + norm * (cssH * 0.4);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    const grad = ctx.createLinearGradient(0, 0, cssW, 0);
    grad.addColorStop(0, accent);
    grad.addColorStop(0.5, accentTop);
    grad.addColorStop(1, accent);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.lineTo(cssW, midY);
    ctx.lineTo(0, midY);
    ctx.closePath();
    ctx.fillStyle = isLight ? "rgba(196, 67, 29, 0.14)" : "rgba(232, 106, 68, 0.18)";
    ctx.fill();
  } else {
    const active = audioEngine.getFrequencyData(cinemaFreqBins);
    const cx = cssW / 2;
    const cy = cssH / 2;
    const baseR = Math.min(cssW, cssH) * 0.24;
    const maxLen = Math.min(cssW, cssH) * 0.22;
    const spokes = 36;

    ctx.beginPath();
    ctx.arc(cx, cy, baseR - 4, 0, Math.PI * 2);
    ctx.strokeStyle = isLight ? "rgba(26, 23, 21, 0.18)" : "rgba(245, 240, 235, 0.2)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();

    for (let i = 0; i < spokes; i += 1) {
      const angle = (i / spokes) * Math.PI * 2 - Math.PI / 2;
      const level = active
        ? cinemaFreqBins[i % 48] / 255
        : 0.18 + 0.12 * Math.cos(i * 0.7);
      const len = Math.max(4, level * maxLen);
      const x1 = cx + Math.cos(angle) * baseR;
      const y1 = cy + Math.sin(angle) * baseR;
      const x2 = cx + Math.cos(angle) * (baseR + len);
      const y2 = cy + Math.sin(angle) * (baseR + len);

      ctx.strokeStyle = i % 2 === 0 ? accentTop : accent;
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function startCinemaVisualizerLoop() {
  stopCinemaVisualizerLoop();
  drawCinemaStudioFrame();
  if (prefersReducedMotion()) return;

  const tick = () => {
    if (!els.cinemaDialog.open || uiState.cinemaTab !== "studio" || !audioEngine.isPlaying) {
      uiState.cinemaRaf = 0;
      return;
    }
    drawCinemaStudioFrame();
    uiState.cinemaRaf = requestAnimationFrame(tick);
  };

  if (els.cinemaDialog.open && uiState.cinemaTab === "studio" && audioEngine.isPlaying) {
    uiState.cinemaRaf = requestAnimationFrame(tick);
  }
}

function openCreatePlaylistDialog() {
  els.playlistNameInput.value = "";
  els.playlistNameError.hidden = true;
  els.playlistNameError.textContent = "";
  els.playlistNameInput.removeAttribute("aria-invalid");
  els.createPlaylistDialog.showModal();
  els.playlistNameInput.focus();
}

function openAddToPlaylistDialog(track) {
  uiState.pendingTrackForPlaylist = track;
  els.addToPlaylistTrackLabel.textContent = `${track.title} · ${track.artist}`;
  renderAddToPlaylistOptions();
  els.addToPlaylistDialog.showModal();
}

function renderAddToPlaylistOptions() {
  els.addToPlaylistList.replaceChildren();
  const track = uiState.pendingTrackForPlaylist;
  if (!track) return;

  if (store.state.playlists.length === 0) {
    els.addToPlaylistList.appendChild(
      el("p", "muted-meta", "Anda belum memiliki playlist. Buat playlist baru terlebih dahulu.")
    );
    return;
  }

  for (const pl of store.state.playlists) {
    const exists = pl.tracks.some((t) => t.id === track.id);
    const btn = el("button", "dialog-list-btn");
    btn.type = "button";
    btn.append(
      el("span", "", pl.name),
      el("span", "muted-meta", exists ? "Sudah ada" : `${pl.tracks.length} lagu`)
    );
    btn.disabled = exists;
    btn.addEventListener("click", () => {
      store.addTrackToPlaylist(pl.id, track);
      announce(`${track.title} ditambahkan ke ${pl.name}`);
      renderSidebarPlaylists();
      els.addToPlaylistDialog.close();
      if (uiState.route.name === "playlist" && uiState.route.id === pl.id) {
        renderCurrentRoute();
      }
    });
    els.addToPlaylistList.appendChild(btn);
  }
}

function wireTablistKeys(tablist) {
  tablist.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const tabs = [...tablist.querySelectorAll('[role="tab"]')];
    const current = tabs.indexOf(document.activeElement);
    if (current < 0) return;
    e.preventDefault();
    const nextIdx =
      e.key === "ArrowRight"
        ? (current + 1) % tabs.length
        : (current - 1 + tabs.length) % tabs.length;
    tabs[nextIdx].focus();
    tabs[nextIdx].click();
  });
}

function getUserInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "OC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getAppPlatformText() {
  const isCapacitor = Boolean(window.Capacitor && window.Capacitor.isNativePlatform?.());
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.navigator?.standalone === true;
  if (audioEngine.hasNativeAudio) return "iOS Native Audio · Auto-Update Aktif";
  if (isCapacitor) return "iOS App · Auto-Update Aktif";
  if (isStandalone) return "PWA App · Auto-Update Aktif";
  return "Web App · Auto-Update Aktif";
}

let activeAuthMode = "login";

function setAuthMode(mode, immediate = false) {
  activeAuthMode = mode === "register" ? "register" : "login";
  const isRegister = activeAuthMode === "register";
  els.authTabLogin.setAttribute("aria-selected", String(!isRegister));
  els.authTabLogin.tabIndex = isRegister ? -1 : 0;
  els.authTabRegister.setAttribute("aria-selected", String(isRegister));
  els.authTabRegister.tabIndex = isRegister ? 0 : -1;
  els.authNameGroup.hidden = !isRegister;
  els.authNameInput.required = isRegister;
  els.authPasswordInput.setAttribute(
    "autocomplete",
    isRegister ? "new-password" : "current-password"
  );
  els.authSubmitBtn.textContent = isRegister ? "Buat Akun Ocify" : "Masuk ke Ocify";
  els.authError.hidden = true;
  requestAnimationFrame(() => {
    syncSegmentedIndicator(els.authTabs, els.authTabIndicator, immediate);
  });
}

function syncAccountUI() {
  const user = store.getUser();
  if (els.appVersionPill) els.appVersionPill.textContent = APP_VERSION;
  if (els.appPlatformLabel) els.appPlatformLabel.textContent = getAppPlatformText();

  if (user) {
    const initials = getUserInitials(user.name);
    els.accountBtn.classList.add("is-logged-in");
    els.accountBtn.setAttribute("aria-label", `Buka halaman profil ${user.name}`);
    els.accountBtn.title = `Profil ${user.name}`;
    if (user.avatar) {
      const img = document.createElement("img");
      img.src = user.avatar;
      img.alt = "";
      img.className = "account-btn-avatar-img";
      els.accountBtnAvatar.replaceChildren(img);
    } else {
      els.accountBtnAvatar.textContent = initials;
    }
    els.accountBtnLabel.textContent = user.name;
  } else {
    els.accountBtn.classList.remove("is-logged-in");
    els.accountBtn.setAttribute("aria-label", "Masuk atau daftar akun Ocify");
    els.accountBtn.title = "Masuk / Daftar";
    els.accountBtnAvatar.replaceChildren(createIcon("user", 17));
    els.accountBtnLabel.textContent = "Masuk";
  }
}

function openAccountDialog(preferredMode = "login") {
  if (uiState.drawerOpen) setDrawerState(false);
  setMobileNavMinimized(false);
  if (store.getUser()) {
    if (els.accountDialog.open) els.accountDialog.close();
    window.location.hash = "#profil";
    return;
  }
  els.authError.hidden = true;
  syncAccountUI();
  setAuthMode(preferredMode, true);
  if (!els.accountDialog.open) {
    els.accountDialog.showModal();
  }
  requestAnimationFrame(() => {
    syncSegmentedIndicator(els.authTabs, els.authTabIndicator, true);
    els.authEmailInput.focus();
  });
}

function bindGlobalEvents() {
  els.sidebarToggle.addEventListener("click", () => {
    store.setSidebarCollapsed(!store.state.sidebarCollapsed);
    applySidebarState();
  });

  const handleThemeToggle = () => {
    const next = store.state.theme === "dark" ? "light" : "dark";
    store.setTheme(next);
    applyTheme();
    announce(next === "light" ? "Tema terang aktif" : "Tema gelap aktif");
  };
  els.themeToggle.addEventListener("click", handleThemeToggle);
  els.mobileThemeBtn.addEventListener("click", handleThemeToggle);
  els.cinemaThemeBtn.addEventListener("click", handleThemeToggle);

  els.sidebarNewPlaylist.addEventListener("click", () => openCreatePlaylistDialog());

  els.topbarSearchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = els.topbarSearchInput.value.trim();
    if (!q) {
      window.location.hash = "#cari";
      return;
    }
    window.location.hash = `#cari?q=${encodeURIComponent(q)}&scope=${encodeURIComponent(uiState.searchScope)}`;
  });

  els.toggleDrawerBtn.addEventListener("click", () => {
    setDrawerState(!uiState.drawerOpen);
  });
  els.closeDrawerBtn.addEventListener("click", () => setDrawerState(false));

  const drawerTablist = utilityDrawer.querySelector('[role="tablist"]');
  wireTablistKeys(drawerTablist);
  document.getElementById("tab-lyrics").addEventListener("click", () => setDrawerState(true, "lyrics"));
  document.getElementById("tab-queue").addEventListener("click", () => setDrawerState(true, "queue"));
  document.getElementById("tab-eq").addEventListener("click", () => setDrawerState(true, "eq"));

  const cinemaTablist = els.cinemaDialog.querySelector('[role="tablist"]');
  wireTablistKeys(cinemaTablist);
  document.getElementById("cinema-tab-lyrics").addEventListener("click", () => setCinemaTab("lyrics"));
  document.getElementById("cinema-tab-queue").addEventListener("click", () => setCinemaTab("queue"));
  document.getElementById("cinema-tab-studio").addEventListener("click", () => setCinemaTab("studio"));

  document.querySelectorAll("[data-viz-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.getAttribute("data-viz-mode");
      if (mode) setVizMode(mode);
    });
  });

  const toggleDrawerTab = (tabName) => () => {
    const shouldClose = uiState.drawerOpen && uiState.activeDrawerTab === tabName;
    setDrawerState(!shouldClose, tabName);
  };
  els.btnOpenLyrics.addEventListener("click", toggleDrawerTab("lyrics"));
  els.btnOpenQueue.addEventListener("click", toggleDrawerTab("queue"));
  els.btnOpenEq.addEventListener("click", toggleDrawerTab("eq"));

  const handleClearQueue = () => {
    audioEngine.clearQueue();
    announce("Antrean dikosongkan");
  };
  els.clearQueueBtn.addEventListener("click", handleClearQueue);
  els.cinemaClearQueueBtn.addEventListener("click", handleClearQueue);

  const handleEqReset = () => {
    audioEngine.applyEqPreset("Datar");
    syncEqSliderValues();
    announce("Equalizer dikembalikan ke Datar");
  };
  els.eqResetBtn.addEventListener("click", handleEqReset);
  els.cinemaEqResetBtn.addEventListener("click", handleEqReset);

  const handleDirectEqSwitch = () => {
    if (audioEngine.switchToDirectEqAudio()) {
      syncEqDspStatus();
      announce("Beralih ke audio langsung, Equalizer DSP 5-Band kini aktif");
    }
  };
  els.eqDirectBtn.addEventListener("click", handleDirectEqSwitch);
  els.cinemaEqDirectBtn.addEventListener("click", handleDirectEqSwitch);

  els.btnPlay.addEventListener("click", () => audioEngine.togglePlay());
  els.btnNext.addEventListener("click", () => audioEngine.next());
  els.btnPrev.addEventListener("click", () => audioEngine.prev());
  els.cinemaPlay.addEventListener("click", () => audioEngine.togglePlay());
  els.cinemaNext.addEventListener("click", () => audioEngine.next());
  els.cinemaPrev.addEventListener("click", () => audioEngine.prev());

  const handleShuffle = () => {
    store.setShuffle(!store.state.shuffle);
    audioEngine.syncNativeQueue();
    syncPlayerControls();
    announce(store.state.shuffle ? "Acak antrean aktif" : "Acak antrean mati");
  };
  els.btnShuffle.addEventListener("click", handleShuffle);
  els.cinemaShuffle.addEventListener("click", handleShuffle);

  const handleRepeat = () => {
    const order = ["off", "all", "one"];
    const next = order[(order.indexOf(store.state.repeat) + 1) % order.length];
    store.setRepeat(next);
    audioEngine.syncNativeQueue();
    syncPlayerControls();
    announce(els.btnRepeat.getAttribute("aria-label"));
  };
  els.btnRepeat.addEventListener("click", handleRepeat);
  els.cinemaRepeat.addEventListener("click", handleRepeat);

  const handleCurrentLike = () => {
    const track = audioEngine.currentTrack;
    if (!track) return;
    const liked = store.toggleLike(track);
    syncPlayerControls();
    announce(liked ? `${track.title} disimpan ke Lagu Disukai` : `${track.title} dihapus dari Lagu Disukai`);
    if (uiState.route.name === "library") renderCurrentRoute();
  };
  els.playerLikeBtn.addEventListener("click", handleCurrentLike);
  els.cinemaLikeBtn.addEventListener("click", handleCurrentLike);

  const handleAddCurrentToPlaylist = () => {
    if (audioEngine.currentTrack) openAddToPlaylistDialog(audioEngine.currentTrack);
  };
  els.playerAddPlaylistBtn.addEventListener("click", handleAddCurrentToPlaylist);
  els.cinemaAddPlBtn.addEventListener("click", handleAddCurrentToPlaylist);

  const wireSeek = (slider) => {
    slider.addEventListener("pointerdown", () => {
      uiState.isSeeking = true;
    });
    slider.addEventListener("pointerup", () => {
      uiState.isSeeking = false;
    });
    slider.addEventListener("input", () => {
      const dur = audioEngine.duration;
      if (Number.isFinite(dur) && dur > 0) {
        audioEngine.seek((Number(slider.value) / 100) * dur);
      }
    });
  };
  wireSeek(els.seekSlider);
  wireSeek(els.cinemaSeekSlider);
  wireWaveformHover(els.dockWaveformWrap, els.dockSeekTooltip, false);
  wireWaveformHover(els.cinemaWaveformWrap, els.cinemaSeekTooltip, true);

  els.btnMute.addEventListener("click", () => audioEngine.toggleMute());
  els.cinemaMuteBtn.addEventListener("click", () => audioEngine.toggleMute());
  els.volumeSlider.addEventListener("input", () => {
    audioEngine.setVolume(Number(els.volumeSlider.value));
  });
  els.cinemaVolumeSlider.addEventListener("input", () => {
    audioEngine.setVolume(Number(els.cinemaVolumeSlider.value));
  });

  els.openCinemaBtn.addEventListener("click", () => openCinemaStage());
  els.btnExpandCinema.addEventListener("click", () => openCinemaStage());
  const playerMeta = playerBar.querySelector(".player-meta");
  if (playerMeta) {
    playerMeta.addEventListener("click", () => {
      if (isMobileNavViewport() && audioEngine.currentTrack) {
        openCinemaStage();
      }
    });
  }

  const mobileTabPill = document.getElementById("mobile-tab-pill");
  const mobileIndicator = document.getElementById("mobile-nav-indicator");
  if (mobileTabPill) {
    let scrubPointerId = null;
    let scrubStartX = 0;
    let scrubActive = false;
    let scrubSuppressClick = false;
    let scrubTargetLink = null;
    let scrubMetrics = null;
    let scrubPendingX = 0;
    let scrubRaf = 0;

    const flushScrubTransform = () => {
      scrubRaf = 0;
      if (!scrubActive || !mobileIndicator) return;
      mobileIndicator.style.setProperty("--ind-x", `${scrubPendingX.toFixed(1)}px`);
      mobileIndicator.dataset.indX = String(scrubPendingX);
    };

    const clearScrubState = () => {
      scrubPointerId = null;
      scrubActive = false;
      scrubTargetLink = null;
      scrubMetrics = null;
      if (scrubRaf) {
        cancelAnimationFrame(scrubRaf);
        scrubRaf = 0;
      }
      if (mobileIndicator) mobileIndicator.classList.remove("is-scrubbing");
      mobileTabPill.querySelectorAll(".mobile-nav-item").forEach((item) => {
        item.classList.remove("is-scrub-target");
      });
    };

    mobileTabPill.addEventListener(
      "click",
      (e) => {
        if (scrubSuppressClick) {
          e.preventDefault();
          e.stopPropagation();
          scrubSuppressClick = false;
          return;
        }
        if (document.body.classList.contains("mobile-nav-minimized")) {
          e.preventDefault();
          setMobileNavMinimized(false);
        }
      },
      true
    );

    mobileTabPill.addEventListener("pointerdown", (e) => {
      if (
        !isMobileNavViewport() ||
        document.body.classList.contains("mobile-nav-minimized") ||
        (e.pointerType === "mouse" && e.button !== 0)
      ) {
        return;
      }
      scrubPointerId = e.pointerId;
      scrubStartX = e.clientX;
      scrubActive = false;
      scrubTargetLink = null;

      // Measure once on pointerdown so pointermove never triggers synchronous layout reflow on iOS.
      const pillRect = mobileTabPill.getBoundingClientRect();
      const items = Array.from(mobileTabPill.querySelectorAll(".mobile-nav-item")).map((node) => ({
        node,
        left: node.offsetLeft,
        width: node.offsetWidth,
        center: node.offsetLeft + node.offsetWidth / 2,
      }));
      const avgW = items[0]?.width || Math.max(60, (pillRect.width - 12) / Math.max(1, items.length));
      scrubMetrics = {
        pillLeft: pillRect.left,
        pillWidth: pillRect.width,
        avgW,
        minX: 6,
        maxX: Math.max(6, pillRect.width - avgW - 6),
        items,
      };
    });

    mobileTabPill.addEventListener("pointermove", (e) => {
      if (
        scrubPointerId === null ||
        e.pointerId !== scrubPointerId ||
        !mobileIndicator ||
        !scrubMetrics
      ) {
        return;
      }
      if (!scrubActive && Math.abs(e.clientX - scrubStartX) > 6) {
        scrubActive = true;
        try {
          mobileTabPill.setPointerCapture(e.pointerId);
        } catch {
          // Ignore pointer capture rejection on synthetic events.
        }
        mobileIndicator.style.setProperty("--ind-w", `${scrubMetrics.avgW.toFixed(1)}px`);
        mobileIndicator.classList.add("is-ready", "is-scrubbing");
      }
      if (!scrubActive) return;

      const relX = e.clientX - scrubMetrics.pillLeft;
      const rawX = relX - scrubMetrics.avgW / 2;
      scrubPendingX = Math.min(scrubMetrics.maxX, Math.max(scrubMetrics.minX, rawX));
      if (!scrubRaf) {
        scrubRaf = requestAnimationFrame(flushScrubTransform);
      }

      let nearest = scrubMetrics.items[0];
      let bestDist = Infinity;
      for (const entry of scrubMetrics.items) {
        const dist = Math.abs(relX - entry.center);
        if (dist < bestDist) {
          bestDist = dist;
          nearest = entry;
        }
      }
      if (nearest && scrubTargetLink !== nearest.node) {
        scrubTargetLink = nearest.node;
        for (const entry of scrubMetrics.items) {
          entry.node.classList.toggle("is-scrub-target", entry.node === nearest.node);
        }
      }
    });

    const finishScrub = (e) => {
      if (scrubPointerId === null || e.pointerId !== scrubPointerId) return;
      const wasScrubbing = scrubActive;
      const targetHref = scrubTargetLink?.getAttribute("href") || "";
      clearScrubState();
      if (wasScrubbing) {
        scrubSuppressClick = true;
        window.setTimeout(() => {
          scrubSuppressClick = false;
        }, 80);
        if (targetHref && window.location.hash !== targetHref) {
          window.location.hash = targetHref;
        } else {
          syncMobileNavIndicator(false);
        }
      }
    };

    mobileTabPill.addEventListener("pointerup", finishScrub);
    mobileTabPill.addEventListener("pointercancel", finishScrub);
  }

  const mobileSearchOrb = document.getElementById("mobile-search-orb");
  if (mobileSearchOrb) {
    mobileSearchOrb.addEventListener("click", () => {
      setMobileNavMinimized(false);
      requestAnimationFrame(() => {
        if (isMobileNavViewport() && !els.topbarSearchInput.value.trim()) {
          window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
          els.topbarSearchInput.focus();
        }
      });
    });
  }

  let lastScrollY = window.scrollY;
  let scrollTicking = false;
  window.addEventListener(
    "scroll",
    () => {
      if (!isMobileNavViewport() || scrollTicking) return;
      scrollTicking = true;
      requestAnimationFrame(() => {
        scrollTicking = false;
        const y = window.scrollY;
        const maxScroll = Math.max(
          0,
          document.documentElement.scrollHeight - window.innerHeight
        );
        // Ignore iOS rubber-band overscroll bounce at the top/bottom edges.
        if (y < 0 || (maxScroll > 0 && y > maxScroll)) return;
        const delta = y - lastScrollY;
        if (y <= 44) {
          setMobileNavMinimized(false);
          lastScrollY = y;
        } else if (delta > 34 && y > 110) {
          setMobileNavMinimized(true);
          lastScrollY = y;
        } else if (delta < -22) {
          setMobileNavMinimized(false);
          lastScrollY = y;
        }
      });
    },
    { passive: true }
  );

  // Prevent iOS Safari / WKWebView pinch-zoom gestures so the app stays locked 1:1 native scale.
  const preventGesture = (e) => e.preventDefault();
  document.addEventListener("gesturestart", preventGesture, { passive: false });
  document.addEventListener("gesturechange", preventGesture, { passive: false });

  els.accountBtn.addEventListener("click", () => {
    if (store.getUser()) {
      window.location.hash = "#profil";
    } else {
      openAccountDialog("login");
    }
  });
  wireTablistKeys(els.authTabs);
  els.authTabLogin.addEventListener("click", () => setAuthMode("login"));
  els.authTabRegister.addEventListener("click", () => setAuthMode("register"));

  els.authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitLabel = els.authSubmitBtn.textContent;
    els.authSubmitBtn.disabled = true;
    els.authSubmitBtn.textContent =
      activeAuthMode === "register" ? "Membuat akun..." : "Memeriksa akun...";
    els.authError.hidden = true;

    const payload = {
      name: els.authNameInput.value,
      email: els.authEmailInput.value,
      password: els.authPasswordInput.value,
    };
    const res =
      activeAuthMode === "register"
        ? await store.registerAccount(payload)
        : await store.loginAccount(payload);

    els.authSubmitBtn.disabled = false;
    els.authSubmitBtn.textContent = submitLabel;

    if (!res.ok) {
      els.authError.textContent = res.error;
      els.authError.hidden = false;
      return;
    }
    els.authError.hidden = true;
    els.authForm.reset();
    if (els.accountDialog.open) els.accountDialog.close();
    applyTheme();
    renderSidebarPlaylists();
    syncAccountUI();
    announce(`Berhasil masuk sebagai ${res.user.name}`);
    if (window.location.hash === "#profil") {
      renderCurrentRoute();
    } else {
      window.location.hash = "#profil";
    }
  });
  els.cinemaMobileQueueBtn.addEventListener("click", () => setCinemaSheetOpen(true, "queue"));
  els.cinemaMobileLyricsBtn.addEventListener("click", () => setCinemaSheetOpen(true, "lyrics"));
  els.cinemaMobileStudioBtn.addEventListener("click", () => setCinemaSheetOpen(true, "studio"));
  els.cinemaSheetBackdrop.addEventListener("click", () => setCinemaSheetOpen(false));
  els.cinemaSheetCloseBtn.addEventListener("click", () => setCinemaSheetOpen(false));
  els.cinemaDialog.addEventListener("cancel", (e) => {
    if (uiState.cinemaSheetOpen && isMobileCinemaLayout()) {
      e.preventDefault();
      setCinemaSheetOpen(false);
    }
  });
  els.cinemaDialog.addEventListener("close", () => {
    setCinemaSheetOpen(false);
    stopCinemaVisualizerLoop();
  });

  document.querySelectorAll("[data-close-dialog]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-close-dialog");
      const dialog = id ? document.getElementById(id) : null;
      if (dialog && dialog.open) dialog.close();
    });
  });

  els.quickNewPlaylistBtn.addEventListener("click", () => {
    els.addToPlaylistDialog.close();
    openCreatePlaylistDialog();
  });

  els.createPlaylistForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = els.playlistNameInput.value.trim();
    if (!name) {
      els.playlistNameInput.setAttribute("aria-invalid", "true");
      els.playlistNameError.textContent = "Nama playlist tidak boleh kosong.";
      els.playlistNameError.hidden = false;
      els.playlistNameInput.focus();
      return;
    }
    const created = store.createPlaylist(name);
    if (created && uiState.pendingTrackForPlaylist) {
      store.addTrackToPlaylist(created.id, uiState.pendingTrackForPlaylist);
      uiState.pendingTrackForPlaylist = null;
    }
    els.createPlaylistDialog.close();
    renderSidebarPlaylists();
    announce(`Playlist ${name} berhasil dibuat`);
    if (uiState.route.name === "library") {
      renderCurrentRoute();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && uiState.drawerOpen) {
      setDrawerState(false);
      els.toggleDrawerBtn.focus();
      return;
    }
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.code === "Space" && audioEngine.currentTrack) {
      e.preventDefault();
      audioEngine.togglePlay();
    } else if (e.key.toLowerCase() === "m") {
      audioEngine.toggleMute();
    } else if (e.key.toLowerCase() === "l") {
      setDrawerState(!(uiState.drawerOpen && uiState.activeDrawerTab === "lyrics"), "lyrics");
    } else if (e.key.toLowerCase() === "f" && audioEngine.currentTrack) {
      e.preventDefault();
      if (els.cinemaDialog.open) els.cinemaDialog.close();
      else openCinemaStage();
    } else if (e.key === "ArrowRight" && e.altKey) {
      audioEngine.seekBy(5);
    } else if (e.key === "ArrowLeft" && e.altKey) {
      audioEngine.seekBy(-5);
    }
  });

  audioEngine.addEventListener("track", () => {
    syncPlayerControls();
    loadLyricsForCurrentTrack();
  });
  audioEngine.addEventListener("state", () => syncPlayerControls());
  audioEngine.addEventListener("time", () => syncTimeControls());
  audioEngine.addEventListener("queue", () => renderQueuePanel());
  audioEngine.addEventListener("volume", () => syncVolumeControls());
  audioEngine.addEventListener("eq", () => {
    syncEqSliderValues();
    if (uiState.drawerOpen && uiState.activeDrawerTab === "eq" && !audioEngine.isPlaying) {
      drawDrawerEqFrame();
    }
    if (els.cinemaDialog.open && uiState.cinemaTab === "studio" && !audioEngine.isPlaying) {
      drawCinemaStudioFrame();
    }
  });
  let toastTimer = 0;
  const showToast = (message) => {
    let toast = document.getElementById("ocify-toast");
    if (!toast) {
      toast = el("div", "ocify-toast liquid-glass-pill");
      toast.id = "ocify-toast";
      toast.setAttribute("role", "status");
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 3600);
  };

  audioEngine.addEventListener("error", (e) => {
    if (e.detail && e.detail.message) {
      announce(e.detail.message);
      showToast(e.detail.message);
    }
  });

  window.addEventListener("resize", () => {
    renderWaveforms();
    if (!isMobileNavViewport()) setMobileNavMinimized(false);
    syncAllLiquidIndicators(true);
  });
  window.addEventListener("hashchange", () => renderCurrentRoute());

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => {
      syncAllLiquidIndicators(true);
    });
    [
      document.getElementById("mobile-tab-pill"),
      document.getElementById("primary-nav-list"),
      document.getElementById("drawer-tabs"),
      document.getElementById("cinema-tabs"),
    ].forEach((node) => {
      if (node) ro.observe(node);
    });
  }
}

function scheduleSplashDismiss(initialRoutePromise) {
  const splash = document.getElementById("ocify-splash");
  if (!splash) return;
  const startedAt = performance.now();
  const minShowMs = prefersReducedMotion() ? 160 : 1150;
  const maxWaitMs = prefersReducedMotion() ? 400 : 2400;
  let dismissed = false;

  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    splash.classList.add("is-exiting");
    window.setTimeout(() => {
      splash.remove();
      syncAllLiquidIndicators(true);
    }, prefersReducedMotion() ? 40 : 540);
  };

  splash.addEventListener("click", () => {
    if (performance.now() - startedAt > 360) dismiss();
  });

  const routeReady = Promise.resolve(initialRoutePromise).catch(() => {});
  const maxTimer = new Promise((resolve) => window.setTimeout(resolve, maxWaitMs));
  Promise.race([routeReady, maxTimer]).then(() => {
    const elapsed = performance.now() - startedAt;
    const wait = Math.max(0, minShowMs - elapsed);
    window.setTimeout(dismiss, wait);
  });
}

function init() {
  hydrateStaticIcons();
  applyTheme();
  applySidebarState();
  syncAccountUI();
  renderSidebarPlaylists();
  renderEqPanel();
  renderQueuePanel();
  syncPlayerControls();
  syncVolumeControls();
  loadLyricsForCurrentTrack();
  attachLiquidSheen(playerBar);
  attachLiquidSheen(utilityDrawer);
  attachLiquidSheen(document.getElementById("topbar"));
  attachLiquidSheen(document.getElementById("cinema-companion"));
  attachLiquidSheen(document.getElementById("mobile-tab-pill"));
  attachLiquidSheen(els.createPlaylistDialog);
  attachLiquidSheen(els.addToPlaylistDialog);
  attachLiquidSheen(els.accountDialog);
  attach3DTilt(els.cinemaTurntableStage, els.cinemaVinylAssembly, 8);
  bindGlobalEvents();
  const initialPromise = renderCurrentRoute();
  requestAnimationFrame(() => syncAllLiquidIndicators(true));
  scheduleSplashDismiss(initialPromise);

  store.hydrateCloudSession().then((hydrated) => {
    if (!hydrated) return;
    applyTheme();
    renderSidebarPlaylists();
    syncAccountUI();
    if (uiState.route.name === "profile" || uiState.route.name === "library") {
      renderCurrentRoute();
    }
  });
}

init();
