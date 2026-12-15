import { api } from "./api.js";
import { store } from "./store.js";

export const EQ_BANDS = [
  { freq: 80, label: "80 Hz", type: "lowshelf" },
  { freq: 250, label: "250 Hz", type: "peaking" },
  { freq: 1000, label: "1 kHz", type: "peaking" },
  { freq: 4000, label: "4 kHz", type: "peaking" },
  { freq: 12000, label: "12 kHz", type: "highshelf" },
];

export const EQ_PRESETS = {
  Datar: [0, 0, 0, 0, 0],
  "Bass Hangat": [7, 3.5, 0, -1, 1.5],
  "Vokal Jelas": [-2.5, 1, 5.5, 4, 1.5],
  Akustik: [3.5, 2, 1, 3.5, 4.5],
  "Malam Tenang": [-3, -1, 1, -2.5, -4.5],
};

// Tiny 44-byte silent PCM WAV used once inside a click gesture to unlock iOS/Safari <audio>.
const SILENT_UNLOCK_WAV =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

const RESOLVE_TIMEOUT_MS = 6500;
const YT_INIT_TIMEOUT_MS = 7500;
const YT_STALL_TIMEOUT_MS = 5500;
const AUDIO_STALL_TIMEOUT_MS = 8000;

// iOS Safari & WKWebView suspend AudioContext when screen locks, killing background audio if
// createMediaElementSource() hijacks the native <audio> element. Keep native <audio> un-hijacked on iOS.
const IS_IOS =
  typeof navigator !== "undefined" &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

function getNativeAudioPlugin() {
  try {
    const cap = window.Capacitor;
    if (!cap || typeof cap.isNativePlatform !== "function" || !cap.isNativePlatform()) {
      return null;
    }
    const plugin = cap.Plugins && cap.Plugins.OcifyNativeAudio;
    if (plugin && typeof plugin.playTrack === "function") {
      return plugin;
    }
  } catch {
    // Ignore non-native environment access errors.
  }
  return null;
}

function resolveKey(track) {
  if (track.source === "youtube" || (track.id && track.id.startsWith("yt:"))) {
    return `yt:${track.id.replace(/^yt:/, "")}`;
  }
  return `${(track.artist || "").trim().toLowerCase()}::${(track.title || "").trim().toLowerCase()}`;
}

function extractYoutubeId(track) {
  if (!track || !track.id) return "";
  if (track.id.startsWith("yt:")) return track.id.slice(3);
  return "";
}

let ytApiPromise = null;

function loadYoutubeIframeApi() {
  if (window.YT && typeof window.YT.Player === "function") {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      ytApiPromise = null;
      reject(new Error("Waktu tunggu YouTube Player API habis"));
    }, YT_INIT_TIMEOUT_MS);

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === "function") prevReady();
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(window.YT);
    };

    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        ytApiPromise = null;
        reject(new Error("Gagal memuat YouTube Player API"));
      };
      document.head.appendChild(script);
    }
  });
  return ytApiPromise;
}

function createTimedAbort(ms) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort("timeout"), ms);
  return {
    controller,
    signal: controller.signal,
    clear: () => clearTimeout(timer),
  };
}

class AudioEngine extends EventTarget {
  constructor() {
    super();
    this.audio = new Audio();
    this.audio.crossOrigin = "anonymous";
    this.audio.preload = "auto";
    this.audio.playsInline = true;
    this.audio.volume = store.state.volume;

    this.queue = [];
    this.currentIndex = -1;
    this.muted = false;
    this.savedVolume = store.state.volume;
    this.playbackRate = 1;
    this.resolving = false;
    this.buffering = false;
    this.wantPlay = false;
    this.loadToken = 0;
    this.resolveAbort = null;
    this.resolvedCache = new Map();
    this.inflightPrefetch = new Set();
    this.recordedCurrentPlay = false;
    this.audioUnlocked = false;
    this.serverSupportsDirectYt = null;
    this.stallTimer = 0;
    this.ytNudgeTimer = 0;
    this.ytRetryCount = 0;
    this.audioRetryCount = 0;

    this.mode = "audio";
    this.ytPlayer = null;
    this.ytInitPromise = null;
    this.ytReady = false;
    this.ytPlaying = false;
    this.ytVideoId = "";
    this.ytPollTimer = 0;

    this.nativePlugin = getNativeAudioPlugin();
    this.nativeBound = false;
    this.nativePlaying = false;
    this.nativeBuffering = false;
    this.nativeTime = 0;
    this.nativeDuration = 0;

    this.ctx = null;
    this.filters = [];
    this.compressor = null;
    this.analyser = null;
    this.sourceNode = null;
    this.eqConnected = false;

    this.bindAudioEvents();
    this.bindNativeEvents();
    if (!this.hasNativeAudio) {
      this.prewarmYoutubeApi();
    }
  }

  get hasNativeAudio() {
    if (!this.nativePlugin) {
      this.nativePlugin = getNativeAudioPlugin();
      if (this.nativePlugin && !this.nativeBound) {
        this.bindNativeEvents();
      }
    }
    return Boolean(this.nativePlugin);
  }

  serializeTrackForNative(track) {
    const ytId = track.embed_video_id || extractYoutubeId(track);
    return {
      id: String(track.id || ""),
      title: String(track.title || "Tanpa Judul"),
      artist: String(track.artist || "Ocify Music"),
      album: String(track.album || "Ocify Music"),
      artwork: String(track.artwork || ""),
      audioUrl: track.audio_url ? api.resolveUrl(track.audio_url) : "",
      previewUrl: track.preview_url ? api.resolveUrl(track.preview_url) : "",
      videoId: String(ytId || ""),
      streamKind: String(track.stream_kind || "full"),
      durationSec: Number(track.duration_sec) || 0,
    };
  }

  syncNativeQueue() {
    if (!this.hasNativeAudio || !this.nativePlugin) return;
    try {
      this.nativePlugin.updateQueue({
        queue: this.queue.map((t) => this.serializeTrackForNative(t)),
        index: this.currentIndex,
        repeatMode: store.state.repeat || "off",
        shuffle: Boolean(store.state.shuffle),
      });
    } catch {
      // Ignore native bridge sync errors while backgrounded.
    }
  }

