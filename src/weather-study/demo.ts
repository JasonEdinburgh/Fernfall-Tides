import type { CoastMeta, WeatherDataset, WeatherTypeData, WeatherTypeEntry } from './types';

export interface VisualAssets {
  cloudMaps: Map<string, ImageBitmap>;
  blueNoise: ImageBitmap | null;
  waterNoise: ImageBitmap | null;
  foam: ImageBitmap | null;
  caustic: ImageBitmap | null;
}

export const DEMO_PRESETS: [string, string, number, number, number, number, number][] = [
  ['SCATTERED', 'Scattered', 0.71, 0, 0.01, 5, 0.28],
  ['SUNNY', 'Sunny', 0.95, 0, 0, 3, 0.08],
  ['COASTAL_FOG', 'Coastal Fog', 0.44, 0, 0.82, 2, 0.24],
  ['OVERCAST', 'Overcast', 0.28, 0, 0.07, 8, 0.63],
  ['DRIZZLE', 'Drizzle', 0.24, 0.28, 0.09, 9, 0.66],
  ['HEAVY_RAIN', 'Heavy Rain', 0.13, 0.77, 0.13, 16, 0.78],
  ['THUNDERSTORM', 'Thunderstorm', 0.09, 0.91, 0.08, 24, 0.80],
  ['HURRICANE', 'Hurricane', 0.045, 0.98, 0.15, 48, 0.97],
];

const hours = [0, 3, 5, 6.5, 8, 10, 12.5, 15, 17, 18.5, 20, 21.5, 23];

export function createDemoWeather(): WeatherDataset {
  const weatherTypeDatas: WeatherDataset['weatherTypeDatas'] = {};
  const weatherAppTypes: WeatherDataset['weatherAppTypes'] = {};
  const weatherLabels: WeatherDataset['weatherLabels'] = {};
  const timecycles: WeatherDataset['timecycles'] = {};
  const weatherTypes = DEMO_PRESETS.map(([name, label, sun, rain, fog, wind, clouds], index): WeatherTypeEntry => {
    const cloudMap = name === 'SUNNY' ? 'fair' : rain > 0.5 ? 'storm' : clouds > 0.4 ? 'deck' : 'scattered';
    const weather: WeatherTypeData = {
      Name: name, Sun: sun, Rain: rain, Fog: fog, CloudType: clouds / 2.1,
      CloudMapA: cloudMap, CloudMapB: `${cloudMap}_upper`,
      WindMin: wind * 0.69, WindMax: wind * 1.27, WindAngle: 34 + index * 6,
      WindGustsChance: 16 + wind * 1.6, WindGustsSpeedMin: wind * 0.34,
      WindGustsSpeedMax: wind * 0.69, WindGustsDurationMin: 3, WindGustsDurationMax: 7,
      OceanWaveAmplitude: 1.05 + wind * 0.18, ShoreWaveAmplitude: 0.68 + wind * 0.10,
      OceanWaveMaxAmplitude: 4.1 + wind * 0.17, OceanFoamIntensity: 0.072 + wind * 0.009,
      RippleBumpiness: 0.16 + rain * 0.61,
    };
    weatherTypeDatas[name] = weather;
    weatherLabels[name] = label;
    weatherAppTypes[name] = { name, icon: name, iconNight: name, background: '', descriptionKey: name };
    const day = (hour: number) => Math.max(0, Math.sin((hour - 6) / 24 * Math.PI * 2));
    const global = {
      sky_scattering_aerosol_density_scale: hours.map((h) => 0.18 + 0.12 * (1 - day(h)) + fog * 0.55),
      light_dir_mult: hours.map((h) => 0.7 + 0.37 * day(h) * sun),
      local_atmosphere_cloud_height: hours.map((h) => 420 - rain * 115 + day(h) * 70),
    };
    timecycles[name] = {
      GLOBAL: global,
      URBAN: { ...global, sky_scattering_aerosol_density_scale: global.sky_scattering_aerosol_density_scale.map((n) => n + 0.43),
        local_atmosphere_fog_density: hours.map(() => 0.002) },
    };
    return { name, shortName: label, dataName: name, weatherAppDataName: name,
      mods: { atmosphere: '', precipitation: '', temperature: '', humidity: '', wind: '', fetch: '', misc: '', niceness: '' },
      skipDebugCycling: name === 'HURRICANE' };
  });
  return {
    source: 'Original demo presets',
    timeSamples: hours.map((hour, i) => ({ name: `sample_${i}`, hour, interp: 'EASE_QUARTIC_INOUT' })),
    weatherTypeDatas, weatherTypes, weatherAppTypes, weatherLabels, timecycles, weatherCycles: [], modifiers: {},
    stsConfig: { CloudNoiseScale: [4900, 1060, 240] },
    oceanPresets: { presets: [] },
    customCloudsStats: { maxStrikeChance: 0, maxBurstChance: 0, nonZeroStrikeEntries: 0, totalCloudLayers: 0 },
  };
}
