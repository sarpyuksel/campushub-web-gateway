import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Istekler dogrudan gateway'e gider (VITE_API_BASE_URL), proxy kullanilmaz.
export default defineConfig({
  plugins: [react()],
})
