import { defineConfig } from 'vitest/config';
// Emulator-backed suites share one Firestore, so run files sequentially.
export default defineConfig({ test: { fileParallelism: false } });
