import Foundation
import UIKit
import AVFoundation
import MediaPlayer
import Capacitor

private struct OcifyTrackItem {
    var id: String
    var title: String
    var artist: String
    var album: String
    var artwork: String
    var audioUrl: String
    var previewUrl: String
    var videoId: String
    var streamKind: String
    var durationSec: Double

    static func from(_ dict: [String: Any]) -> OcifyTrackItem {
        let id = (dict["id"] as? String) ?? ""
        let title = (dict["title"] as? String) ?? "Tanpa Judul"
        let artist = (dict["artist"] as? String) ?? "Ocify Music"
        let album = (dict["album"] as? String) ?? "Ocify Music"
        let artwork = (dict["artwork"] as? String) ?? ""
        let audioUrl = (dict["audioUrl"] as? String) ?? (dict["audio_url"] as? String) ?? ""
        let previewUrl = (dict["previewUrl"] as? String) ?? (dict["preview_url"] as? String) ?? ""
        var videoId = (dict["videoId"] as? String) ?? (dict["embed_video_id"] as? String) ?? ""
        if videoId.isEmpty && id.hasPrefix("yt:") {
            videoId = String(id.dropFirst(3))
        }
        let streamKind = (dict["streamKind"] as? String) ?? (dict["stream_kind"] as? String) ?? "full"
        let durationSec: Double
        if let d = dict["durationSec"] as? Double {
            durationSec = d
        } else if let d = dict["duration_sec"] as? Double {
            durationSec = d
        } else if let d = dict["durationSec"] as? Int {
            durationSec = Double(d)
        } else if let d = dict["duration_sec"] as? Int {
            durationSec = Double(d)
        } else {
            durationSec = 0
        }
        return OcifyTrackItem(
            id: id,
            title: title,
            artist: artist,
            album: album.isEmpty ? "Ocify Music" : album,
            artwork: artwork,
            audioUrl: audioUrl,
            previewUrl: previewUrl,
            videoId: videoId,
            streamKind: streamKind,
            durationSec: durationSec
        )
    }
}

private struct ResolvedNativeStream {
    let url: URL
    let headers: [String: String]
    let mimeType: String?
    let durationSec: Double
    let streamKind: String
    let fromCache: Bool
    let fallbackUrl: URL?
    let fallbackMimeType: String?
}

private struct CachedYtStream {
    let url: URL
    let headers: [String: String]
    let mimeType: String?
    let durationSec: Double
    let expiresAt: Date
    let fallbackUrl: URL?
    let fallbackMimeType: String?
}

