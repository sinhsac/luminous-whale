export type PaletteId = 'abyssal' | 'aurora' | 'celestial';

export type CameraPresetId = 'hero' | 'orbit' | 'overhead' | 'tail' | 'head';

export interface ColorPalette {
  id: PaletteId;
  name: string;
  swatch: string;
  headColor: [number, number, number];
  midColor: [number, number, number];
  tailColor: [number, number, number];
  rimColor: [number, number, number];
  wakeColor: [number, number, number];
  ribbonColor: [number, number, number];
}

export const PALETTES: Record<PaletteId, ColorPalette> = {
  abyssal: {
    id: 'abyssal',
    name: 'Abyssal Cyan',
    swatch: 'linear-gradient(135deg, #f0fbff 0%, #64c8ff 50%, #245cd4 100%)',
    headColor: [0.92, 0.98, 1.0],
    midColor: [0.34, 0.72, 0.96],
    tailColor: [0.22, 0.45, 0.92],
    rimColor: [0.96, 0.99, 1.0],
    wakeColor: [0.48, 0.80, 0.98],
    ribbonColor: [0.76, 0.91, 1.0],
  },
  aurora: {
    id: 'aurora',
    name: 'Aurora Violet',
    swatch: 'linear-gradient(135deg, #f5f0ff 0%, #7dd3fc 45%, #8b5cf6 100%)',
    headColor: [0.94, 0.96, 1.0],
    midColor: [0.46, 0.78, 1.0],
    tailColor: [0.54, 0.34, 0.96],
    rimColor: [0.92, 0.96, 1.0],
    wakeColor: [0.62, 0.56, 1.0],
    ribbonColor: [0.80, 0.82, 1.0],
  },
  celestial: {
    id: 'celestial',
    name: 'Starlight Gold',
    swatch: 'linear-gradient(135deg, #fffbeb 0%, #7dd3fc 50%, #1d4ed8 100%)',
    headColor: [1.0, 0.96, 0.84],
    midColor: [0.52, 0.82, 0.98],
    tailColor: [0.18, 0.44, 0.88],
    rimColor: [1.0, 0.98, 0.9],
    wakeColor: [0.88, 0.88, 0.98],
    ribbonColor: [0.96, 0.92, 0.82],
  },
};

export interface WhaleSceneConfig {
  swimSpeed: number;
  bloomStrength: number;
  shimmer: number;
  wakeIntensity: number;
  autoOrbit: boolean;
  palette: PaletteId;
}

export const DEFAULT_CONFIG: WhaleSceneConfig = {
  swimSpeed: 1.0,
  bloomStrength: 0.72,
  shimmer: 0.75,
  wakeIntensity: 1.0,
  autoOrbit: false,
  palette: 'abyssal',
};

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'hero',
    label: 'Hero',
    position: [0.45, 0.95, 11.2],
    target: [-0.2, -0.05, 0.0],
  },
  {
    id: 'head',
    label: 'Rostrum',
    position: [6.2, 1.1, 6.4],
    target: [1.6, -0.05, 0.0],
  },
  {
    id: 'tail',
    label: 'Flukes',
    position: [-5.6, 1.85, 6.6],
    target: [-3.2, 0.0, 0.0],
  },
  {
    id: 'overhead',
    label: 'Abyss',
    position: [0.2, 10.6, 4.4],
    target: [-0.3, 0.0, 0.0],
  },
  {
    id: 'orbit',
    label: 'Cinematic',
    position: [3.2, 1.9, 10.4],
    target: [-0.15, 0.0, 0.0],
  },
];
