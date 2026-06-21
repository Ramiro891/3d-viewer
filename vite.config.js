import { defineConfig } from 'vite'
import legacy from '@vitejs/plugin-legacy'

export default defineConfig({
    base: './',
    plugins: [
        legacy({
            targets: ['ie 11', 'chrome 49', 'safari 10'],
            additionalLegacyPolyfills: ['regenerator-runtime/runtime'],
            modernPolyfills: true
        })
    ]
})