  reconcileNativeState(data) {
    if (!data || typeof data !== "object") return;
    if (typeof data.index === "number" && data.index >= 0 && data.index < this.queue.length) {
      const changed = data.index !== this.currentIndex;
      this.currentIndex = data.index;
      if (changed) {
        this.recordedCurrentPlay = false;
        this.emit("track", { track: this.currentTrack });
        this.emit("queue");
      }
    }
    if (typeof data.playing === "boolean") {
      this.nativePlaying = data.playing;
    }
    if (typeof data.buffering === "boolean") {
      this.nativeBuffering = data.buffering;
      this.buffering = data.buffering;
    }
    if (typeof data.currentTime === "number" && Number.isFinite(data.currentTime)) {
      this.nativeTime = Math.max(0, data.currentTime);
    }
    if (typeof data.duration === "number" && Number.isFinite(data.duration) && data.duration > 0) {
      this.nativeDuration = data.duration;
      if (this.currentTrack) {
        this.currentTrack.duration_sec = Math.round(data.duration);
      }
    }
    if (typeof data.streamKind === "string" && this.currentTrack) {
      this.currentTrack.stream_kind = data.streamKind;
      this.currentTrack.fallback_preview = data.streamKind === "preview";
    }
    if (this.nativePlaying && this.currentTrack && !this.recordedCurrentPlay) {
      this.recordedCurrentPlay = true;
      store.recordPlay(this.currentTrack);
    }
  }

  bindNativeEvents() {
    if (!this.nativePlugin || this.nativeBound) return;
    this.nativeBound = true;
    try {
      this.nativePlugin.addListener("state", (data) => {
        if (this.mode !== "native") return;
        this.reconcileNativeState(data);
        this.emit("state");
        this.emit("time");
      });

      this.nativePlugin.addListener("time", (data) => {
        if (this.mode !== "native" || !data) return;
        if (typeof data.currentTime === "number" && Number.isFinite(data.currentTime)) {
          this.nativeTime = Math.max(0, data.currentTime);
        }
        if (typeof data.duration === "number" && Number.isFinite(data.duration) && data.duration > 0) {
          this.nativeDuration = data.duration;
          if (this.currentTrack) {
            this.currentTrack.duration_sec = Math.round(data.duration);
          }
        }
        this.emit("time");
      });

      this.nativePlugin.addListener("trackChanged", (data) => {
        if (this.mode !== "native" || !data) return;
        if (typeof data.index === "number" && data.index >= 0 && data.index < this.queue.length) {
          const prevIdx = this.currentIndex;
          this.currentIndex = data.index;
          if (prevIdx !== data.index) {
            this.recordedCurrentPlay = false;
            this.nativeTime = 0;
          }
        }
        if (typeof data.durationSec === "number" && data.durationSec > 0) {
          this.nativeDuration = data.durationSec;
          if (this.currentTrack) {
            this.currentTrack.duration_sec = Math.round(data.durationSec);
          }
        }
        if (typeof data.streamKind === "string" && this.currentTrack) {
          this.currentTrack.stream_kind = data.streamKind;
          this.currentTrack.fallback_preview = data.streamKind === "preview";
        }
        this.emit("track", { track: this.currentTrack });
        this.emit("queue");
        this.emit("state");
      });

      this.nativePlugin.addListener("error", (data) => {
        if (this.mode !== "native") return;
        this.nativePlaying = false;
        this.nativeBuffering = false;
        this.buffering = false;
        this.wantPlay = false;
        this.emit("state");
        if (data && data.message) {
          this.emit("error", { message: data.message });
        }
      });

      const syncOnResume = () => {
        if (document.visibilityState === "visible" && this.mode === "native" && this.nativePlugin) {
          this.nativePlugin
            .getState()
            .then((state) => {
              this.reconcileNativeState(state);
              this.emit("track", { track: this.currentTrack });
              this.emit("state");
              this.emit("time");
              this.emit("queue");
            })
            .catch(() => {});
        }
      };
      document.addEventListener("visibilitychange", syncOnResume);
      window.addEventListener("pageshow", syncOnResume);
    } catch {
      this.nativeBound = false;
    }
  }

