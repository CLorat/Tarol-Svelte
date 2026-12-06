// The change-history example (docs/migration/change-history.md): an item of the history host (e2e/history-host, Tarol-Net
// built from source) opened, renamed and retired, and its ChangeHistory. The host's test scheme takes "Bearer <user>".
import '@clorat/tarol-design/tokens.css';
import { createClient } from '@clorat/tarol-client';
import { mount } from 'svelte';
import Item from './Item.svelte';

const baseUrl = (import.meta.env['VITE_TAROL_HISTORY_API'] as string | undefined) ?? 'http://localhost:5090';
const client = createClient({ baseUrl, tokens: { token: () => 'ada', tenant: () => 'e2e' } });
const target = document.getElementById('app');
if (target) mount(Item, { target, props: { client } });
