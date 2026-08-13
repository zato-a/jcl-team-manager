import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// base は相対にしておき、どのパス配下に置いても（file:// でも）動くようにする。
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})
