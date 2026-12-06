import { test as teardown } from '@playwright/test';
import { stopHistoryHost } from './history-host.js';

teardown('stop the history host', () => {
  stopHistoryHost();
});
