import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

const gsocApiProxy = {
  "/gsoc-api": {
    target: "https://api.gsocorganizations.dev",
    changeOrigin: true,
    rewrite: (requestPath: string) => requestPath.replace(/^\/gsoc-api/, ""),
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envDir: path.resolve(import.meta.dirname, ".."),
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    proxy: gsocApiProxy,
  },
  preview: {
    proxy: gsocApiProxy,
  },
})
