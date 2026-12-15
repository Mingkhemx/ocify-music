# DESIGN.md: Ocify Music

## Design Read

Reading this as: lightweight web music player app for everyday listeners, in a Warm Vinyl Spatial style combining warm editorial surfaces, user-directed Apple iOS 26 Liquid Glass across floating chrome and playback surfaces, and tactile 3D vinyl-sleeve depth (full dark/light toggle), dial ENERGY 3 / RHYTHM 2 / MOTION 3.

## Identity & Character

- **Product**: Ocify, a lightweight web music player backed by a Rust (`axum`) server aggregating live charts, full-length streaming tracks, local `yt-dlp` full-audio resolution, and synced lyrics.
- **Visual Language**: Warm Vinyl Spatial. Matte warm record-shop editorial surfaces anchor dense scannable tracklists while two floating optical Liquid Glass surfaces (the detached player dock and the utility lens drawer) refract scrolling album artwork cleanly above the stage.
- **Logo (user-supplied brand asset)**: Wordmark `Ocify` paired with the user's circular orange music-note emblem (`logo/logo.png`, optimized to `web/logo.png` and `web/favicon.png`).
- **Navigation (approved under R-23)**: `Beranda`, `Cari`, `Chart Terbaru`, `Koleksi`.
- **Identity Motif**: Tactile 3D vinyl record sleeve with a sliding concentric-groove disc that extends and spins during playback, paired with optical specular rim highlights on floating playback layers.

## Dials & Levers

- **ENERGY 3 (Bold)**: High-craft 3D hero vinyl stage with interactive tilt, sliding grooved vinyl disc, adaptive stage tint, and optical Liquid Glass floating transport dock.
- **RHYTHM 2 (Consistent with deliberate breaks)**: Asymmetric 2-column 3D hero vinyl spotlight, 4-column interactive 3D release sleeves, split 2-column numbered editorial charts, and clean linear album shelf.
- **MOTION 3 (Choreographed & responsive)**: Interactive pointer 3D sleeve tilt with specular glare, vinyl disc slide-out + spin tied to playback state, cursor-tracking caustic sheen on the Liquid Glass dock, smooth route entrance, and 3D beveled peak-hold audio spectrum visualizer. All non-essential motion halts under `prefers-reduced-motion: reduce` (R-39).
- **One Focal Point**: 3D Vinyl Stage on hero/detail screens and Floating Liquid Glass Player Dock during active listening.
- **One Deliberate Accent**: Terracotta (`#E86A44` dark / `#B83B17` light) reserved strictly for primary playback trigger, active progress position, active nav marker, vinyl center spindle label, and current synced lyric line.

## Verified Palette (WCAG AA Checked via contrast-check.py)

Core palette: warm charcoal neutrals (dark) / warm cotton paper neutrals (light) + 1 terracotta accent + 1 functional stream-status green paired with text.

### Dark Mode (Default)

| Token | Hex / Value | Purpose | Verified Contrast |
| --- | --- | --- | --- |
| `--bg` | `#131110` | Main canvas (warm charcoal) | Base |
| `--surface` | `#1C1917` | Sidebar, editorial rows, cards | Base |
| `--surface-elevated` | `#262220` | Hover states, modals, inputs | Base |
| `--glass-bg` | `rgba(20, 17, 15, 0.80)` | Optical Liquid Glass dock & drawer backing | Worst-case over `#FFFFFF`: `#413F3E` |
| `--glass-text` | `#F5F0EB` | Primary text on Liquid Glass | 9.25:1 worst-case over white |
| `--glass-muted` | `#D6CDC6` | Secondary text on Liquid Glass | 6.69:1 worst-case over white |
| `--glass-accent-text` | `#FF9B7D` | Active accent label on Liquid Glass | 5.10:1 worst-case over white |
| `--text` | `#F5F0EB` | Primary copy & headings | 16.63:1 on `--bg`, 15.44:1 on `--surface` |
| `--text-muted` | `#B5ABA3` | Artist names, durations, metadata | 8.36:1 on `--bg`, 7.76:1 on `--surface`, 7.00:1 on `--surface-elevated` |
| `--accent` | `#E86A44` | Primary play CTA, seek fill, active marker | 5.90:1 with `--accent-ink` `#131110` |
| `--accent-text` | `#F28463` | Accent links & active lyric text | 7.40:1 on `--bg`, 6.88:1 on `--surface` |
| `--border-ctrl` | `#786E67` | Interactive input/button boundaries | 3.52:1 on `--surface` (WCAG 1.4.11 >= 3:1) |
| `--border-subtle` | `#2E2926` | Non-interactive editorial hairlines | Structural separator |
| `--status-full` | `#7AD197` | "Penuh" full-track stream indicator (with text) | 9.49:1 on `--surface` |
| `--status-error` | `#F28B82` | Error text & retry alert (with text + icon) | 7.32:1 on `--surface` |

### Light Mode (Full Toggle Support, R-21 & R-34)