@objc(OcifyNativeAudioPlugin)
public class OcifyNativeAudioPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "OcifyNativeAudioPlugin"
    public let jsName = "OcifyNativeAudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "playTrack", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "updateQueue", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pause", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "seek", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "next", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "prev", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setVolume", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getState", returnType: CAPPluginReturnPromise)
    ]

    private let visionClientUA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15"
    private let iosClientUA = "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)"
    private let vrClientUA = "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip"
    private var cachedVisitorId: String = ""
    private var visitorIdExpiresAt: Date = .distantPast
    private let visitorLock = NSLock()

    private lazy var session: URLSession = {
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 6
        config.timeoutIntervalForResource = 12
        config.waitsForConnectivity = true
        return URLSession(configuration: config)
    }()

    private var player: AVPlayer = AVPlayer()
    private var timeObserverToken: Any?
    private var timeControlObservation: NSKeyValueObservation?
    private var itemStatusObservation: NSKeyValueObservation?
    private var itemEndObserver: NSObjectProtocol?
    private var itemFailObserver: NSObjectProtocol?
    private var notificationObservers: [NSObjectProtocol] = []

    private var queue: [OcifyTrackItem] = []
    private var currentIndex: Int = -1
    private var repeatMode: String = "off"
    private var shuffleEnabled: Bool = false
    private var apiBaseUrl: String = "https://ocify-music.vercel.app"

    private var loadToken: Int = 0
    private var wantPlay: Bool = false
    private var isBuffering: Bool = false
    private var isPlayingNow: Bool = false
    private var wasPlayingBeforeInterruption: Bool = false
    private var fallbackStage: Int = 0
    private var activeStreamKind: String = "full"
    private var currentVolume: Float = 0.85

    private var ytUrlCache: [String: CachedYtStream] = [:]
    private let cacheLock = NSLock()
    private let artworkCache = NSCache<NSString, UIImage>()
    private var currentArtworkTrackId: String = ""
    private var currentArtworkImage: UIImage?
    private var transitionBgTask: UIBackgroundTaskIdentifier = .invalid
    private var remoteCommandsConfigured: Bool = false

    private func getCachedYt(_ videoId: String) -> CachedYtStream? {
        cacheLock.lock()
        defer { cacheLock.unlock() }
        if let cached = ytUrlCache[videoId], cached.expiresAt > Date() {
            return cached
        }
        return nil
    }

    private func setCachedYt(_ videoId: String, _ stream: CachedYtStream) {
        cacheLock.lock()
        defer { cacheLock.unlock() }
        ytUrlCache[videoId] = stream
    }

    private func removeCachedYt(_ videoId: String) {
        cacheLock.lock()
        defer { cacheLock.unlock() }
        ytUrlCache.removeValue(forKey: videoId)
    }

    override public func load() {
        super.load()
        DispatchQueue.main.async { [weak self] in
            self?.setupAudioEngine()
        }
    }

    deinit {
        if let token = timeObserverToken {
            player.removeTimeObserver(token)
        }
        itemStatusObservation?.invalidate()
        timeControlObservation?.invalidate()
        if let obs = itemEndObserver { NotificationCenter.default.removeObserver(obs) }
        if let obs = itemFailObserver { NotificationCenter.default.removeObserver(obs) }
        for obs in notificationObservers {
            NotificationCenter.default.removeObserver(obs)
        }
    }

    // MARK: - Engine Setup

    private func setupAudioEngine() {
        configureAudioSession(active: true)

        player.automaticallyWaitsToMinimizeStalling = true
        player.allowsExternalPlayback = false
        player.actionAtItemEnd = .none
        player.volume = currentVolume

        setupRemoteCommandCenter()
        setupSessionNotifications()
        setupPlayerObservers()
        fetchVisitorIdIfNeeded { _ in }
    }

    private func configureAudioSession(active: Bool) {
        let audioSession = AVAudioSession.sharedInstance()
        do {
            try audioSession.setCategory(.playback, mode: .default, options: [])
            if active {
                try audioSession.setActive(true)
            }
            UIApplication.shared.beginReceivingRemoteControlEvents()
        } catch {
            CAPLog.print("OcifyNativeAudio AVAudioSession error: \(error.localizedDescription)")
        }
    }

    private func setupPlayerObservers() {
        timeControlObservation?.invalidate()
        timeControlObservation = player.observe(\.timeControlStatus, options: [.new]) { [weak self] player, _ in
            DispatchQueue.main.async {
                guard let self = self else { return }
                switch player.timeControlStatus {
                case .playing:
                    self.isPlayingNow = true
                    self.isBuffering = false
                    self.endBackgroundTransitionTask()
                    self.updateNowPlayingInfo()
                    self.emitState()
                    self.prefetchNextTrack()
                case .waitingToPlayAtSpecifiedRate:
                    self.isPlayingNow = false
                    self.isBuffering = self.wantPlay
                    self.updateNowPlayingInfo()
                    self.emitState()
                case .paused:
                    self.isPlayingNow = false
                    if !self.wantPlay {
                        self.isBuffering = false
                    }
                    self.updateNowPlayingInfo()
                    self.emitState()
                @unknown default:
                    break
                }
            }
        }

        if let existing = timeObserverToken {
            player.removeTimeObserver(existing)
        }
        let interval = CMTime(seconds: 0.5, preferredTimescale: 600)
        timeObserverToken = player.addPeriodicTimeObserver(forInterval: interval, queue: .main) { [weak self] _ in
            guard let self = self else { return }
            let cur = self.currentPlaybackTime()
            let dur = self.currentPlaybackDuration()
            if self.isBuffering && cur > 0.05 && self.player.timeControlStatus == .playing {
                self.isBuffering = false
                self.isPlayingNow = true
                self.updateNowPlayingInfo()
                self.emitState()
            }
            if UIApplication.shared.applicationState != .background {
                self.emitTime(currentTime: cur, duration: dur)
            }
        }
    }

    private func setupSessionNotifications() {
        for obs in notificationObservers {
            NotificationCenter.default.removeObserver(obs)
        }
        notificationObservers.removeAll()

        let nc = NotificationCenter.default
        notificationObservers.append(
            nc.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
                self?.handleAudioInterruption(note)
            }
        )
        notificationObservers.append(
            nc.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] note in
                self?.handleRouteChange(note)
            }
        )
        notificationObservers.append(
            nc.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: .main) { [weak self] _ in
                self?.configureAudioSession(active: true)
            }
        )
        notificationObservers.append(
            nc.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
                guard let self = self else { return }
                self.emitState()
                self.emitTime(currentTime: self.currentPlaybackTime(), duration: self.currentPlaybackDuration())
            }
        )
    }

    private func handleAudioInterruption(_ notification: Notification) {
        guard
            let info = notification.userInfo,
            let typeVal = info[AVAudioSessionInterruptionTypeKey] as? UInt,
            let type = AVAudioSession.InterruptionType(rawValue: typeVal)
        else { return }

        if type == .began {
            wasPlayingBeforeInterruption = isPlayingNow || wantPlay
            player.pause()
            isPlayingNow = false
            isBuffering = false
            updateNowPlayingInfo()
            emitState()
        } else if type == .ended {
            configureAudioSession(active: true)
            let optionsVal = (info[AVAudioSessionInterruptionOptionKey] as? UInt) ?? 0
            let options = AVAudioSession.InterruptionOptions(rawValue: optionsVal)
            if options.contains(.shouldResume) && wasPlayingBeforeInterruption {
                wantPlay = true
                player.play()
                updateNowPlayingInfo()
                emitState()
            }
            wasPlayingBeforeInterruption = false
        }
    }

    private func handleRouteChange(_ notification: Notification) {
        guard
            let info = notification.userInfo,
            let reasonVal = info[AVAudioSessionRouteChangeReasonKey] as? UInt,
            let reason = AVAudioSession.RouteChangeReason(rawValue: reasonVal)
        else { return }

        if reason == .oldDeviceUnavailable {
            wantPlay = false
            isBuffering = false
            isPlayingNow = false
            player.pause()
            updateNowPlayingInfo()
            emitState()
        }
    }

    private func setupRemoteCommandCenter() {
        if remoteCommandsConfigured { return }
        remoteCommandsConfigured = true
        let center = MPRemoteCommandCenter.shared()

        center.playCommand.isEnabled = true
        center.playCommand.addTarget { [weak self] _ in
            guard let self = self else { return .commandFailed }
            self.resumePlayback()
            return .success
        }

        center.pauseCommand.isEnabled = true
        center.pauseCommand.addTarget { [weak self] _ in
            guard let self = self else { return .commandFailed }
            self.pausePlayback()
            return .success
        }

        center.togglePlayPauseCommand.isEnabled = true
        center.togglePlayPauseCommand.addTarget { [weak self] _ in
            guard let self = self else { return .commandFailed }
            if self.isPlayingNow {
                self.pausePlayback()
            } else {
                self.resumePlayback()
            }
            return .success
        }

        center.nextTrackCommand.isEnabled = true
        center.nextTrackCommand.addTarget { [weak self] _ in
            guard let self = self else { return .commandFailed }
            self.advanceToNext(manual: true)
            return .success
        }

        center.previousTrackCommand.isEnabled = true
        center.previousTrackCommand.addTarget { [weak self] _ in
            guard let self = self else { return .commandFailed }
            self.goToPrevious()
            return .success
        }

        center.changePlaybackPositionCommand.isEnabled = true
        center.changePlaybackPositionCommand.addTarget { [weak self] event in
            guard let self = self, let posEvent = event as? MPChangePlaybackPositionCommandEvent else {
                return .commandFailed
            }
            self.seekTo(seconds: posEvent.positionTime)
            return .success
        }
    }

    // MARK: - Background Transition Guard

    private func beginBackgroundTransitionTask() {
        endBackgroundTransitionTask()
        transitionBgTask = UIApplication.shared.beginBackgroundTask(withName: "OcifyTrackTransition") { [weak self] in
            self?.endBackgroundTransitionTask()
        }
    }

    private func endBackgroundTransitionTask() {
        if transitionBgTask != .invalid {
            let id = transitionBgTask
            transitionBgTask = .invalid
            UIApplication.shared.endBackgroundTask(id)
        }
    }

    // MARK: - Plugin Methods (Exposed to JS)

    @objc func playTrack(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve()
                return
            }
            if let base = call.getString("apiBaseUrl"), !base.isEmpty {
                self.apiBaseUrl = base.hasSuffix("/") ? String(base.dropLast()) : base
            }
            if let rawQueue = call.options["queue"] as? [[String: Any]] {
                self.queue = rawQueue.map { OcifyTrackItem.from($0) }
            }
            if let idx = call.getInt("index") {
                self.currentIndex = idx
            }
            if let rep = call.getString("repeatMode"), !rep.isEmpty {
                self.repeatMode = rep
            }
            if let shuf = call.getBool("shuffle") {
                self.shuffleEnabled = shuf
            }
            if let vol = call.getFloat("volume") {
                self.currentVolume = max(0, min(1, vol))
                self.player.volume = self.currentVolume
            }
            let autoplay = call.getBool("autoplay") ?? true
            self.loadCurrentTrack(autoplay: autoplay)
            call.resolve(self.currentStatePayload())
        }
    }

    @objc func updateQueue(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve()
                return
            }
            if let rawQueue = call.options["queue"] as? [[String: Any]] {
                self.queue = rawQueue.map { OcifyTrackItem.from($0) }
            }
            if let idx = call.getInt("index") {
                self.currentIndex = idx
            }
            if let rep = call.getString("repeatMode"), !rep.isEmpty {
                self.repeatMode = rep
            }
            if let shuf = call.getBool("shuffle") {
                self.shuffleEnabled = shuf
            }
            self.prefetchNextTrack()
            call.resolve(self.currentStatePayload())
        }
    }

    @objc func play(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve()
                return
            }
            self.resumePlayback()
            call.resolve(self.currentStatePayload())
        }
    }

    @objc func pause(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve()
                return
            }
            self.pausePlayback()
            call.resolve(self.currentStatePayload())
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve()
                return
            }
            self.stopPlayback()
            call.resolve(self.currentStatePayload())
        }
    }

    @objc func seek(_ call: CAPPluginCall) {
        let seconds = call.getDouble("seconds") ?? 0
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve()
                return
            }
            self.seekTo(seconds: seconds)
            call.resolve(self.currentStatePayload())
        }
    }

    @objc func next(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve()
                return
            }
            self.advanceToNext(manual: true)
            call.resolve(self.currentStatePayload())
        }
    }

    @objc func prev(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve()
                return
            }
            self.goToPrevious()
            call.resolve(self.currentStatePayload())
        }
    }

    @objc func setVolume(_ call: CAPPluginCall) {
        let vol = call.getFloat("volume") ?? 1.0
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve()
                return
            }
            self.currentVolume = max(0, min(1, vol))
            self.player.volume = self.currentVolume
            call.resolve(["volume": self.currentVolume])
        }
    }

    @objc func getState(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve()
                return
            }
            call.resolve(self.currentStatePayload())
        }
    }

    // MARK: - Playback Core

    private var currentTrack: OcifyTrackItem? {
        guard currentIndex >= 0 && currentIndex < queue.count else { return nil }
        return queue[currentIndex]
    }

    private func resumePlayback() {
        configureAudioSession(active: true)
        wantPlay = true
        if player.currentItem == nil {
            if currentTrack != nil {
                loadCurrentTrack(autoplay: true)
            }
            return
        }
        isBuffering = player.currentItem?.status != .readyToPlay
        player.play()
        updateNowPlayingInfo()
        emitState()
    }

    private func pausePlayback() {
        wantPlay = false
        isBuffering = false
        isPlayingNow = false
        player.pause()
        endBackgroundTransitionTask()
        updateNowPlayingInfo()
        emitState()
    }

    private func stopPlayback() {
        loadToken += 1
        wantPlay = false
        isBuffering = false
        isPlayingNow = false
        detachItemObservers()
        player.pause()
        player.replaceCurrentItem(with: nil)
        queue = []
        currentIndex = -1
        currentArtworkTrackId = ""
        currentArtworkImage = nil
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        endBackgroundTransitionTask()
        emitState()
    }

    private func seekTo(seconds: Double) {
        let dur = currentPlaybackDuration()
        let clamped = dur > 0 ? max(0, min(dur, seconds)) : max(0, seconds)
        let target = CMTime(seconds: clamped, preferredTimescale: 600)
        player.seek(to: target, toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
            DispatchQueue.main.async {
                guard let self = self else { return }
                self.emitTime(currentTime: clamped, duration: self.currentPlaybackDuration())
                self.syncNowPlayingElapsedTime(currentTime: clamped, duration: self.currentPlaybackDuration())
            }
        }
    }

    private func advanceToNext(manual: Bool) {
        guard !queue.isEmpty else { return }
        if !manual && repeatMode == "one" {
            seekTo(seconds: 0)
            resumePlayback()
            return
        }

        if shuffleEnabled && queue.count > 1 {
            var nextIdx = currentIndex
            var attempts = 0
            while nextIdx == currentIndex && attempts < 12 {
                nextIdx = Int.random(in: 0..<queue.count)
                attempts += 1
            }
            currentIndex = nextIdx
            loadCurrentTrack(autoplay: true)
            emitTrackChanged()
            return
        }

        if currentIndex + 1 < queue.count {
            currentIndex += 1
            loadCurrentTrack(autoplay: true)
            emitTrackChanged()
        } else if repeatMode == "all" {
            currentIndex = 0
            loadCurrentTrack(autoplay: true)
            emitTrackChanged()
        } else {
            pausePlayback()
        }
    }

    private func goToPrevious() {
        guard !queue.isEmpty else { return }
        if currentPlaybackTime() > 3.0 {
            seekTo(seconds: 0)
            return
        }
        if currentIndex > 0 {
            currentIndex -= 1
            loadCurrentTrack(autoplay: true)
            emitTrackChanged()
        } else if repeatMode == "all" {
            currentIndex = queue.count - 1
            loadCurrentTrack(autoplay: true)
            emitTrackChanged()
        } else {
            seekTo(seconds: 0)
        }
    }

    private func detachItemObservers() {
        itemStatusObservation?.invalidate()
        itemStatusObservation = nil
        if let obs = itemEndObserver {
            NotificationCenter.default.removeObserver(obs)
            itemEndObserver = nil
        }
        if let obs = itemFailObserver {
            NotificationCenter.default.removeObserver(obs)
            itemFailObserver = nil
        }
    }

    private func loadCurrentTrack(autoplay: Bool) {
        guard let track = currentTrack else { return }
        loadToken += 1
        let token = loadToken
        fallbackStage = 0
        wantPlay = autoplay
        isBuffering = autoplay
        isPlayingNow = false
        activeStreamKind = track.streamKind

        configureAudioSession(active: true)
        beginBackgroundTransitionTask()
        detachItemObservers()
        player.pause()
        updateNowPlayingInfo(resetTime: true)
        fetchArtworkIfNeeded(for: track)
        emitState()

        resolveStream(for: track, forceRefreshYoutube: false) { [weak self] resolved in
            DispatchQueue.main.async {
                guard let self = self, token == self.loadToken else { return }
                guard let stream = resolved else {
                    self.isBuffering = false
                    self.wantPlay = false
                    self.endBackgroundTransitionTask()
                    self.emitState()
                    self.notifyListeners("error", data: [
                        "message": "Audio gagal dimuat untuk lagu ini. Coba putar ulang atau lanjut ke lagu berikutnya."
                    ])
                    return
                }

                self.activeStreamKind = stream.streamKind
                if stream.durationSec > 0 && self.currentIndex >= 0 && self.currentIndex < self.queue.count {
                    self.queue[self.currentIndex].durationSec = stream.durationSec
                }
                self.startAVPlayer(with: stream, track: track, token: token, autoplay: autoplay)
            }
        }
    }

    private func startAVPlayer(with stream: ResolvedNativeStream, track: OcifyTrackItem, token: Int, autoplay: Bool) {
        var options: [String: Any] = [:]
        if !stream.headers.isEmpty {
            options["AVURLAssetHTTPHeaderFieldsKey"] = stream.headers
        }
        if #available(iOS 17.0, *), let mime = stream.mimeType, !mime.isEmpty {
            options[AVURLAssetOverrideMIMETypeKey] = mime
        }

        let asset = AVURLAsset(url: stream.url, options: options.isEmpty ? nil : options)
        let item = AVPlayerItem(asset: asset)
        item.preferredForwardBufferDuration = 2.0

        detachItemObservers()

        itemStatusObservation = item.observe(\.status, options: [.new]) { [weak self] observedItem, _ in
            DispatchQueue.main.async {
                guard let self = self, token == self.loadToken else { return }
                switch observedItem.status {
                case .readyToPlay:
                    let dur = self.currentPlaybackDuration()
                    if dur > 0 && self.currentIndex >= 0 && self.currentIndex < self.queue.count {
                        self.queue[self.currentIndex].durationSec = dur
                    }
                    self.updateNowPlayingInfo()
                    if self.wantPlay {
                        self.configureAudioSession(active: true)
                        self.player.playImmediately(atRate: 1.0)
                    } else {
                        self.isBuffering = false
                    }
                    self.emitState()
                    self.emitTime(currentTime: self.currentPlaybackTime(), duration: dur)
                case .failed:
                    self.handleItemFailure(track: track, stream: stream, token: token, error: observedItem.error)
                case .unknown:
                    break
                @unknown default:
                    break
                }
            }
        }

        let nc = NotificationCenter.default
        itemEndObserver = nc.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: item, queue: .main) { [weak self] _ in
            guard let self = self, token == self.loadToken else { return }
            self.isPlayingNow = false
            self.isBuffering = false
            self.advanceToNext(manual: false)
        }
        itemFailObserver = nc.addObserver(forName: .AVPlayerItemFailedToPlayToEndTime, object: item, queue: .main) { [weak self] note in
            guard let self = self, token == self.loadToken else { return }
            let err = note.userInfo?[AVPlayerItemFailedToPlayToEndTimeErrorKey] as? Error
            self.handleItemFailure(track: track, stream: stream, token: token, error: err)
        }

        player.replaceCurrentItem(with: item)
        player.volume = currentVolume
        if autoplay {
            configureAudioSession(active: true)
            player.play()
        }
        emitTrackChanged()
    }

    private func handleItemFailure(track: OcifyTrackItem, stream: ResolvedNativeStream, token: Int, error: Error?) {
        CAPLog.print("OcifyNativeAudio item failed (stage \(fallbackStage)): \(error?.localizedDescription ?? "unknown")")

        // Stage 0 -> 1: If a cached YouTube URL expired, clear cache and force a fresh VISIONOS resolve.
        if fallbackStage == 0 && !track.videoId.isEmpty && stream.fromCache {
            fallbackStage = 1
            removeCachedYt(track.videoId)
            resolveStream(for: track, forceRefreshYoutube: true) { [weak self] fresh in
                DispatchQueue.main.async {
                    guard let self = self, token == self.loadToken else { return }
                    if let fresh = fresh {
                        self.startAVPlayer(with: fresh, track: track, token: token, autoplay: self.wantPlay)
                        return
                    }
                    self.fallbackToPreviewOrStop(track: track, token: token)
                }
            }
            return
        }

        // Stage < 2: If VISIONOS HLS failed, immediately try the direct on-device VISIONOS itag=140 audio/mp4 URL.
        if fallbackStage < 2, let directFallback = stream.fallbackUrl, directFallback != stream.url {
            fallbackStage = 2
            let directStream = ResolvedNativeStream(
                url: directFallback,
                headers: [:],
                mimeType: stream.fallbackMimeType ?? "audio/mp4",
                durationSec: stream.durationSec > 0 ? stream.durationSec : track.durationSec,
                streamKind: "full",
                fromCache: false,
                fallbackUrl: nil,
                fallbackMimeType: nil
            )
            startAVPlayer(with: directStream, track: track, token: token, autoplay: wantPlay)
            return
        }

        // Stage < 3: Try the Vercel /api/stream/yt proxy if not already using it.
        if fallbackStage < 3,
           !track.videoId.isEmpty,
           let proxyUrl = normalizeUrl("/api/stream/yt/\(track.videoId)"),
           stream.url.absoluteString != proxyUrl.absoluteString {
            fallbackStage = 3
            let proxyStream = ResolvedNativeStream(
                url: proxyUrl,
                headers: [:],
                mimeType: "audio/mp4",
                durationSec: track.durationSec,
                streamKind: "full",
                fromCache: false,
                fallbackUrl: nil,
                fallbackMimeType: nil
            )
            startAVPlayer(with: proxyStream, track: track, token: token, autoplay: wantPlay)
            return
        }

        // Stage < 4: Absolute final fallback to previewUrl (only if every full-track route failed).
        if fallbackStage < 4 {
            fallbackStage = 4
            fallbackToPreviewOrStop(track: track, token: token)
            return
        }

        isBuffering = false
        isPlayingNow = false
        wantPlay = false
        endBackgroundTransitionTask()
        emitState()
        notifyListeners("error", data: [
            "message": "Koneksi audio terputus. Coba ketuk Putar sekali lagi atau ganti lagu."
        ])
    }

    private func fallbackToPreviewOrStop(track: OcifyTrackItem, token: Int) {
        if !track.previewUrl.isEmpty, let previewUrl = normalizeUrl(track.previewUrl) {
            let fallbackStream = ResolvedNativeStream(
                url: previewUrl,
                headers: [:],
                mimeType: inferMimeType(for: previewUrl),
                durationSec: track.durationSec > 0 ? min(track.durationSec, 30) : 30,
                streamKind: "preview",
                fromCache: false,
                fallbackUrl: nil,
                fallbackMimeType: nil
            )
            activeStreamKind = "preview"
            startAVPlayer(with: fallbackStream, track: track, token: token, autoplay: wantPlay)
            return
        }

        isBuffering = false
        isPlayingNow = false
        wantPlay = false
        endBackgroundTransitionTask()
        emitState()
        notifyListeners("error", data: [
            "message": "Audio gagal diputar untuk lagu ini. Coba lanjut ke lagu berikutnya."
        ])
    }

    // MARK: - On-Device Audio Resolution (Residential IP YouTube InnerTube + Ocify API)

    private func isValidYoutubeVideoId(_ vid: String) -> Bool {
        let trimmed = vid.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.count >= 6 && trimmed.count <= 20 else { return false }
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")
        return trimmed.unicodeScalars.allSatisfy { allowed.contains($0) }
    }

    private func resolveStream(for track: OcifyTrackItem, forceRefreshYoutube: Bool, completion: @escaping (ResolvedNativeStream?) -> Void) {
        if isValidYoutubeVideoId(track.videoId) {
            resolveYoutubeAudioOnDevice(videoId: track.videoId, forceRefresh: forceRefreshYoutube) { [weak self] ytStream in
                guard let self = self else { return }
                if let ytStream = ytStream {
                    completion(ytStream)
                    return
                }
                if let proxyUrl = self.normalizeUrl("/api/stream/yt/\(track.videoId)") {
                    completion(ResolvedNativeStream(
                        url: proxyUrl,
                        headers: [:],
                        mimeType: "audio/mp4",
                        durationSec: track.durationSec,
                        streamKind: "full",
                        fromCache: false,
                        fallbackUrl: nil,
                        fallbackMimeType: nil
                    ))
                    return
                }
                if !track.previewUrl.isEmpty, let prevUrl = self.normalizeUrl(track.previewUrl) {
                    completion(ResolvedNativeStream(
                        url: prevUrl,
                        headers: [:],
                        mimeType: self.inferMimeType(for: prevUrl),
                        durationSec: 30,
                        streamKind: "preview",
                        fromCache: false,
                        fallbackUrl: nil,
                        fallbackMimeType: nil
                    ))
                    return
                }
                completion(nil)
            }
            return
        }

        // Mainstream iTunes/Deezer track with preview only: resolve full video_id via Ocify API (works even when screen is locked).
        if track.streamKind == "preview" && !track.title.isEmpty {
            resolveFullViaOcifyApi(artist: track.artist, title: track.title) { [weak self] resolvedVideoId, resolvedAudioUrl, resolvedDur in
                guard let self = self else { return }
                if let vid = resolvedVideoId, self.isValidYoutubeVideoId(vid) {
                    DispatchQueue.main.async {
                        if let idx = self.queue.firstIndex(where: { $0.id == track.id }) {
                            self.queue[idx].videoId = vid
                            self.queue[idx].streamKind = "full"
                            if resolvedDur > 0 {
                                self.queue[idx].durationSec = resolvedDur
                            }
                        }
                    }
                    var updated = track
                    updated.videoId = vid
                    updated.streamKind = "full"
                    if resolvedDur > 0 { updated.durationSec = resolvedDur }
                    self.resolveStream(for: updated, forceRefreshYoutube: false, completion: completion)
                    return
                }
                if let audioUrlStr = resolvedAudioUrl, !audioUrlStr.isEmpty, let directUrl = self.normalizeUrl(audioUrlStr) {
                    completion(ResolvedNativeStream(
                        url: directUrl,
                        headers: [:],
                        mimeType: self.inferMimeType(for: directUrl),
                        durationSec: resolvedDur > 0 ? resolvedDur : track.durationSec,
                        streamKind: "full",
                        fromCache: false,
                        fallbackUrl: nil,
                        fallbackMimeType: nil
                    ))
                    return
                }
                if let fallback = self.normalizeUrl(!track.previewUrl.isEmpty ? track.previewUrl : track.audioUrl) {
                    completion(ResolvedNativeStream(
                        url: fallback,
                        headers: [:],
                        mimeType: self.inferMimeType(for: fallback),
                        durationSec: track.durationSec,
                        streamKind: "preview",
                        fromCache: false,
                        fallbackUrl: nil,
                        fallbackMimeType: nil
                    ))
                    return
                }
                completion(nil)
            }
            return
        }

        // Direct audio URL (Audius full tracks or pre-resolved endpoints).
        let raw = !track.audioUrl.isEmpty ? track.audioUrl : track.previewUrl
        if let directUrl = normalizeUrl(raw) {
            completion(ResolvedNativeStream(
                url: directUrl,
                headers: [:],
                mimeType: inferMimeType(for: directUrl),
                durationSec: track.durationSec,
                streamKind: track.streamKind,
                fromCache: false,
                fallbackUrl: nil,
                fallbackMimeType: nil
            ))
            return
        }
        completion(nil)
    }

    private func fetchVisitorIdIfNeeded(forceRefresh: Bool = false, completion: @escaping (String?) -> Void) {
        visitorLock.lock()
        if !forceRefresh && !cachedVisitorId.isEmpty && visitorIdExpiresAt > Date() {
            let id = cachedVisitorId
            visitorLock.unlock()
            completion(id)
            return
        }
        visitorLock.unlock()

        guard let url = URL(string: "https://www.youtube.com/sw.js_data") else {
            completion(nil)
            return
        }
        var req = URLRequest(url: url)
        req.httpMethod = "GET"
        req.setValue(visionClientUA, forHTTPHeaderField: "User-Agent")

        session.dataTask(with: req) { [weak self] data, response, error in
            guard
                let self = self,
                error == nil,
                let http = response as? HTTPURLResponse,
                http.statusCode == 200,
                let data = data,
                let text = String(data: data, encoding: .utf8),
                let regex = try? NSRegularExpression(pattern: "\"(Cg[A-Za-z0-9_%-]{20,})\""),
                let match = regex.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)),
                let range = Range(match.range(at: 1), in: text)
            else {
                completion(nil)
                return
            }
            let vid = String(text[range])
            self.visitorLock.lock()
            self.cachedVisitorId = vid
            self.visitorIdExpiresAt = Date().addingTimeInterval(6 * 60 * 60)
            self.visitorLock.unlock()
            completion(vid)
        }.resume()
    }

    private func extractAudioOnlyHlsUrl(from masterUrl: URL, completion: @escaping (URL?) -> Void) {
        var req = URLRequest(url: masterUrl)
        req.httpMethod = "GET"
        req.timeoutInterval = 5
        session.dataTask(with: req) { data, response, error in
            guard
                error == nil,
                let http = response as? HTTPURLResponse,
                http.statusCode == 200,
                let data = data,
                let text = String(data: data, encoding: .utf8)
            else {
                completion(nil)
                return
            }
            var bestGroup = -1
            var bestUri: URL?
            let lines = text.components(separatedBy: .newlines)
            for line in lines {
                guard line.hasPrefix("#EXT-X-MEDIA:"), line.contains("TYPE=AUDIO") else { continue }
                guard let uriStart = line.range(of: "URI=\"") else { continue }
                let afterUri = line[uriStart.upperBound...]
                guard let uriEnd = afterUri.firstIndex(of: "\"") else { continue }
                let uriStr = String(afterUri[..<uriEnd])
                guard let parsed = URL(string: uriStr) else { continue }

                var groupNum = 0
                if let gStart = line.range(of: "GROUP-ID=\"") {
                    let afterG = line[gStart.upperBound...]
                    if let gEnd = afterG.firstIndex(of: "\"") {
                        groupNum = Int(afterG[..<gEnd]) ?? 0
                    }
                }
                if groupNum >= bestGroup {
                    bestGroup = groupNum
                    bestUri = parsed
                }
            }
            completion(bestUri)
        }.resume()
    }

    private func resolveYoutubeAudioOnDevice(videoId: String, forceRefresh: Bool, completion: @escaping (ResolvedNativeStream?) -> Void) {
        if !forceRefresh, let cached = getCachedYt(videoId) {
            completion(ResolvedNativeStream(
                url: cached.url,
                headers: cached.headers,
                mimeType: cached.mimeType,
                durationSec: cached.durationSec,
                streamKind: "full",
                fromCache: true,
                fallbackUrl: cached.fallbackUrl,
                fallbackMimeType: cached.fallbackMimeType
            ))
            return
        }

        // Primary: YouTube VISIONOS client + visitorId (zero GVS 403 mid-stream errors, returns Apple-native Audio-Only HLS + itag 140).
        fetchVisitorIdIfNeeded(forceRefresh: forceRefresh) { [weak self] visitorId in
            guard let self = self else { return }
            let visionPayload: [String: Any] = [
                "videoId": videoId,
                "context": [
                    "client": [
                        "clientName": "VISIONOS",
                        "clientVersion": "1.02",
                        "deviceMake": "Apple",
                        "deviceModel": "RealityDevice17,1",
                        "userAgent": self.visionClientUA,
                        "osName": "visionOS",
                        "osVersion": "26.5.23O471",
                        "hl": "en",
                        "timeZone": "UTC",
                        "utcOffsetMinutes": 0
                    ]
                ],
                "contentCheckOk": true,
                "racyCheckOk": true
            ]
            var visionHeaders: [String: String] = [
                "X-Youtube-Client-Name": "101",
                "X-Youtube-Client-Version": "1.02",
                "Origin": "https://www.youtube.com"
            ]
            if let vid = visitorId, !vid.isEmpty {
                visionHeaders["X-Goog-Visitor-Id"] = vid
            }

            self.requestInnerTube(
                videoId: videoId,
                payload: visionPayload,
                userAgent: self.visionClientUA,
                extraHeaders: visionHeaders,
                preferAudioOnlyHls: true
            ) { [weak self] visionStream in
                guard let self = self else { return }
                if let visionStream = visionStream {
                    completion(visionStream)
                    return
                }
                // Secondary fallback: ANDROID_VR client
                let vrPayload: [String: Any] = [
                    "videoId": videoId,
                    "context": [
                        "client": [
                            "clientName": "ANDROID_VR",
                            "clientVersion": "1.60.19",
                            "deviceMake": "Oculus",
                            "deviceModel": "Quest 3",
                            "osName": "Android",
                            "osVersion": "12L",
                            "hl": "en",
                            "gl": "US"
                        ]
                    ],
                    "contentCheckOk": true,
                    "racyCheckOk": true
                ]
                self.requestInnerTube(
                    videoId: videoId,
                    payload: vrPayload,
                    userAgent: self.vrClientUA,
                    extraHeaders: [:],
                    preferAudioOnlyHls: false,
                    completion: completion
                )
            }
        }
    }

    private func requestInnerTube(
        videoId: String,
        payload: [String: Any],
        userAgent: String,
        extraHeaders: [String: String],
        preferAudioOnlyHls: Bool,
        completion: @escaping (ResolvedNativeStream?) -> Void
    ) {
        guard
            let endpoint = URL(string: "https://www.youtube.com/youtubei/v1/player?prettyPrint=false"),
            let bodyData = try? JSONSerialization.data(withJSONObject: payload, options: [])
        else {
            completion(nil)
            return
        }

        var req = URLRequest(url: endpoint)
        req.httpMethod = "POST"
        req.httpBody = bodyData
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        for (k, v) in extraHeaders {
            req.setValue(v, forHTTPHeaderField: k)
        }

        session.dataTask(with: req) { [weak self] data, response, error in
            guard
                let self = self,
                error == nil,
                let http = response as? HTTPURLResponse,
                http.statusCode == 200,
                let data = data,
                let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
            else {
                completion(nil)
                return
            }

            let playability = (root["playabilityStatus"] as? [String: Any])?["status"] as? String
            guard playability == "OK" else {
                completion(nil)
                return
            }

            let streamingData = root["streamingData"] as? [String: Any]
            let videoDetails = root["videoDetails"] as? [String: Any]
            let durationSec = Double((videoDetails?["lengthSeconds"] as? String) ?? "0") ?? 0

            let adaptive = (streamingData?["adaptiveFormats"] as? [[String: Any]]) ?? []
            var mp4AudioFormats: [(url: URL, bitrate: Int, mime: String)] = []
            for fmt in adaptive {
                guard
                    let urlStr = fmt["url"] as? String,
                    let url = URL(string: urlStr),
                    let mimeRaw = fmt["mimeType"] as? String,
                    mimeRaw.hasPrefix("audio/mp4")
                else { continue }
                let bitrate = (fmt["bitrate"] as? Int) ?? Int((fmt["bitrate"] as? String) ?? "0") ?? 0
                let cleanMime = mimeRaw.components(separatedBy: ";").first ?? "audio/mp4"
                mp4AudioFormats.append((url: url, bitrate: bitrate, mime: cleanMime))
            }
            mp4AudioFormats.sort { $0.bitrate > $1.bitrate }

            // Prefer Apple-native Audio-Only HLS (.m3u8) on VISIONOS for instant start, zero 403, and instant seek even on 2-hour DJ mixes.
            if preferAudioOnlyHls,
               let hlsStr = streamingData?["hlsManifestUrl"] as? String,
               let masterUrl = URL(string: hlsStr) {
                self.extractAudioOnlyHlsUrl(from: masterUrl) { [weak self] audioHlsUrl in
                    guard let self = self else { return }
                    if let hlsUrl = audioHlsUrl {
                        let mp4Fallback = mp4AudioFormats.first
                        let cached = CachedYtStream(
                            url: hlsUrl,
                            headers: [:],
                            mimeType: nil,
                            durationSec: durationSec,
                            expiresAt: Date().addingTimeInterval(25 * 60),
                            fallbackUrl: mp4Fallback?.url,
                            fallbackMimeType: mp4Fallback?.mime
                        )
                        self.setCachedYt(videoId, cached)
                        completion(ResolvedNativeStream(
                            url: hlsUrl,
                            headers: [:],
                            mimeType: nil,
                            durationSec: durationSec,
                            streamKind: "full",
                            fromCache: false,
                            fallbackUrl: mp4Fallback?.url,
                            fallbackMimeType: mp4Fallback?.mime
                        ))
                        return
                    }
                    if let best = mp4AudioFormats.first {
                        let cached = CachedYtStream(
                            url: best.url,
                            headers: [:],
                            mimeType: best.mime,
                            durationSec: durationSec,
                            expiresAt: Date().addingTimeInterval(25 * 60),
                            fallbackUrl: nil,
                            fallbackMimeType: nil
                        )
                        self.setCachedYt(videoId, cached)
                        completion(ResolvedNativeStream(
                            url: best.url,
                            headers: [:],
                            mimeType: best.mime,
                            durationSec: durationSec,
                            streamKind: "full",
                            fromCache: false,
                            fallbackUrl: nil,
                            fallbackMimeType: nil
                        ))
                        return
                    }
                    completion(nil)
                }
                return
            }

            if let best = mp4AudioFormats.first {
                let cached = CachedYtStream(
                    url: best.url,
                    headers: [:],
                    mimeType: best.mime,
                    durationSec: durationSec,
                    expiresAt: Date().addingTimeInterval(25 * 60),
                    fallbackUrl: nil,
                    fallbackMimeType: nil
                )
                self.setCachedYt(videoId, cached)
                completion(ResolvedNativeStream(
                    url: best.url,
                    headers: [:],
                    mimeType: best.mime,
                    durationSec: durationSec,
                    streamKind: "full",
                    fromCache: false,
                    fallbackUrl: nil,
                    fallbackMimeType: nil
                ))
                return
            }

            completion(nil)
        }.resume()
    }

    private func resolveFullViaOcifyApi(
        artist: String,
        title: String,
        completion: @escaping (_ videoId: String?, _ audioUrl: String?, _ durationSec: Double) -> Void
    ) {
        var components = URLComponents(string: "\(apiBaseUrl)/api/resolve/full")
        components?.queryItems = [
            URLQueryItem(name: "artist", value: artist),
            URLQueryItem(name: "title", value: title),
            URLQueryItem(name: "native", value: "1")
        ]
        guard let url = components?.url else {
            completion(nil, nil, 0)
            return
        }

        var req = URLRequest(url: url)
        req.httpMethod = "GET"
        req.timeoutInterval = 5

        session.dataTask(with: req) { data, response, error in
            guard
                error == nil,
                let http = response as? HTTPURLResponse,
                http.statusCode == 200,
                let data = data,
                let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
            else {
                completion(nil, nil, 0)
                return
            }

            let videoId = json["video_id"] as? String
            let audioUrl = json["audio_url"] as? String
            let dur: Double
            if let d = json["duration_sec"] as? Double {
                dur = d
            } else if let d = json["duration_sec"] as? Int {
                dur = Double(d)
            } else {
                dur = 0
            }
            completion(videoId, audioUrl, dur)
        }.resume()
    }

    private func prefetchNextTrack() {
        let nextIdx = currentIndex + 1
        guard nextIdx >= 0 && nextIdx < queue.count else { return }
        let nextTrack = queue[nextIdx]
        if isValidYoutubeVideoId(nextTrack.videoId) {
            if getCachedYt(nextTrack.videoId) != nil {
                return
            }
            resolveYoutubeAudioOnDevice(videoId: nextTrack.videoId, forceRefresh: false) { _ in }
        } else if nextTrack.streamKind == "preview" && !nextTrack.title.isEmpty {
            resolveFullViaOcifyApi(artist: nextTrack.artist, title: nextTrack.title) { [weak self] vid, _, dur in
                guard let self = self, let vid = vid, self.isValidYoutubeVideoId(vid) else { return }
                DispatchQueue.main.async {
                    if nextIdx < self.queue.count && self.queue[nextIdx].id == nextTrack.id {
                        self.queue[nextIdx].videoId = vid
                        self.queue[nextIdx].streamKind = "full"
                        if dur > 0 { self.queue[nextIdx].durationSec = dur }
                    }
                }
                self.resolveYoutubeAudioOnDevice(videoId: vid, forceRefresh: false) { _ in }
            }
        }
    }

    private func normalizeUrl(_ raw: String) -> URL? {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        if trimmed.hasPrefix("http://") || trimmed.hasPrefix("https://") {
            return URL(string: trimmed)
        }
        if trimmed.hasPrefix("/") {
            return URL(string: "\(apiBaseUrl)\(trimmed)")
        }
        return URL(string: "\(apiBaseUrl)/\(trimmed)")
    }

    private func inferMimeType(for url: URL) -> String? {
        let path = url.path.lowercased()
        if path.contains("/api/stream/yt/") || path.hasSuffix(".m4a") || path.hasSuffix(".mp4") {
            return "audio/mp4"
        }
        if path.contains("/api/stream/audius/") || path.hasSuffix(".mp3") {
            return "audio/mpeg"
        }
        return nil
    }

    // MARK: - Lock Screen & Dynamic Island (MPNowPlayingInfoCenter)

    private func fetchArtworkIfNeeded(for track: OcifyTrackItem) {
        if currentArtworkTrackId == track.id && currentArtworkImage != nil {
            return
        }
        currentArtworkTrackId = track.id
        currentArtworkImage = nil

        guard !track.artwork.isEmpty, let url = normalizeUrl(track.artwork) else { return }
        let cacheKey = url.absoluteString as NSString
        if let cached = artworkCache.object(forKey: cacheKey) {
            currentArtworkImage = cached
            updateNowPlayingInfo()
            return
        }

        let trackId = track.id
        session.dataTask(with: url) { [weak self] data, _, _ in
            guard let self = self, let data = data, let image = UIImage(data: data) else { return }
            self.artworkCache.setObject(image, forKey: cacheKey)
            DispatchQueue.main.async {
                guard self.currentTrack?.id == trackId else { return }
                self.currentArtworkImage = image
                self.updateNowPlayingInfo()
            }
        }.resume()
    }

    private func updateNowPlayingInfo(resetTime: Bool = false) {
        guard let track = currentTrack else {
            MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
            return
        }
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: track.title,
            MPMediaItemPropertyArtist: track.artist,
            MPMediaItemPropertyAlbumTitle: track.album,
            MPMediaItemPropertyPlaybackDuration: currentPlaybackDuration(),
            MPNowPlayingInfoPropertyElapsedPlaybackTime: resetTime ? 0 : currentPlaybackTime(),
            MPNowPlayingInfoPropertyPlaybackRate: isPlayingNow ? 1.0 : 0.0,
            MPNowPlayingInfoPropertyDefaultPlaybackRate: 1.0
        ]
        if let image = currentArtworkImage {
            info[MPMediaItemPropertyArtwork] = MPMediaItemArtwork(boundsSize: image.size) { _ in image }
        }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }

    private func syncNowPlayingElapsedTime(currentTime: Double, duration: Double) {
        guard var info = MPNowPlayingInfoCenter.default().nowPlayingInfo else { return }
        info[MPNowPlayingInfoPropertyElapsedPlaybackTime] = currentTime
        if duration > 0 {
            info[MPMediaItemPropertyPlaybackDuration] = duration
        }
        info[MPNowPlayingInfoPropertyPlaybackRate] = isPlayingNow ? 1.0 : 0.0
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }

    // MARK: - Helpers & Event Emission

    private func currentPlaybackTime() -> Double {
        let sec = CMTimeGetSeconds(player.currentTime())
        return sec.isFinite && sec >= 0 ? sec : 0
    }

    private func currentPlaybackDuration() -> Double {
        if let item = player.currentItem {
            let sec = CMTimeGetSeconds(item.duration)
            if sec.isFinite && sec > 0 {
                return sec
            }
        }
        return currentTrack?.durationSec ?? 0
    }

    private func currentStatePayload() -> [String: Any] {
        return [
            "playing": isPlayingNow,
            "buffering": isBuffering,
            "currentTime": currentPlaybackTime(),
            "duration": currentPlaybackDuration(),
            "index": currentIndex,
            "trackId": currentTrack?.id ?? "",
            "streamKind": activeStreamKind,
            "mode": "native"
        ]
    }

    private func emitState() {
        notifyListeners("state", data: currentStatePayload())
    }

    private func emitTime(currentTime: Double, duration: Double) {
        notifyListeners("time", data: [
            "currentTime": currentTime,
            "duration": duration
        ])
    }

    private func emitTrackChanged() {
        guard let track = currentTrack else { return }
        notifyListeners("trackChanged", data: [
            "index": currentIndex,
            "trackId": track.id,
            "durationSec": currentPlaybackDuration(),
            "streamKind": activeStreamKind
        ])
    }
}
