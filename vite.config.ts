import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

// Config del playground (npm run dev / npm run preview)
export default defineConfig({
    root: 'playground',
    plugins: [vue()],
    resolve: {
        alias: {
            'vue-gantt-absolute': resolve(__dirname, 'src/index.ts')
        }
    }
})
