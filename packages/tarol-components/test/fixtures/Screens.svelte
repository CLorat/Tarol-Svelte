<!-- ScreenApp over the rentals example's generated files (apps/screens), with the overrides a test asks for. -->
<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { en as ui, ThemeRoot } from '@clorat/tarol-design';
  import { setTarol } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import { requests, rules, shapes } from '../../../../apps/screens/src/rentals/api.js';
  import { en } from '../../../../apps/screens/src/rentals/messages.js';
  import { app } from '../../../../apps/screens/src/rentals/screens.js';
  import { PageWindows, ScreenApp } from '../../src/lib/index.js';
  import Parts from './Parts.svelte';

  const props: {
    client: TarolClient;
    roles: readonly string[];
    overrides?: boolean;
    base?: string;
    photo?: boolean;
    detailPhoto?: boolean;
    editPhoto?: boolean;
    scan?: boolean;
    navPosition?: 'side' | 'bottom';
    windows?: boolean;
  } = $props();
  // the model names the invoices' icon (Tarol-Language D-60), as a newer generator writes it into screens[].icon
  const withIcon = <S extends { readonly name: string }>(s: S): S =>
    s.name === 'InvoicesScreen' ? { ...s, icon: 'invoice' } : s;
  const named = {
    ...app,
    screens: app.screens.map(withIcon),
    navigation: (roles: readonly string[]) => app.navigation(roles).map(withIcon),
  };
  setTarol(untrack(() => props.client));
  // with `photo`: startRental takes a photo of the bike, as tarol-codegen writes a change with `x-tarol-files`
  const photoFile = { types: ['image/jpeg', 'image/png'], maxBytes: 4096 } as const;
  const api = untrack(() => props.photo)
    ? {
        requests: {
          ...requests,
          startRental: ({ photo, ...input }: Parameters<typeof requests.startRental>[0] & { photo: Blob }) => ({
            ...requests.startRental(input),
            files: { photo },
          }),
        },
        rules: {
          ...rules,
          startRental: {
            ...rules.startRental,
            photo: [
              { rule: 'Required', code: 'Required' },
              { rule: 'FileSize', code: 'File.TooLarge', max: 4096 },
              { rule: 'FileType', code: 'File.TypeNotAllowed', types: photoFile.types },
            ] as const,
          },
        },
        shapes: {
          ...shapes,
          changes: { ...shapes.changes, startRental: { ...shapes.changes.startRental, files: { photo: photoFile } } },
        },
      }
    : { requests, rules, shapes };
  // with `scan`: startRental's bike is typed or scanned (Tarol-Language D-68: `hints` says `scan`, `scans` the formats)
  const model = untrack(() => props.scan)
    ? {
        ...app,
        hints: { ...app.hints, startRental: { ...app.hints.startRental, bike: 'scan' } },
        scans: { startRental: { bike: { formats: ['code_128', 'qr_code'] } } },
      }
    : app;
  // with `detailPhoto`: the rental's view shows its photo through the file view rentalDetailsPhoto (Tarol-Language D-69),
  // which only staff may read
  const shown = untrack(() => props.detailPhoto)
    ? {
        app: {
          ...model,
          reads: {
            ...model.reads,
            rentalDetails: { ...app.reads.rentalDetails, photos: [{ field: 'photo', request: 'rentalDetailsPhoto' }] },
          },
          may: (request: string, roles: readonly string[]) =>
            request !== 'rentalDetailsPhoto' || roles.includes('staff'),
        },
        api: {
          ...api,
          requests: {
            ...api.requests,
            rentalDetailsPhoto: ({ rental }: { readonly rental: string }) => ({
              path: `/rentals/${encodeURIComponent(rental)}/photo`,
            }),
          },
        },
      }
    : { app: model, api };
  // with `editPhoto` (and `detailPhoto`): returnBike takes an optional photo named like the view's (Tarol-Language D-70:
  // left out, the stored one is kept)
  const edited = untrack(() => props.editPhoto)
    ? {
        app: shown.app,
        api: {
          ...shown.api,
          requests: {
            ...shown.api.requests,
            returnBike: ({ photo, ...input }: Parameters<typeof requests.returnBike>[0] & { photo?: Blob | null }) => ({
              ...requests.returnBike(input),
              files: { photo },
            }),
          },
          rules: {
            ...shown.api.rules,
            returnBike: {
              photo: [{ rule: 'FileType', code: 'File.TypeNotAllowed', types: photoFile.types }] as const,
            },
          },
          shapes: {
            ...shown.api.shapes,
            changes: {
              ...shown.api.shapes.changes,
              returnBike: { ...shapes.changes.returnBike, files: { photo: { ...photoFile, optional: true as const } } },
            },
          },
        },
      }
    : shown;
</script>

{#snippet map(params: Readonly<Record<string, string>>)}<h1>Map of {params['station']}</h1>
  <p>
    <a data-t-stay href={`#${props.base ?? ''}/map/west`}>West</a> <a href="#/my-rentals/r1">Ada’s rental</a>
  </p>{/snippet}
{#snippet parts()}<Parts />{/snippet}
{#snippet stateCell(row: Readonly<Record<string, unknown>>)}<strong data-testid="state">
    {String(row['state'])}!
  </strong>{/snippet}
{#snippet bike()}<svg data-testid="icon" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" /></svg>{/snippet}
{#snippet icon(name: string)}<svg data-testid="named-icon" data-name={name} viewBox="0 0 16 16">
    <rect width="12" height="12" />
  </svg>{/snippet}
{#snippet settings()}<h1>Own settings page</h1>{/snippet}
{#snippet amount(_form: unknown, path: string, label: string)}<p data-testid="amount">{label} at {path}</p>{/snippet}
{#snippet history(v: Readonly<Record<string, unknown>>)}<p data-testid="aside">
    Aside of {String(v['bike'])}
  </p>{/snippet}

<ThemeRoot messages={[en, ui]}>
  {#if props.overrides}
    <ScreenApp
      app={named}
      {api}
      roles={props.roles}
      texts={en}
      title="Rentals"
      navLabel="Screens"
      routes={{ '/map/:station': map, '/parts': parts }}
      cells={{ 'myRentals.state': stateCell }}
      screens={{ SettingsScreen: settings }}
      inputs={{ 'issueInvoice.amount': amount }}
      asides={{ rentalDetails: history }}
      icons={{ MyRentalsScreen: bike }}
      navPosition={props.navPosition}
      windows={props.windows ? PageWindows : undefined}
      base={props.base}
      {icon}
    />
  {:else}
    <ScreenApp
      app={edited.app}
      api={edited.api}
      roles={props.roles}
      texts={{ ...en, 'field.Rental.photo': 'Photo of the bike' }}
      title="Rentals"
      navLabel="Screens"
      base={props.base}
      windows={props.windows ? PageWindows : undefined}
    />
  {/if}
</ThemeRoot>
