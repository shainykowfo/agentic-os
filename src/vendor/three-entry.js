// Точка входа сборки: three r170 + постобработка → один IIFE (window.THREE), без CDN. Сборка: node vendor/bundle.js
export * from 'three';
export { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
export { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
export { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
export { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
export { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
export { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
export { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
