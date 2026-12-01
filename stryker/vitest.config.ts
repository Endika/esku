import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from '../vite.config';

// Instrumented code runs the GRU parity tests ten times slower than the 5 s default allows.
export default defineConfig((env) =>
  mergeConfig(typeof viteConfig === 'function' ? viteConfig(env) : viteConfig, {
    test: { testTimeout: 60_000 },
  }),
);
