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
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === "function") prevReady();
      resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => reject(new Error("Gagal memuat YouTube Player API"));
    document.head.appendChild(script);
  });
  return ytApiPromise;
}

class AudioEngine extends EventTarget {
  constructor() {
    super();
    this.audio = new Audio();
    this.audio.crossOrigin = "anonymous";
    this.audio.preload = "metadata";
    this.audio.volume = store.state.volume;

    this.queue = [];
    this.currentIndex = -1;
    this.muted = false;
    this.savedVolume = store.state.volume;
    this.playbackRate = 1;
    this.resolving = false;
    this.resolveAbort = null;
    this.resolvedCache = new Map();
    this.inflightPrefetch = new Set();
    this.recordedCurrentPlay = false;

    this.mode = "audio";
    this.ytPlayer = null;
    this.ytReady = false;
    this.ytPlaying = false;
    this.ytVideoId = "";
    this.ytPollTimer = 0;

    this.ctx = null;
    this.filters = [];
    this.compressor = null;
    this.analyser = null;
    this.sourceNode = null;
    this.eqConnected = false;

    this.bindAudioEvents();
  }

  bindAudioEvents() {
    const forward = (name) => () => {
      if (this.mode === "audio") this.emit(name);
    };
    this.audio.addEventListener("play", forward("state"));
    this.audio.addEventListener("pause", forward("state"));
    this.audio.addEventListener("loadstart", forward("state"));
    this.audio.addEventListener("canplay", forward("state"));
    this.audio.addEventListener("durationchange", forward("time"));
    this.audio.addEventListener("timeupdate", forward("time"));
    this.audio.addEventListener("ended", () => {
      if (this.mode === "audio") this.handleEnded();
    });
    this.audio.addEventListener("error", () => {
      if (this.mode !== "audio") return;
      const track = this.currentTrack;
      if (
        track &&
        track.preview_url &&
        this.audio.src !== new URL(track.preview_url, window.location.origin).href
      ) {
        track.audio_url = track.preview_url;
        track.stream_kind = "preview";
        track.fallback_preview = true;
        this.audio.src = track.preview_url;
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
        this.startYoutubeEmbed(ytId, true);
        return;
      }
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

  async ensureYoutubePlayer(videoId, autoplay) {
    const YT = await loadYoutubeIframeApi();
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

    let host = document.getElementById("ocify-yt-host");
    if (!host) {
      host = document.createElement("div");
      host.id = "ocify-yt-host";
      host.setAttribute("aria-hidden", "true");
      host.style.cssText =
        "position:fixed;width:2px;height:2px;left:-9999px;bottom:0;opacity:0.01;pointer-events:none;overflow:hidden;";
      const inner = document.createElement("div");
      inner.id = "ocify-yt-frame";
      host.appendChild(inner);
      document.body.appendChild(host);
    }

    await new Promise((resolve) => {
      this.ytVideoId = videoId;
      this.ytPlayer = new YT.Player("ocify-yt-frame", {
        width: "2",
        height: "2",
        videoId,
        playerVars: {
          autoplay: autoplay ? 1 : 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
        },
        events: {
          onReady: () => {
            this.ytReady = true;
            this.syncYoutubeSettings();
            if (autoplay && this.mode === "embed") {
              this.ytPlayer.playVideo();
            }
            resolve();
          },
          onStateChange: (ev) => {
            if (this.mode !== "embed") return;
            const st = ev.data;
            if (st === YT.PlayerState.PLAYING) {
              this.ytPlaying = true;
              this.startYtPoll();
              if (this.currentTrack && !this.recordedCurrentPlay) {
                this.recordedCurrentPlay = true;
                store.recordPlay(this.currentTrack);
              }
              this.emit("state");
              this.emit("time");
            } else if (st === YT.PlayerState.PAUSED) {
              this.ytPlaying = false;
              this.stopYtPoll();
              this.emit("state");
            } else if (st === YT.PlayerState.ENDED) {
              this.ytPlaying = false;
              this.stopYtPoll();
              this.handleEnded();
            }
          },
          onError: () => {
            if (this.mode !== "embed") return;
            this.ytPlaying = false;
            this.stopYtPoll();
            const track = this.currentTrack;
            if (track && track.preview_url) {
              this.stopYoutubeEmbed();
              this.mode = "audio";
              track.audio_url = track.preview_url;
              track.stream_kind = "preview";
              track.fallback_preview = true;
              this.audio.src = api.resolveUrl(track.preview_url);
              this.audio.load();
              this.play();
              this.emit("track", { track });
              return;
            }
            this.emit("error", {
              message: "Video YouTube ini dibatasi untuk pemutaran luar. Coba pilih lagu lain.",
            });
            this.emit("state");
          },
        },
      });
    });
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

  async startYoutubeEmbed(videoId, autoplay) {
    this.audio.pause();
    this.mode = "embed";
    try {
      await this.ensureYoutubePlayer(videoId, autoplay);
      this.emit("state");
      this.emit("time");
    } catch {
      this.mode = "audio";
      this.emit("error", {
        message: "Gagal memuat pemutar YouTube untuk lagu ini.",
      });
    }
  }

  get currentTrack() {
    return this.queue[this.currentIndex] || null;
  }

  get isPlaying() {
    if (this.mode === "embed") return this.ytPlaying;
    return !this.audio.paused && !this.audio.ended && this.audio.readyState > 0;
  }

  get isPaused() {
    if (this.mode === "embed") return !this.ytPlaying;
    return this.audio.paused;
  }

  get currentTime() {
    if (this.mode === "embed" && this.ytPlayer && this.ytReady) {
      try {
        return Number(this.ytPlayer.getCurrentTime()) || 0;
      } catch {
        return 0;
      }
    }
    return this.audio.currentTime || 0;
  }

  get duration() {
    if (this.mode === "embed" && this.ytPlayer && this.ytReady) {
      try {
        const d = Number(this.ytPlayer.getDuration());
        if (Number.isFinite(d) && d > 0) return d;
      } catch {
        // Fall back to track metadata duration.
      }
    }
    if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
      return this.audio.duration;
    }
    return this.currentTrack ? this.currentTrack.duration_sec || 0 : 0;
  }

  get volume() {
    return this.audio.volume;
  }

  playList(tracks, startIndex = 0) {
    if (!Array.isArray(tracks) || tracks.length === 0) return;
    // Unlock AudioContext synchronously inside the user click gesture before any async fetch.
    this.ensureWebAudio();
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
    }
    this.emit("queue");
  }

  playAt(index) {
    if (index < 0 || index >= this.queue.length) return;
    this.ensureWebAudio();
    this.currentIndex = index;
    this.loadCurrent(true);
    this.emit("queue");
  }

  removeFromQueue(index) {
    if (index < 0 || index >= this.queue.length) return;
    const removingCurrent = index === this.currentIndex;
    this.queue.splice(index, 1);
    if (this.queue.length === 0) {
      this.cancelResolve();
      this.stopYoutubeEmbed();
      this.mode = "audio";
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
    } else if (removingCurrent) {
      this.currentIndex = Math.min(index, this.queue.length - 1);
      this.loadCurrent(true);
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
    this.emit("queue");
  }

  clearQueue() {
    this.cancelResolve();
    this.stopYoutubeEmbed();
    this.mode = "audio";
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
      track.embed_video_id = resolved.video_id;
      track.stream_kind = "full";
      track.fallback_preview = false;
      if (resolved.duration_sec > 0) {
        track.duration_sec = resolved.duration_sec;
      }
      return;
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

    this.cancelResolve();
    this.stopYoutubeEmbed();
    this.audio.pause();
    this.recordedCurrentPlay = false;

    const ytId = extractYoutubeId(track);
    const needsResolve =
      Boolean(ytId) || (track.stream_kind === "preview" && !track.fallback_preview);

    if (needsResolve) {
      const key = resolveKey(track);
      const cached = this.resolvedCache.get(key);
      if (cached) {
        this.applyResolvedToTrack(track, cached);
      } else if (autoplay) {
        this.resolving = true;
        this.resolveAbort = new AbortController();
        const { signal } = this.resolveAbort;
        this.emit("track", { track });
        this.emit("state");

        try {
          const resolved = await api.resolveFull(track.artist, track.title, ytId, signal);
          if (signal.aborted || this.currentTrack !== track) return;
          this.resolvedCache.set(key, resolved);
          this.applyResolvedToTrack(track, resolved);
          this.resolving = false;
        } catch (err) {
          if (err && err.name === "AbortError") return;
          if (this.currentTrack !== track) return;
          this.resolving = false;
          if (ytId) {
            track.embed_video_id = ytId;
          } else {
            track.fallback_preview = true;
            this.emit("error", {
              message: "Audio penuh tidak ditemukan, memutar pratinjau 30 detik.",
            });
          }
        }
      }
    }

    if (track.embed_video_id) {
      this.updateMediaSession(track);
      this.emit("track", { track });
      await this.startYoutubeEmbed(track.embed_video_id, autoplay);
      if (autoplay) this.prefetchNext();
      return;
    }

    this.mode = "audio";
    this.audio.src = api.resolveUrl(track.audio_url);
    this.audio.playbackRate = this.playbackRate;
    this.audio.load();
    this.updateMediaSession(track);
    this.emit("track", { track });
    if (autoplay) {
      this.play();
      this.prefetchNext();
    }
  }

  prefetchNext() {
    const nextTrack = this.queue[this.currentIndex + 1];
    if (!nextTrack) return;
    const ytId = extractYoutubeId(nextTrack);
    const shouldPrefetch =
      Boolean(ytId) || (nextTrack.stream_kind === "preview" && !nextTrack.fallback_preview);
    if (!shouldPrefetch) return;

    const key = resolveKey(nextTrack);
    if (this.resolvedCache.has(key) || this.inflightPrefetch.has(key)) return;
    this.inflightPrefetch.add(key);
    api
      .resolveFull(nextTrack.artist, nextTrack.title, ytId)
      .then((resolved) => {
        this.resolvedCache.set(key, resolved);
        this.applyResolvedToTrack(nextTrack, resolved);
        this.emit("queue");
      })
      .catch(() => {
        // Prefetch failures are handled on demand if the track is actually played.
      })
      .finally(() => {
        this.inflightPrefetch.delete(key);
      });
  }

  play() {
    if (!this.currentTrack || this.resolving) return;
    if (this.mode === "embed") {
      if (this.ytPlayer && this.ytReady) {
        this.ytPlayer.playVideo();
      } else if (this.currentTrack.embed_video_id) {
        this.startYoutubeEmbed(this.currentTrack.embed_video_id, true);
      }
      return;
    }
    this.ensureWebAudio();
    this.audio
      .play()
      .then(() => {
        if (!this.recordedCurrentPlay) {
          this.recordedCurrentPlay = true;
          store.recordPlay(this.currentTrack);
        }
        this.emit("state");
      })
      .catch(() => {
        this.emit("state");
      });
  }

  pause() {
    if (this.mode === "embed") {
      if (this.ytPlayer && this.ytReady) {
        this.ytPlayer.pauseVideo();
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
    if (this.isPaused) {
      this.play();
    } else {
      this.pause();
    }
  }

  seek(seconds) {
    const dur = this.duration;
    if (!Number.isFinite(dur) || dur <= 0) return;
    const clamped = Math.max(0, Math.min(dur, seconds));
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
    if (this.mode === "audio") {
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
    this.ensureWebAudio();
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
    this.ensureWebAudio();
    const gains = [...store.state.eqGains];
    gains[index] = Math.max(-12, Math.min(12, Number(gainDb) || 0));
    this.applyFilterGain(index, gains[index]);
    store.setEq("Kustom", gains);
    this.emit("eq");
  }

  applyEqPreset(name) {
    const preset = EQ_PRESETS[name];
    if (!preset) return;
    this.ensureWebAudio();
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
    if (this.mode === "embed") {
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
    if (this.mode === "embed") {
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
        album: track.album,
        artwork: track.artwork
          ? [{ src: track.artwork, sizes: "512x512", type: "image/jpeg" }]
          : [],
      });
      navigator.mediaSession.setActionHandler("play", () => this.play());
      navigator.mediaSession.setActionHandler("pause", () => this.pause());
      navigator.mediaSession.setActionHandler("previoustrack", () => this.prev());
      navigator.mediaSession.setActionHandler("nexttrack", () => this.next());
    } catch {
      // Ignore MediaSession failures on unsupported platforms.
    }
  }
}

export const audioEngine = new AudioEngine();
