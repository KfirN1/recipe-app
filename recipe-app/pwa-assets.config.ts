import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// logo.svg is a full-bleed square, so every size uses it edge to edge.
// The default preset pads Apple and maskable icons with white, which leaves a frame.
const fullBleed = { padding: 0, resizeOptions: { background: '#0f766e' } }

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
    maskable: { ...minimal2023Preset.maskable, ...fullBleed },
    apple: { ...minimal2023Preset.apple, ...fullBleed },
  },
  images: ['public/logo.svg'],
})
