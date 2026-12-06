import { test as setup } from '@playwright/test';
import { startHost } from './host.js';

setup('start the rentals host (unless it runs)', async () => {
  setup.setTimeout(180_000);
  await startHost();
});
