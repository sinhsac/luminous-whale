import React from 'react';
import {
  Camera,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Orbit,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  DEFAULT_CONFIG,
  PALETTES,
  PaletteId,
  WhaleSceneConfig,
} from '../engine/types';
import { EngineStats } from '../engine/WhaleEngine';

interface ControlHUDProps {
  config: WhaleSceneConfig;
  stats: EngineStats;
  activePreset: CameraPresetId;
  panelOpen: boolean;
  zenMode: boolean;
  audioOn: boolean;
  isFullscreen: boolean;
  onUpdateConfig: (partial: Partial<WhaleSceneConfig>) => void;
  onSelectPreset: (preset: CameraPresetId) => void;
  onTogglePanel: () => void;
  onToggleZen: () => void;
  onToggleAudio: () => void;
  onToggleFullscreen: () => void;
  onReset: () => void;
}

export const ControlHUD: React.FC<ControlHUDProps> = ({
  config,
  stats,
  activePreset,
  panelOpen,
  zenMode,
  audioOn,
  isFullscreen,
  onUpdateConfig,
  onSelectPreset,
  onTogglePanel,
  onToggleZen,
  onToggleAudio,
  onToggleFullscreen,
  onReset,
}) => {
  if (zenMode) {
    return (
      <button
        type="button"
        onClick={onToggleZen}
        title="Show Controls (H)"
        className="fixed bottom-5 right-5 z-20 flex items-center gap-2 rounded-full border border-sky-300/15 bg-black/45 px-3.5 py-2 text-xs font-medium text-sky-100/60 backdrop-blur-md transition hover:border-sky-300/35 hover:text-white"
      >
        <Eye className="h-3.5 w-3.5" />
        <span>HUD</span>
      </button>
    );
  }

  return (
    <>
      {/* Top-Left Minimal Title & Telemetry Badge */}
      <header className="pointer-events-none fixed top-5 left-5 z-20 flex flex-col gap-1.5 sm:top-6 sm:left-6">
        <div className="flex items-center gap-2.5">
          <span className="inline-block h-2 w-2 rounded-full bg-sky-300 shadow-[0_0_10px_rgba(125,211,252,0.95)]" />
          <h1 className="font-display text-sm font-medium tracking-[0.22em] text-sky-50/90 uppercase sm:text-base">
            Luminous Whale
          </h1>
        </div>
        <div className="flex items-center gap-3 pl-4 text-[11px] tracking-wider text-sky-200/45">
          <span>{stats.totalParticles.toLocaleString()} PARTICLES</span>
          <span className="text-sky-300/25">•</span>
          <span>{stats.fps} FPS</span>
          <span className="hidden text-sky-300/25 sm:inline">•</span>
          <span className="hidden sm:inline">WEBGL2 GLSL</span>
        </div>
      </header>

      {/* Top-Right Compact Action Pill */}
      <div className="fixed top-5 right-5 z-20 flex items-center gap-2 sm:top-6 sm:right-6">
        <button
          type="button"
          onClick={onToggleAudio}
          title={audioOn ? 'Mute Deep-Ocean Audio' : 'Enable Deep-Ocean Audio'}
          className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition ${
            audioOn
              ? 'border-sky-300/45 bg-sky-400/15 text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.25)]'
              : 'border-white/10 bg-black/45 text-sky-100/65 hover:border-sky-300/30 hover:text-white'
          }`}
        >
          {audioOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={() => onUpdateConfig({ autoOrbit: !config.autoOrbit })}
          title="Toggle Auto-Orbit"
          className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition ${
            config.autoOrbit
              ? 'border-sky-300/45 bg-sky-400/15 text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.25)]'
              : 'border-white/10 bg-black/45 text-sky-100/65 hover:border-sky-300/30 hover:text-white'
          }`}
        >
          <Orbit className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onTogglePanel}
          title="Shader & Motion Controls"
          className={`flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium backdrop-blur-md transition ${
            panelOpen
              ? 'border-sky-300/45 bg-sky-400/15 text-white'
              : 'border-white/10 bg-black/45 text-sky-100/75 hover:border-sky-300/30 hover:text-white'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Controls</span>
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          title="Toggle Fullscreen"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-black/45 text-sky-100/65 backdrop-blur-md transition hover:border-sky-300/30 hover:text-white"
        >
          {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onToggleZen}
          title="Zen Mode — Hide UI (H)"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-black/45 text-sky-100/65 backdrop-blur-md transition hover:border-sky-300/30 hover:text-white"
        >
          <EyeOff className="h-4 w-4" />
        </button>
      </div>

      {/* Collapsible Glass Control Drawer */}
      {panelOpen && (
        <aside className="fixed top-18 right-5 z-20 w-72 rounded-2xl border border-sky-200/12 bg-black/65 p-4 text-xs text-sky-50 shadow-[0_16px_48px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:right-6">
          <div className="mb-3.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-display text-[11px] font-medium tracking-[0.16em] text-sky-200/80 uppercase">
              <Sparkles className="h-3.5 w-3.5 text-sky-300" />
              <span>Bioluminescence</span>
            </div>
            <button
              type="button"
              onClick={onReset}
              title="Reset Defaults"
              className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-sky-200/60 transition hover:bg-white/5 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          </div>

          {/* Palette Selector */}
          <div className="mb-4 grid grid-cols-3 gap-1.5">
            {(Object.keys(PALETTES) as PaletteId[]).map((id) => {
              const p = PALETTES[id];
              const selected = config.palette === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdateConfig({ palette: id })}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2 transition ${
                    selected
                      ? 'border-sky-300/50 bg-sky-400/15 text-white'
                      : 'border-white/8 bg-white/[0.02] text-sky-100/65 hover:border-white/20 hover:text-white'
                  }`}
                >
                  <span
                    className="h-3.5 w-8 rounded-full shadow-inner"
                    style={{ background: p.swatch }}
                  />
                  <span className="text-[10px] tracking-wide">{p.name.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>

          {/* Sliders */}
          <div className="space-y-3.5">
            <div>
              <div className="mb-1.5 flex justify-between text-[11px] text-sky-100/75">
                <span>Swim Tempo</span>
                <span className="font-mono text-sky-300/90">{config.swimSpeed.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.15}
                max={2.2}
                step={0.05}
                value={config.swimSpeed}
                onChange={(e) => onUpdateConfig({ swimSpeed: parseFloat(e.target.value) })}
                className="abyss-slider"
              />
            </div>

            <div>
              <div className="mb-1.5 flex justify-between text-[11px] text-sky-100/75">
                <span>HDR Bloom</span>
                <span className="font-mono text-sky-300/90">{config.bloomStrength.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1.6}
                step={0.05}
                value={config.bloomStrength}
                onChange={(e) => onUpdateConfig({ bloomStrength: parseFloat(e.target.value) })}
                className="abyss-slider"
              />
            </div>

            <div>
              <div className="mb-1.5 flex justify-between text-[11px] text-sky-100/75">
                <span>Wake Trail</span>
                <span className="font-mono text-sky-300/90">{Math.round(config.wakeIntensity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1.8}
                step={0.05}
                value={config.wakeIntensity}
                onChange={(e) => onUpdateConfig({ wakeIntensity: parseFloat(e.target.value) })}
                className="abyss-slider"
              />
            </div>

            <div>
              <div className="mb-1.5 flex justify-between text-[11px] text-sky-100/75">
                <span>Star Shimmer</span>
                <span className="font-mono text-sky-300/90">{Math.round(config.shimmer * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.0}
                max={1.4}
                step={0.05}
                value={config.shimmer}
                onChange={(e) => onUpdateConfig({ shimmer: parseFloat(e.target.value) })}
                className="abyss-slider"
              />
            </div>
          </div>

          <div className="mt-4 border-t border-white/8 pt-3 text-[10px] leading-relaxed text-sky-200/45">
            Drag to orbit 360° • Scroll to zoom • Hover over the whale to stir the current • Press{' '}
            <kbd className="rounded bg-white/10 px-1 py-0.5 font-mono text-sky-100/70">H</kbd> for Zen mode.
          </div>
        </aside>
      )}

      {/* Bottom Camera Presets Bar */}
      <nav
        aria-label="Camera Presets"
        className="fixed bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/10 bg-black/55 p-1 backdrop-blur-xl"
      >
        <span className="hidden items-center pl-2.5 pr-1 text-sky-200/45 sm:flex">
          <Camera className="h-3.5 w-3.5" />
        </span>
        {CAMERA_PRESETS.map((preset) => {
          const isActive = activePreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset.id)}
              className={`rounded-full px-3 py-1.5 text-[11px] font-medium tracking-wide transition ${
                isActive
                  ? 'bg-sky-400/20 text-white shadow-[0_0_14px_rgba(56,189,248,0.28)]'
                  : 'text-sky-100/55 hover:bg-white/5 hover:text-sky-50'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </nav>

      {/* Subtle Bottom-Left Hint (desktop) */}
      <div className="pointer-events-none fixed bottom-6 left-6 z-10 hidden text-[11px] tracking-wide text-sky-200/35 lg:block">
        Drag to orbit · Scroll to zoom · <span className="text-sky-200/50">H</span> to hide UI
      </div>
    </>
  );
};

export { DEFAULT_CONFIG };
