import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // เรียก /api ตรง ๆ จาก React ได้เลย vite จะส่งต่อไปที่ backend
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
      },
      // รูปปก ภาพหน้าจอ และวิดีโอที่ผู้พัฒนาอัปโหลด ถูกเสิร์ฟจาก backend เช่นกัน
      "/uploads": {
        target: "http://localhost:5000",
        changeOrigin: true,
      },
    },
  },
});