  prewarmYoutubeApi() {
    const start = () => {
      loadYoutubeIframeApi().catch(() => {
        // Retry lazily when a YouTube track is actually requested.
      });
    };
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(start, { timeout: 2000 });
    } else {
      window.setTimeout(start, 1400);
    }
  }

  setServerDirectYtSupport(supported) {
    this.serverSupportsDirectYt = Boolean(supported);
  }

  prepareGestureUnlock() {
    if (this.hasNativeAudio) return;
    if (!IS_IOS) {
      this.ensureWebAudio();
    }
    if (!this.audioUnlocked && this.audio.paused && !this.audio.currentSrc) {
      try {
        this.audioUnlocked = true;
        this.audio.src = SILENT_UNLOCK_WAV;
        const p = this.audio.play();
        if (p && typeof p.then === "function") {
          p.then(() => {
            if (this.audio.src === SILENT_UNLOCK_WAV) {
              this.audio.pause();
            }
          }).catch(() => {
            this.audioUnlocked = false;
          });
        }
      } catch {
        this.audioUnlocked = false;
      }
    }
  }

  clearWatchdogs() {
    if (this.stallTimer) {
      clearTimeout(this.stallTimer);
      this.stallTimer = 0;
    }
    if (this.ytNudgeTimer) {
      clearTimeout(this.ytNudgeTimer);
      this.ytNudgeTimer = 0;
    }
  }

  bindAudioEvents() {
    const forward = (name) => () => {
      if (this.mode === "audio") this.emit(name);
    };
    this.audio.addEventListener("loadstart", () => {
      if (this.mode !== "audio" || this.audio.src === SILENT_UNLOCK_WAV) return;
      if (this.wantPlay) {
        this.buffering = true;
        this.emit("state");
      }
    });
    this.audio.addEventListener("waiting", () => {
      if (this.mode !== "audio" || this.audio.src === SILENT_UNLOCK_WAV) return;
      if (this.wantPlay) {
        this.buffering = true;
        this.emit("state");
      }
    });
    this.audio.addEventListener("playing", () => {
      if (this.mode !== "audio" || this.audio.src === SILENT_UNLOCK_WAV) return;
      this.buffering = false;
      this.audioRetryCount = 0;
      this.clearWatchdogs();
      if (this.currentTrack && !this.recordedCurrentPlay) {
        this.recordedCurrentPlay = true;
        store.recordPlay(this.currentTrack);
      }
      if ("mediaSession" in navigator) {
        try {
          navigator.mediaSession.playbackState = "playing";
        } catch {
          // Ignore unsupported playbackState.
        }
      }
      this.emit("state");
    });
    this.audio.addEventListener("canplay", () => {
      if (this.mode !== "audio" || this.audio.src === SILENT_UNLOCK_WAV) return;
      if (this.wantPlay && this.audio.paused) {
        this.audio.play().catch(() => {});
      }
      this.emit("state");
    });
    this.audio.addEventListener("play", forward("state"));
    this.audio.addEventListener("pause", () => {
      if (this.mode !== "audio" || this.audio.src === SILENT_UNLOCK_WAV) return;
      if (!this.wantPlay) this.buffering = false;
      if ("mediaSession" in navigator) {
        try {
          navigator.mediaSession.playbackState = "paused";
        } catch {
          // Ignore unsupported playbackState.
        }
      }
      this.emit("state");
    });
    this.audio.addEventListener("durationchange", forward("time"));
    this.audio.addEventListener("timeupdate", () => {
      if (this.mode !== "audio" || this.audio.src === SILENT_UNLOCK_WAV) return;
      if (this.buffering && this.audio.currentTime > 0) {
        this.buffering = false;
        this.clearWatchdogs();
        this.emit("state");
      }
      this.emit("time");
    });
    this.audio.addEventListener("ended", () => {
      if (this.mode !== "audio" || this.audio.src === SILENT_UNLOCK_WAV) return;
      this.buffering = false;
      this.clearWatchdogs();
      this.handleEnded();
    });
    this.audio.addEventListener("error", () => {
      if (this.mode !== "audio" || this.audio.src === SILENT_UNLOCK_WAV) return;
      this.clearWatchdogs();
      const track = this.currentTrack;
      const previewResolved = track?.preview_url ? api.resolveUrl(track.preview_url) : "";
      const previewHref = previewResolved
        ? new URL(previewResolved, window.location.href).href
        : "";

      if (track && previewResolved && this.audio.src !== previewHref) {
        track.audio_url = track.preview_url;
        track.stream_kind = "preview";
        track.fallback_preview = true;
        this.audio.src = previewResolved;
        this.audio.load();
        this.play();
        this.emit("track", { track });
        this.emit("error", {
          message: "Stream penuh terputus, beralih ke pratinjau 30 detik.",
        });
        return;
      }
      const ytId = extractYoutubeId(track);
      if (track && ytId) {
        this.startYoutubeEmbed(ytId, true, this.loadToken);
        return;
      }
      this.buffering = false;
      this.wantPlay = false;
      this.emit("state");
      this.emit("error", {
        message: "Audio gagal diputar untuk lagu ini. Coba putar ulang atau lanjut ke lagu berikutnya.",
      });
    });
  }

  emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  ensureWebAudio() {
    if (this.eqConnected) {
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      this.ctx = new AudioCtx();
      this.sourceNode = this.ctx.createMediaElementSource(this.audio);
      this.filters = EQ_BANDS.map((band, idx) => {
        const filter = this.ctx.createBiquadFilter();
        filter.type = band.type;
        filter.frequency.value = band.freq;
        filter.Q.value = 1.0;
        filter.gain.value = store.state.eqGains[idx] || 0;
        return filter;
      });

      // Soft master limiter prevents harsh clipping when EQ bands are boosted up to +12 dB.
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -3;
      this.compressor.knee.value = 12;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.12;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.78;

      let prev = this.sourceNode;
      for (const filter of this.filters) {
        prev.connect(filter);
        prev = filter;
      }
      prev.connect(this.compressor);
      this.compressor.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.eqConnected = true;
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return true;
    } catch {
      this.eqConnected = false;
      return false;
    }
  }

  resetYoutubeHost() {
    if (this.ytPlayer) {
      try {
        this.ytPlayer.destroy();
      } catch {
        // Ignore destroy errors.
      }
    }
    this.ytPlayer = null;
    this.ytReady = false;
    this.ytInitPromise = null;
    const oldHost = document.getElementById("ocify-yt-host");
    if (oldHost) oldHost.remove();
  }

  createYoutubeHost() {
    let host = document.getElementById("ocify-yt-host");
    if (host) host.remove();
    host = document.createElement("div");
    host.id = "ocify-yt-host";
    host.setAttribute("aria-hidden", "true");
    // Keep a >=200x200 viewport-intersecting box so Safari/Chrome never throttle playback.
    host.style.cssText =
      "position:fixed;width:200px;height:200px;right:0;bottom:0;opacity:0.001;pointer-events:none;overflow:hidden;z-index:-1;";
    const inner = document.createElement("div");
    inner.id = "ocify-yt-frame";
    host.appendChild(inner);
    document.body.appendChild(host);
    return inner;
  }

  async ensureYoutubePlayer(videoId, autoplay) {
    const YT = await loadYoutubeIframeApi();

    if (this.ytPlayer && this.ytReady) {
      this.ytVideoId = videoId;
      try {
        if (autoplay) {
          this.ytPlayer.loadVideoById(videoId);
        } else {
          this.ytPlayer.cueVideoById(videoId);
        }
        this.syncYoutubeSettings();
        return;
      } catch {
        this.resetYoutubeHost();
      }
    }

    if (this.ytInitPromise) {
      await this.ytInitPromise;
      if (this.ytPlayer && this.ytReady) {
        this.ytVideoId = videoId;
        if (autoplay) {
          this.ytPlayer.loadVideoById(videoId);
        } else {
          this.ytPlayer.cueVideoById(videoId);
        }
        this.syncYoutubeSettings();
        return;
      }
    }

    this.createYoutubeHost();
    const playerVars = {
      autoplay: autoplay ? 1 : 0,
      controls: 0,
      disablekb: 1,
      fs: 0,
      modestbranding: 1,
      playsinline: 1,
      rel: 0,
    };
    const proto = window.location?.protocol || "";
    if (proto === "http:" || proto === "https:") {
      playerVars.origin = window.location.origin;
    }

    this.ytInitPromise = new Promise((resolve, reject) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        this.resetYoutubeHost();
        reject(new Error("Pemutar YouTube terlalu lama merespons"));
      }, YT_INIT_TIMEOUT_MS);

      this.ytVideoId = videoId;
      this.ytPlayer = new YT.Player("ocify-yt-frame", {
        width: "200",
        height: "200",
        videoId,
        playerVars,
        events: {
          onReady: () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            this.ytReady = true;
            this.ytInitPromise = null;
            this.syncYoutubeSettings();
            if (this.wantPlay && this.mode === "embed") {
              try {
                if (this.ytVideoId && this.ytVideoId !== videoId) {
                  this.ytPlayer.loadVideoById(this.ytVideoId);
                } else {
                  this.ytPlayer.playVideo();
                }
              } catch {
                // Watchdog handles recovery if initial playVideo throws.
              }
            }
            resolve();
          },
          onStateChange: (ev) => {
            if (this.mode !== "embed") return;
            const st = ev.data;
            if (st === YT.PlayerState.PLAYING) {
              this.ytPlaying = true;
              this.buffering = false;
              this.ytRetryCount = 0;
              this.clearWatchdogs();
              this.startYtPoll();
              if (this.currentTrack && !this.recordedCurrentPlay) {
                this.recordedCurrentPlay = true;
                store.recordPlay(this.currentTrack);
              }
              this.emit("state");
              this.emit("time");
            } else if (st === YT.PlayerState.BUFFERING) {
              if (this.wantPlay) {
                this.buffering = true;
                this.emit("state");
              }
            } else if (st === YT.PlayerState.CUED || st === YT.PlayerState.UNSTARTED) {
              if (this.wantPlay) {
                clearTimeout(this.ytNudgeTimer);
                this.ytNudgeTimer = window.setTimeout(() => {
                  if (this.mode === "embed" && this.wantPlay && !this.ytPlaying && this.ytReady) {
                    try {
                      this.ytPlayer.playVideo();
                    } catch {
                      // Ignore nudge error.
                    }
                  }
                }, 320);
              }
            } else if (st === YT.PlayerState.PAUSED) {
              this.ytPlaying = false;
              if (!this.wantPlay) this.buffering = false;
              this.stopYtPoll();
              this.emit("state");
            } else if (st === YT.PlayerState.ENDED) {
              this.ytPlaying = false;
              this.buffering = false;
              this.clearWatchdogs();
              this.stopYtPoll();
              this.handleEnded();
            }
          },
          onError: () => {
            if (this.mode !== "embed") return;
            this.ytPlaying = false;
            this.buffering = false;
            this.clearWatchdogs();
            this.stopYtPoll();
            const track = this.currentTrack;
            if (track && track.preview_url) {
              this.fallbackToPreviewAudio(track, "Video YouTube dibatasi, beralih ke audio langsung.");
              return;
            }
            this.wantPlay = false;
            this.emit("error", {
              message: "Video YouTube ini dibatasi untuk pemutaran luar. Coba pilih lagu lain.",
            });
            this.emit("state");
          },
        },
      });
    });

    await this.ytInitPromise;
  }

  fallbackToPreviewAudio(track, message) {
    this.stopYoutubeEmbed();
    this.mode = "audio";
    track.embed_video_id = "";
    track.audio_url = track.preview_url;
    track.stream_kind = "preview";
    track.fallback_preview = true;
    this.audio.src = api.resolveUrl(track.preview_url);
    this.audio.load();
    this.play();
    this.emit("track", { track });
    if (message) this.emit("error", { message });
  }

  armYoutubeWatchdog(videoId, token) {
    this.clearWatchdogs();
    this.stallTimer = window.setTimeout(() => {
      if (token !== this.loadToken || this.mode !== "embed" || !this.wantPlay || this.ytPlaying) {
        return;
      }
      const track = this.currentTrack;
      if (track && track.preview_url) {
        this.fallbackToPreviewAudio(track, "YouTube lambat merespons, beralih ke audio langsung.");
        return;
      }
      if (this.ytRetryCount < 1 && this.ytPlayer && this.ytReady) {
        this.ytRetryCount += 1;
        try {
          this.ytPlayer.loadVideoById(videoId);
          this.ytPlayer.playVideo();
        } catch {
          // Ignore retry error.
        }
        this.stallTimer = window.setTimeout(() => {
          if (token !== this.loadToken || this.mode !== "embed" || this.ytPlaying) return;
          this.buffering = false;
          this.wantPlay = false;
          this.emit("state");
          this.emit("error", {
            message: "Audio tertunda oleh browser. Ketuk tombol Putar sekali lagi untuk memulai.",
          });
        }, 4200);
        return;
      }
      this.buffering = false;
      this.wantPlay = false;
      this.emit("state");
      this.emit("error", {
        message: "Audio tertunda oleh browser. Ketuk tombol Putar sekali lagi untuk memulai.",
      });
    }, YT_STALL_TIMEOUT_MS);
  }

  armAudioWatchdog(token) {
    this.clearWatchdogs();
    const startTime = this.audio.currentTime || 0;
    this.stallTimer = window.setTimeout(() => {
      if (token !== this.loadToken || this.mode !== "audio" || !this.wantPlay) return;
      if (!this.audio.paused && this.audio.currentTime > startTime + 0.05) {
        this.buffering = false;
        this.emit("state");
        return;
      }
      const track = this.currentTrack;
      if (track && track.preview_url && !track.fallback_preview) {
        this.fallbackToPreviewAudio(track, "Koneksi stream penuh lambat, beralih ke audio cepat.");
        return;
      }
      if (this.audioRetryCount < 1 && this.audio.src) {
        this.audioRetryCount += 1;
        this.audio.load();
        this.audio.play().catch(() => {});
        this.stallTimer = window.setTimeout(() => {
          if (token !== this.loadToken || this.mode !== "audio") return;
          if (this.audio.paused || this.audio.readyState < 2) {
            this.buffering = false;
            this.wantPlay = false;
            this.emit("state");
            this.emit("error", {
              message: "Audio gagal dimuat tepat waktu. Ketuk Putar untuk mencoba lagi.",
            });
          }
        }, 4500);
        return;
      }
      this.buffering = false;
      this.wantPlay = false;
      this.emit("state");
      this.emit("error", {
        message: "Audio gagal dimuat tepat waktu. Ketuk Putar untuk mencoba lagi.",
      });
    }, AUDIO_STALL_TIMEOUT_MS);
  }

  syncYoutubeSettings() {
    if (!this.ytPlayer || !this.ytReady) return;
    try {
      const vol = this.muted ? 0 : Math.round((this.audio.volume || 0) * 100);
      this.ytPlayer.setVolume(vol);
      if (this.muted) this.ytPlayer.mute();
      else this.ytPlayer.unMute();
      this.ytPlayer.setPlaybackRate(this.playbackRate);
    } catch {
      // Ignore YouTube player sync errors while switching tracks.
    }
  }

  startYtPoll() {
    this.stopYtPoll();
    this.ytPollTimer = window.setInterval(() => {
      if (this.mode === "embed" && this.ytPlaying) {
        this.emit("time");
      }
    }, 300);
  }

  stopYtPoll() {
    if (this.ytPollTimer) {
      clearInterval(this.ytPollTimer);
      this.ytPollTimer = 0;
    }
  }

  stopYoutubeEmbed() {
    this.clearWatchdogs();
    this.stopYtPoll();
    this.ytPlaying = false;
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.pauseVideo();
      } catch {
        // Ignore pause error if iframe was destroyed.
      }
    }
  }

  async startYoutubeEmbed(videoId, autoplay, token = this.loadToken) {
    this.audio.pause();
    this.mode = "embed";
    this.wantPlay = Boolean(autoplay);
    this.buffering = Boolean(autoplay);
    this.ytRetryCount = 0;
    this.emit("state");
    if (autoplay) this.armYoutubeWatchdog(videoId, token);

    try {
      await this.ensureYoutubePlayer(videoId, autoplay);
      if (token !== this.loadToken) return;
      this.emit("state");
      this.emit("time");
    } catch {
      if (token !== this.loadToken) return;
      this.buffering = false;
      this.clearWatchdogs();
      const track = this.currentTrack;
      if (track && track.preview_url) {
        this.fallbackToPreviewAudio(track, "Pemutar YouTube gagal dimuat, beralih ke audio langsung.");
        return;
      }
      this.mode = "audio";
      this.wantPlay = false;
      this.emit("state");
      this.emit("error", {
        message: "Gagal memuat pemutar YouTube untuk lagu ini.",
      });
    }
  }

  get currentTrack() {
    return this.queue[this.currentIndex] || null;
  }

  get isBusy() {
    return this.resolving || this.buffering;
  }

  get isPlaying() {
    if (this.mode === "native") return this.nativePlaying;
    if (this.mode === "embed") return this.ytPlaying;
    return (
      this.audio.src !== SILENT_UNLOCK_WAV &&
      !this.audio.paused &&
      !this.audio.ended &&
      this.audio.readyState > 0
    );
  }

  get isPaused() {
    if (this.mode === "native") return !this.nativePlaying;
    if (this.mode === "embed") return !this.ytPlaying;
    return this.audio.paused || this.audio.src === SILENT_UNLOCK_WAV;
  }

  get currentTime() {
    if (this.mode === "native") return this.nativeTime || 0;
    if (this.mode === "embed" && this.ytPlayer && this.ytReady) {
      try {
        return Number(this.ytPlayer.getCurrentTime()) || 0;
      } catch {
        return 0;
      }
    }
    return this.audio.src === SILENT_UNLOCK_WAV ? 0 : this.audio.currentTime || 0;
  }

  get duration() {
    if (this.mode === "native") {
      if (Number.isFinite(this.nativeDuration) && this.nativeDuration > 0) {
        return this.nativeDuration;
      }
      return this.currentTrack ? this.currentTrack.duration_sec || 0 : 0;
    }
    if (this.mode === "embed" && this.ytPlayer && this.ytReady) {
      try {
        const d = Number(this.ytPlayer.getDuration());
        if (Number.isFinite(d) && d > 0) return d;
      } catch {
        // Fall back to track metadata duration.
      }
    }
    if (
      this.audio.src !== SILENT_UNLOCK_WAV &&
      Number.isFinite(this.audio.duration) &&
      this.audio.duration > 0
    ) {
      return this.audio.duration;
    }
    return this.currentTrack ? this.currentTrack.duration_sec || 0 : 0;
  }

  get volume() {
    return this.audio.volume;
  }

  playList(tracks, startIndex = 0) {
    if (!Array.isArray(tracks) || tracks.length === 0) return;
    this.prepareGestureUnlock();
    this.queue = tracks.map((t) => ({
      ...t,
      preview_url: t.preview_url || (t.stream_kind === "preview" ? t.audio_url : null),
    }));
    this.currentIndex = Math.max(0, Math.min(startIndex, this.queue.length - 1));
    this.loadCurrent(true);
    this.emit("queue");
  }

  enqueue(track) {
    this.queue.push({
      ...track,
      preview_url: track.preview_url || (track.stream_kind === "preview" ? track.audio_url : null),
    });
    if (this.currentIndex === -1) {
      this.currentIndex = 0;
      this.loadCurrent(false);
    } else if (this.hasNativeAudio) {
      this.syncNativeQueue();
    }
    this.emit("queue");
  }

  playAt(index) {
    if (index < 0 || index >= this.queue.length) return;
    this.prepareGestureUnlock();
    this.currentIndex = index;
    this.loadCurrent(true);
    this.emit("queue");
  }

  removeFromQueue(index) {
    if (index < 0 || index >= this.queue.length) return;
    const removingCurrent = index === this.currentIndex;
    this.queue.splice(index, 1);
    if (this.queue.length === 0) {
      this.loadToken += 1;
      this.cancelResolve();
      this.stopYoutubeEmbed();
      if (this.hasNativeAudio && this.nativePlugin) {
        this.nativePlugin.stop().catch(() => {});
        this.nativePlaying = false;
        this.nativeBuffering = false;
        this.nativeTime = 0;
        this.nativeDuration = 0;
      }
      this.mode = this.hasNativeAudio ? "native" : "audio";
      this.wantPlay = false;
      this.buffering = false;
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.currentIndex = -1;
      this.emit("track");
      this.emit("state");
      this.emit("queue");
      return;
    }
    if (index < this.currentIndex) {
      this.currentIndex -= 1;
      if (this.hasNativeAudio) this.syncNativeQueue();
    } else if (removingCurrent) {
      this.currentIndex = Math.min(index, this.queue.length - 1);
      this.loadCurrent(true);
    } else if (this.hasNativeAudio) {
      this.syncNativeQueue();
    }
    this.emit("queue");
  }

  moveQueueItem(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= this.queue.length) return;
    const [item] = this.queue.splice(index, 1);
    this.queue.splice(target, 0, item);
    if (this.currentIndex === index) {
      this.currentIndex = target;
    } else if (index < this.currentIndex && target >= this.currentIndex) {
      this.currentIndex -= 1;
    } else if (index > this.currentIndex && target <= this.currentIndex) {
      this.currentIndex += 1;
    }
    if (this.hasNativeAudio) this.syncNativeQueue();
    this.emit("queue");
  }

  clearQueue() {
    this.loadToken += 1;
    this.cancelResolve();
    this.stopYoutubeEmbed();
    if (this.hasNativeAudio && this.nativePlugin) {
      this.nativePlugin.stop().catch(() => {});
      this.nativePlaying = false;
      this.nativeBuffering = false;
      this.nativeTime = 0;
      this.nativeDuration = 0;
    }
    this.mode = this.hasNativeAudio ? "native" : "audio";
    this.wantPlay = false;
    this.buffering = false;
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.queue = [];
    this.currentIndex = -1;
    this.emit("track");
    this.emit("state");
    this.emit("queue");
  }

  cancelResolve() {
    if (this.resolveAbort) {
      this.resolveAbort.abort();
      this.resolveAbort = null;
    }
    this.resolving = false;
  }

  applyResolvedToTrack(track, resolved) {
    if (resolved.mode === "embed" && resolved.video_id) {
      if (extractYoutubeId(track)) {
        this.serverSupportsDirectYt = false;
      }
      track.embed_video_id = resolved.video_id;
      track.stream_kind = "full";
      track.fallback_preview = false;
      if (resolved.duration_sec > 0) {
        track.duration_sec = resolved.duration_sec;
      }
      return;
    }
    if (extractYoutubeId(track)) {
      this.serverSupportsDirectYt = true;
    }
    track.embed_video_id = "";
    track.audio_url = resolved.audio_url;
    if (resolved.duration_sec > 0) {
      track.duration_sec = resolved.duration_sec;
    }
    track.stream_kind = "full";
    track.fallback_preview = false;
  }

  async loadCurrent(autoplay) {
    const track = this.currentTrack;
    if (!track) return;

    const token = ++this.loadToken;
    this.cancelResolve();
    this.stopYoutubeEmbed();
    this.audio.pause();
    this.recordedCurrentPlay = false;
    this.wantPlay = Boolean(autoplay);
    this.buffering = Boolean(autoplay);
    this.audioRetryCount = 0;

    if (this.hasNativeAudio && this.nativePlugin) {
      this.mode = "native";
      this.nativePlaying = false;
      this.nativeBuffering = Boolean(autoplay);
      this.nativeTime = 0;
      this.nativeDuration = track.duration_sec || 0;
      this.emit("track", { track });
      this.emit("state");
      this.emit("time");
      try {
        await this.nativePlugin.playTrack({
          queue: this.queue.map((t) => this.serializeTrackForNative(t)),
          index: this.currentIndex,
          repeatMode: store.state.repeat || "off",
          shuffle: Boolean(store.state.shuffle),
          volume: this.muted ? 0 : this.audio.volume,
          apiBaseUrl: window.location.origin,
          autoplay: Boolean(autoplay),
        });
      } catch {
        if (token !== this.loadToken) return;
        this.nativeBuffering = false;
        this.buffering = false;
        this.wantPlay = false;
        this.emit("state");
      }
      return;
    }

    const ytId = extractYoutubeId(track);

    // Zero-delay fast path on Vercel/Serverless: launch YouTube player synchronously inside click gesture.
    if (ytId && this.serverSupportsDirectYt === false) {
      track.embed_video_id = ytId;
      track.stream_kind = "full";
      track.fallback_preview = false;
      this.updateMediaSession(track);
      this.emit("track", { track });
      await this.startYoutubeEmbed(ytId, autoplay, token);
      if (token === this.loadToken && autoplay) this.prefetchNext();
      return;
    }

    const needsResolve =
      Boolean(ytId) || (track.stream_kind === "preview" && !track.fallback_preview);

    if (needsResolve) {
      const key = resolveKey(track);
      const cached = this.resolvedCache.get(key);
      if (cached) {
        this.applyResolvedToTrack(track, cached);
      } else if (autoplay) {
        this.resolving = true;
        const timed = createTimedAbort(RESOLVE_TIMEOUT_MS);
        this.resolveAbort = timed.controller;
        this.emit("track", { track });
        this.emit("state");

        try {
          const resolved = await api.resolveFull(track.artist, track.title, ytId, timed.signal);
          timed.clear();
          if (token !== this.loadToken || timed.signal.aborted || this.currentTrack !== track) {
            return;
          }
          this.resolvedCache.set(key, resolved);
          this.applyResolvedToTrack(track, resolved);
          this.resolving = false;
        } catch (err) {
          timed.clear();
          if (token !== this.loadToken || this.currentTrack !== track) return;
          if (err && err.name === "AbortError" && timed.signal.reason !== "timeout") return;
          this.resolving = false;
          if (ytId) {
            track.embed_video_id = ytId;
          } else {
            track.fallback_preview = true;
            this.emit("error", {
              message: "Audio penuh lambat merespons, memutar pratinjau cepat.",
            });
          }
        }
      }
    }

    if (token !== this.loadToken || this.currentTrack !== track) return;

    if (track.embed_video_id) {
      this.updateMediaSession(track);
      this.emit("track", { track });
      await this.startYoutubeEmbed(track.embed_video_id, autoplay, token);
      if (token === this.loadToken && autoplay) this.prefetchNext();
      return;
    }

    this.mode = "audio";
    const resolvedSrc = api.resolveUrl(track.audio_url);
    this.audio.src = resolvedSrc;
    this.audio.playbackRate = this.playbackRate;
    this.audio.load();
    this.updateMediaSession(track);
    this.emit("track", { track });
    if (autoplay) {
      this.play();
      this.prefetchNext();
    } else {
      this.buffering = false;
      this.emit("state");
    }
  }

  prefetchNext() {
    const nextTrack = this.queue[this.currentIndex + 1];
    if (!nextTrack) return;
    const ytId = extractYoutubeId(nextTrack);
    if (ytId && this.serverSupportsDirectYt === false) {
      nextTrack.embed_video_id = ytId;
      return;
    }
    const shouldPrefetch =
      Boolean(ytId) || (nextTrack.stream_kind === "preview" && !nextTrack.fallback_preview);
    if (!shouldPrefetch) return;

    const key = resolveKey(nextTrack);
    if (this.resolvedCache.has(key) || this.inflightPrefetch.has(key)) return;
    this.inflightPrefetch.add(key);
    const timed = createTimedAbort(RESOLVE_TIMEOUT_MS);
    api
      .resolveFull(nextTrack.artist, nextTrack.title, ytId, timed.signal)
      .then((resolved) => {
        this.resolvedCache.set(key, resolved);
        this.applyResolvedToTrack(nextTrack, resolved);
        this.emit("queue");
      })
      .catch(() => {
        // Prefetch failures are handled on demand if the track is actually played.
      })
      .finally(() => {
        timed.clear();
        this.inflightPrefetch.delete(key);
      });
  }

  play() {
    const track = this.currentTrack;
    if (!track || this.resolving) return;
    if (this.hasNativeAudio && this.nativePlugin) {
      this.mode = "native";
      this.wantPlay = true;
      this.nativeBuffering = !this.nativePlaying;
      this.buffering = this.nativeBuffering;
      this.emit("state");
      this.nativePlugin.play().catch(() => {
        this.loadCurrent(true);
      });
      return;
    }
    this.prepareGestureUnlock();
    this.wantPlay = true;

    const ytId = extractYoutubeId(track);
    if (
      this.mode === "audio" &&
      (this.audio.src === SILENT_UNLOCK_WAV ||
        !this.audio.src ||
        (ytId && this.serverSupportsDirectYt === false))
    ) {
      this.loadCurrent(true);
      return;
    }

    if (this.mode === "embed") {
      this.buffering = true;
      this.emit("state");
      if (this.ytPlayer && this.ytReady) {
        this.armYoutubeWatchdog(this.ytVideoId || track.embed_video_id || ytId, this.loadToken);
        try {
          this.ytPlayer.playVideo();
        } catch {
          if (track.embed_video_id || ytId) {
            this.startYoutubeEmbed(track.embed_video_id || ytId, true, this.loadToken);
          }
        }
      } else if (track.embed_video_id || ytId) {
        this.startYoutubeEmbed(track.embed_video_id || ytId, true, this.loadToken);
      }
      return;
    }

    this.buffering = this.audio.readyState < 3;
    this.emit("state");
    const token = this.loadToken;
    this.armAudioWatchdog(token);
    this.audio
      .play()
      .then(() => {
        if (token !== this.loadToken) return;
        this.buffering = false;
        this.clearWatchdogs();
        if (!this.recordedCurrentPlay) {
          this.recordedCurrentPlay = true;
          store.recordPlay(this.currentTrack);
        }
        this.emit("state");
      })
      .catch((err) => {
        if (token !== this.loadToken) return;
        this.buffering = false;
        this.clearWatchdogs();
        if (err && err.name === "AbortError") {
          this.emit("state");
          return;
        }
        this.wantPlay = false;
        if (err && err.name === "NotAllowedError") {
          this.emit("error", {
            message: "Browser menahan putar otomatis. Ketuk tombol Putar sekali lagi.",
          });
        }
        this.emit("state");
      });
  }

  pause() {
    this.wantPlay = false;
    this.buffering = false;
    this.clearWatchdogs();
    if (this.mode === "native" && this.nativePlugin) {
      this.nativePlaying = false;
      this.nativeBuffering = false;
      this.nativePlugin.pause().catch(() => {});
      this.emit("state");
      return;
    }
    if (this.mode === "embed") {
      if (this.ytPlayer && this.ytReady) {
        try {
          this.ytPlayer.pauseVideo();
        } catch {
          // Ignore pause error.
        }
      }
      this.ytPlaying = false;
      this.stopYtPoll();
      this.emit("state");
      return;
    }
    this.audio.pause();
    this.emit("state");
  }

  togglePlay() {
    if (!this.currentTrack || this.resolving) return;
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  seek(seconds) {
    const dur = this.duration;
    if (!Number.isFinite(dur) || dur <= 0) return;
    const clamped = Math.max(0, Math.min(dur, seconds));
    if (this.mode === "native" && this.nativePlugin) {
      this.nativeTime = clamped;
      this.emit("time");
      this.nativePlugin.seek({ seconds: clamped }).catch(() => {});
      return;
    }
    if (this.mode === "embed" && this.ytPlayer && this.ytReady) {
      this.ytPlayer.seekTo(clamped, true);
      this.emit("time");
      return;
    }
    if (!Number.isFinite(this.audio.duration) || this.audio.duration <= 0) return;
    this.audio.currentTime = clamped;
    this.emit("time");
  }

  seekBy(deltaSeconds) {
    this.seek(this.currentTime + deltaSeconds);
  }

  next() {
    if (this.queue.length === 0) return;
    if (this.mode === "native" && this.nativePlugin) {
      this.nativePlugin.next().catch(() => {});
      return;
    }
    this.prepareGestureUnlock();
    if (store.state.shuffle && this.queue.length > 1) {
      let nextIdx = this.currentIndex;
      while (nextIdx === this.currentIndex) {
        nextIdx = Math.floor(Math.random() * this.queue.length);
      }
      this.currentIndex = nextIdx;
      this.loadCurrent(true);
      this.emit("queue");
      return;
    }
    if (this.currentIndex + 1 < this.queue.length) {
      this.currentIndex += 1;
      this.loadCurrent(true);
      this.emit("queue");
    } else if (store.state.repeat === "all") {
      this.currentIndex = 0;
      this.loadCurrent(true);
      this.emit("queue");
    } else {
      this.pause();
    }
  }

  prev() {
    if (this.queue.length === 0) return;
    if (this.mode === "native" && this.nativePlugin) {
      this.nativePlugin.prev().catch(() => {});
      return;
    }
    this.prepareGestureUnlock();
    if (this.currentTime > 3) {
      this.seek(0);
      return;
    }
    if (this.currentIndex > 0) {
      this.currentIndex -= 1;
      this.loadCurrent(true);
      this.emit("queue");
    } else if (store.state.repeat === "all") {
      this.currentIndex = this.queue.length - 1;
      this.loadCurrent(true);
      this.emit("queue");
    }
  }

  handleEnded() {
    if (store.state.repeat === "one") {
      this.seek(0);
      this.play();
      return;
    }
    this.next();
  }

  setVolume(val) {
    const clamped = Math.max(0, Math.min(1, Number(val) || 0));
    this.audio.volume = clamped;
    this.muted = clamped === 0;
    if (clamped > 0) this.savedVolume = clamped;
    if (this.hasNativeAudio && this.nativePlugin) {
      this.nativePlugin.setVolume({ volume: clamped }).catch(() => {});
    }
    this.syncYoutubeSettings();
    store.setVolume(clamped);
    this.emit("volume");
  }

  toggleMute() {
    if (this.muted || this.audio.volume === 0) {
      this.setVolume(this.savedVolume > 0 ? this.savedVolume : 0.8);
    } else {
      this.savedVolume = this.audio.volume;
      this.audio.volume = 0;
      this.muted = true;
      if (this.hasNativeAudio && this.nativePlugin) {
        this.nativePlugin.setVolume({ volume: 0 }).catch(() => {});
      }
      this.syncYoutubeSettings();
      this.emit("volume");
    }
  }

  get eqDspStatus() {
    const track = this.currentTrack;
    if (!track) {
      return {
        active: false,
        canSwitchDirect: false,
        text: "Putar lagu untuk mengaktifkan DSP Equalizer 5-Band.",
      };
    }
    if (this.mode === "native") {
      return {
        active: false,
        canSwitchDirect: false,
        text: "Audio Native iOS (AVPlayer) aktif: musik tetap berjalan saat keluar aplikasi dan layar terkunci.",
      };
    }
    if (this.mode === "audio") {
      if (IS_IOS && !this.eqConnected) {
        return {
          active: false,
          canSwitchDirect: false,
          text: "Mode Audio Latar iOS aktif (kunci layar & pindah aplikasi tetap berjalan lancar).",
        };
      }
      return {
        active: true,
        canSwitchDirect: false,
        text: "Equalizer DSP 5-Band Web Audio aktif.",
      };
    }
    if (track.preview_url) {
      return {
        active: false,
        canSwitchDirect: true,
        text: "Mode YouTube penuh: beralih ke audio langsung untuk memakai EQ.",
      };
    }
    return {
      active: false,
      canSwitchDirect: false,
      text: "Mode YouTube Embed: browser membatasi filter EQ di dalam iframe.",
    };
  }

  switchToDirectEqAudio() {
    const track = this.currentTrack;
    if (!track || !track.preview_url) return false;
    this.prepareGestureUnlock();
    this.stopYoutubeEmbed();
    this.mode = "audio";
    track.embed_video_id = "";
    track.audio_url = track.preview_url;
    track.stream_kind = "preview";
    track.fallback_preview = true;
    this.audio.src = api.resolveUrl(track.preview_url);
    this.audio.playbackRate = this.playbackRate;
    this.audio.load();
    this.play();
    this.emit("track", { track });
    this.emit("eq");
    return true;
  }

  applyFilterGain(index, gainDb) {
    const filter = this.filters[index];
    if (!filter) return;
    if (this.ctx && this.ctx.state === "running") {
      filter.gain.setTargetAtTime(gainDb, this.ctx.currentTime, 0.015);
    } else {
      filter.gain.value = gainDb;
    }
  }

  applyEqBand(index, gainDb) {
    if (!IS_IOS) this.ensureWebAudio();
    const gains = [...store.state.eqGains];
    gains[index] = Math.max(-12, Math.min(12, Number(gainDb) || 0));
    this.applyFilterGain(index, gains[index]);
    store.setEq("Kustom", gains);
    this.emit("eq");
  }

  applyEqPreset(name) {
    const preset = EQ_PRESETS[name];
    if (!preset) return;
    if (!IS_IOS) this.ensureWebAudio();
    preset.forEach((gain, idx) => {
      this.applyFilterGain(idx, gain);
    });
    store.setEq(name, [...preset]);
    this.emit("eq");
  }

  setPlaybackRate(rate) {
    const allowed = [0.75, 1, 1.25, 1.5];
    const next = allowed.includes(rate) ? rate : 1;
    this.playbackRate = next;
    this.audio.playbackRate = next;
    this.syncYoutubeSettings();
    this.emit("rate", { rate: next });
  }

  getFrequencyData(targetArray) {
    if (!this.isPlaying) return false;
    if (this.mode === "audio" && this.analyser) {
      this.analyser.getByteFrequencyData(targetArray);
      return true;
    }
    if (this.mode === "native" || this.mode === "embed" || (this.mode === "audio" && !this.analyser)) {
      const t = performance.now() / 1000;
      const gains = store.state.eqGains || [0, 0, 0, 0, 0];
      for (let i = 0; i < targetArray.length; i += 1) {
        const frac = i / Math.max(1, targetArray.length - 1);
        const bandIdx = Math.min(4, Math.floor(frac * 5));
        const eqMult = 1 + (gains[bandIdx] || 0) / 24;
        const pulse =
          0.42 +
          0.26 * Math.sin(t * 4.2 + i * 0.48) +
          0.18 * Math.cos(t * 7.1 - i * 0.27) +
          0.12 * Math.sin(t * 2.3 + i * 0.9);
        targetArray[i] = Math.max(18, Math.min(245, Math.round(pulse * eqMult * 210)));
      }
      return true;
    }
    return false;
  }

  getTimeDomainData(targetArray) {
    if (!this.isPlaying) return false;
    if (this.mode === "audio" && this.analyser) {
      this.analyser.getByteTimeDomainData(targetArray);
      return true;
    }
    if (this.mode === "native" || this.mode === "embed" || (this.mode === "audio" && !this.analyser)) {
      const t = performance.now() / 1000;
      const gains = store.state.eqGains || [0, 0, 0, 0, 0];
      const bassBoost = 1 + (gains[0] || 0) / 24;
      const trebleBoost = 1 + (gains[4] || 0) / 28;
      for (let i = 0; i < targetArray.length; i += 1) {
        const p = (i / targetArray.length) * Math.PI * 2;
        const wave =
          Math.sin(p * 2 + t * 5.2) * 0.34 * bassBoost +
          Math.sin(p * 6 - t * 8.4) * 0.16 * trebleBoost +
          Math.cos(p * 11 + t * 3.1) * 0.08;
        targetArray[i] = Math.max(8, Math.min(248, Math.round(128 + wave * 92)));
      }
      return true;
    }
    return false;
  }

  updateMediaSession(track) {
    if (!("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album || "Ocify Music",
        artwork: track.artwork
          ? [{ src: track.artwork, sizes: "512x512", type: "image/jpeg" }]
          : [],
      });
      navigator.mediaSession.playbackState = this.isPlaying ? "playing" : "paused";
      navigator.mediaSession.setActionHandler("play", () => this.play());
      navigator.mediaSession.setActionHandler("pause", () => this.pause());
      navigator.mediaSession.setActionHandler("previoustrack", () => this.prev());
      navigator.mediaSession.setActionHandler("nexttrack", () => this.next());
      navigator.mediaSession.setActionHandler("seekto", (details) => {
        if (details && Number.isFinite(details.seekTime)) {
          this.seek(details.seekTime);
        }
      });
    } catch {
      // Ignore MediaSession failures on unsupported platforms.
    }
  }
}

export const audioEngine = new AudioEngine();
