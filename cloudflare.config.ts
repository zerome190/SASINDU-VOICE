import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "sasindu-voice",
    compatibilityDate: "2026-12-18",
    entrypoint: "./worker/index.ts",
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      ASSETS: bindings.assets(),
    },
  },
});
