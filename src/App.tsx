import { useCallback, useEffect, useRef, useState } from 'react';
import { AbyssalAudio } from './engine/ambientAudio';
import { CameraPresetId, DEFAULT_CONFIG, WhaleSceneConfig } from './engine/types';
import { EngineStats, WhaleEngine } from './engine/WhaleEngine';
import { ControlHUD } from './components/ControlHUD';

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WhaleEngine | null>(null);
  const audioRef = useRef<AbyssalAudio | null>(null);

  const [config, setConfig] = useState<WhaleSceneConfig>(DEFAULT_CONFIG);
  const [stats, setStats] = useState<EngineStats>({ totalParticles: 0, fps: 60 });
  const [activePreset, setActivePreset] = useState<CameraPresetId>('hero');
  const [panelOpen, setPanelOpen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [audioOn, setAudioOn] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const engine = new WhaleEngine(el, DEFAULT_CONFIG, (nextStats) => {
      setStats(nextStats);
    });
    engineRef.current = engine;
    audioRef.current = new AbyssalAudio();

    return () => {
      engine.dispose();
      engineRef.current = null;
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  // Keyboard shortcuts (H = Zen Mode, Space = Toggle Auto-Orbit, 1..5 = Camera Presets)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setZenMode((prev) => !prev);
      } else if (e.key === ' ') {
        e.preventDefault();
        setConfig((prev) => {
          const next = { ...prev, autoOrbit: !prev.autoOrbit };
          engineRef.current?.updateConfig({ autoOrbit: next.autoOrbit });
          return next;
        });
      }
    };

    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  const handleUpdateConfig = useCallback((partial: Partial<WhaleSceneConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.updateConfig(partial);
      return next;
    });
  }, []);

  const handleSelectPreset = useCallback((preset: CameraPresetId) => {
    setActivePreset(preset);
    engineRef.current?.setCameraPreset(preset);
    if (preset === 'orbit') {
      setConfig((prev) => ({ ...prev, autoOrbit: true }));
    }
  }, []);

  const handleToggleAudio = useCallback(() => {
    if (!audioRef.current) return;
    const active = audioRef.current.toggle();
    setAudioOn(active);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  }, []);

  const handleReset = useCallback(() => {
    setConfig(DEFAULT_CONFIG);
    setActivePreset('hero');
    engineRef.current?.updateConfig(DEFAULT_CONFIG);
    engineRef.current?.setCameraPreset('hero');
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-black">
      <div
        ref={containerRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D Luminous Particle Whale"
      />
      <ControlHUD
        config={config}
        stats={stats}
        activePreset={activePreset}
        panelOpen={panelOpen}
        zenMode={zenMode}
        audioOn={audioOn}
        isFullscreen={isFullscreen}
        onUpdateConfig={handleUpdateConfig}
        onSelectPreset={handleSelectPreset}
        onTogglePanel={() => setPanelOpen((v) => !v)}
        onToggleZen={() => setZenMode((v) => !v)}
        onToggleAudio={handleToggleAudio}
        onToggleFullscreen={handleToggleFullscreen}
        onReset={handleReset}
      />
    </main>
  );
}
