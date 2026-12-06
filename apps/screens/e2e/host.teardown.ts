import { test as teardown } from '@playwright/test';
import { stopHost } from './host.js';

teardown('stop the rentals host if this run started it', () => {
  stopHost();
});