| Token | Hex / Value | Purpose | Verified Contrast |
| --- | --- | --- | --- |
| `--bg` | `#F7F3ED` | Warm cotton paper canvas | Base |
| `--surface` | `#EFEAE1` | Sidebar, secondary surfaces | Base |
| `--surface-elevated` | `#FFFFFF` | Inputs, dialogs, active controls | Base |
| `--glass-bg` | `rgba(247, 243, 237, 0.86)` | Optical Liquid Glass dock & drawer backing | Worst-case over `#000000`: `#D4D1CC` |
| `--glass-text` | `#1A1715` | Primary text on Liquid Glass | 11.71:1 worst-case over black |
| `--glass-muted` | `#433D38` | Secondary text on Liquid Glass | 7.02:1 worst-case over black |
| `--glass-accent-text` | `#9E2E0E` | Active accent label on Liquid Glass | 4.84:1 worst-case over black |
| `--text` | `#1A1715` | Primary ink | 16.14:1 on `--bg`, 14.89:1 on `--surface`, 17.84:1 on `--surface-elevated` |
| `--text-muted` | `#59524C` | Artist names, durations, metadata | 6.94:1 on `--bg`, 6.41:1 on `--surface`, 7.68:1 on `--surface-elevated` |
| `--accent` | `#B83B17` | Primary play CTA, seek fill, active marker | 5.71:1 with `--accent-ink` `#FFFFFF` |
| `--accent-text` | `#B83B17` | Accent links & active lyric text | 5.17:1 on `--bg`, 4.77:1 on `--surface` |
| `--border-ctrl` | `#7D7369` | Interactive input/button boundaries | 4.64:1 on `--surface-elevated` |
| `--border-subtle` | `#DDD5C9` | Non-interactive editorial hairlines | Structural separator |
| `--status-full` | `#1E6B3A` | "Penuh" full-track stream indicator (with text) | 5.44:1 on `--surface` |
| `--status-error` | `#B3261E` | Error text & retry alert (with text + icon) | 5.46:1 on `--surface`, 5.91:1 on `--bg` |

## Typography (R-06)

- **Display (`--font-display`)**: `Fraunces`, Georgia, serif. Selected to evoke record-sleeve liner notes and editorial music criticism without falling into generic sans-only SaaS defaults.
- **UI & Body (`--font-body`)**: `Plus Jakarta Sans`, system-ui, sans-serif. Chosen for clear Indonesian and Latin diacritic readability at compact track-row sizes.
- **Numerals**: `font-variant-numeric: tabular-nums` on durations, rankings, and seek timers so timestamps align vertically and never jitter during playback.

## One-Line Reasons (R-31)

- **Color**: Warm charcoal and cream paper frame vibrant album artwork neutrally while terracotta marks playback state without copying Spotify green or Apple pink.
- **Liquid Glass (user-directed iOS 26 expansion, WCAG AA verified)**: Optical SVG `<feDisplacementMap>` refraction (`#ocify-liquid-refract` and `#ocify-liquid-pill`), multi-layer Fresnel specular rims, inner crystal highlights, and cursor-tracking caustic sheen cover floating navigation and playback surfaces (floating topbar, frosted sidebar, floating player dock, utility lens drawer, detached floating mobile tab bar pill, Cinema Stage companion/bottom-sheet and circular glass orbs, plus modal dialogs) while dense scrolling track rows stay flat and fast. Dark glass (`rgba(18, 15, 14, 0.74)`) guarantees >= 7.58:1 primary / 6.02:1 muted / 4.79:1 accent contrast even over pure white; light glass (`rgba(255, 252, 248, 0.76)`) guarantees >= 9.74:1 primary / 6.40:1 muted / 5.21:1 accent contrast even over pure black.
- **3D Spatial Vinyl & Turntable Stage (R-19, R-39)**: Interactive 3D perspective tilt on sleeves, the sliding spinning vinyl disc, and the pivoting tonearm inside the Now Playing Cinema Stage tie physical record tactility directly to playback state, with a dedicated pause control and full `prefers-reduced-motion: reduce` shutdown.
- **Interactive Acoustic Waveform Scrubber (R-26, R-32)**: Replaces generic thin progress sliders in the Floating Liquid Glass Dock and Cinema Stage with a live acoustic waveform canvas layered with a native accessible slider and hover time preview, communicating song energy while remaining keyboard and touch operable.
- **Now Playing Cinema Stage (R-10, R-25)**: Uses an album-art ambient backdrop (`<img>` blurred behind a verified high-opacity matte scrim, zero extra `backdrop-filter` layers) so dark mode achieves `>= 10.6:1` primary text contrast even over pure white artwork and light mode achieves `>= 12.8:1` even over pure black artwork.
- **Adaptive Stage Aura (R-01)**: One localized radial ambient light strictly behind the 3D Hero Vinyl Stage adapts softly to the featured sleeve's tint (never a full-page purple-blue wash).
- **Layout**: Floating detached player dock lets content scroll cleanly beneath the glass lens while preserving distinct desktop, tablet, and mobile breakpoints with zero horizontal overflow.
- **Shadow (R-12)**: Deep physical elevation shadows are reserved strictly for the floating Liquid Glass dock, floating lens drawer, 3D tilted sleeves, and modal dialogs.
- **Radii (R-11)**: Sharp 4px-6px sleeves preserve record-jacket geometry, 8px marks controls, 22px rounds the floating Liquid Glass dock lens, and full rounding is reserved for circular vinyl discs and circular play triggers.
- **Icons (R-04)**: Custom minimal geometric SVGs unify playback transport and navigation without generic AI icon library clichés.
