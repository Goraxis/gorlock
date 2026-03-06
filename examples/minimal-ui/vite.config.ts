import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@gorbagana/vesting-sdk": path.resolve(__dirname, "../../sdk/dist/index.js"),
    },
  },
  optimizeDeps: {
    include: ["@gorbagana/vesting-sdk"],
  },
  build: {
    commonjsOptions: {
      include: [
        /sdk\/dist/,
        /node_modules/,
      ],
    },
  },
});