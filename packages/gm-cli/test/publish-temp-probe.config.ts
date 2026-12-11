import { defineConfig, mergeConfig } from 'vitest/config';

import config from '../vitest.config.js';

export default mergeConfig(config, defineConfig({ test: { include: ['test/publish-temp-probe.fixture.ts'] } }));
