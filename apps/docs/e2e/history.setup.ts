import { test as setup } from '@playwright/test';
import { startHistoryHost } from './history-host.js';

setup('start the history host (unless TAROL_HISTORY_URL or a running one)', async () => {
  setup.setTimeout(90_000);
  await startHistoryHost();
});
