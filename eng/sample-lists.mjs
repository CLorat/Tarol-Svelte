#!/usr/bin/env node
// Waits until the sample's lists answer (samples/Sagas, CI's e2e job). After a start on an empty database a list answers 503
// until its projection has read the feed, and /health/ready says 200 before that: readiness is the host's, not the lists'
// (Tarol-Net's ProjectionHosts). Tests that began in that moment failed.
// usage: node eng/sample-lists.mjs [<api>] [<zitadel folder>]
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Reads `url` until it answers something else than 503, at most `timeout` ms; gives the status. `token` is asked before each
 * try: CI's tokens live 30 s, less than the wait may take.
 */
export async function answered(url, token, { timeout = 60_000, pause = 500 } = {}) {
  const until = Date.now() + timeout;
  for (;;) {
    const { status } = await fetch(url, { headers: { authorization: `Bearer ${await token()}` } });
    if (status !== 503) return status;
    if (Date.now() > until) throw new Error(`${url} still answers 503 after ${String(timeout / 1000)} s`);
    await new Promise((r) => setTimeout(r, pause));
  }
}

/** A token of the sample's bidder by client credentials, as the contract tests take it. */
async function token(folder) {
  const line = readFileSync(join(folder, 'clients.txt'), 'utf8')
    .split('\n')
    .find((l) => l.startsWith('client bob '));
  const [, , id, secret] = line?.split(' ') ?? [];
  const project = readFileSync(join(folder, 'project.txt'), 'utf8').trim();
  const scope = `openid urn:zitadel:iam:org:projects:roles urn:zitadel:iam:user:resourceowner urn:zitadel:iam:org:project:id:${project}:aud`;
  const r = await fetch('http://localhost:8080/oauth/v2/token', {
    method: 'POST',
    headers: { authorization: `Basic ${btoa(`${id}:${secret}`)}` },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope }),
  });
  if (!r.ok) throw new Error(`no token for the sample's bidder: ${String(r.status)}`);
  return (await r.json()).access_token;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [api = 'http://localhost:5080', folder = join(tmpdir(), 'artflow-zitadel')] = process.argv.slice(2);
  const status = await answered(`${api}/auctions?limit=1`, () => token(folder));
  if (status !== 200) throw new Error(`${api}/auctions answers ${String(status)}`);
  console.log('sample: the lists answer');
}
