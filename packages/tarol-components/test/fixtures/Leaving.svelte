<!--
  A small app with a router of its own, by paths or by the hash: a page with a form (and a second one, a search, an upload,
  a dialog with a form), and another page.
-->
<script lang="ts">
  import type { TarolClient } from '@clorat/tarol-client';
  import { Button, de, Dialog, en, Tabs, TextField, ThemeRoot } from '@clorat/tarol-design';
  import { changeForm, setTarol, type Form } from '@clorat/tarol-svelte';
  import { untrack } from 'svelte';
  import { AppShell, AskBeforeLeaving, ChangeForm, FormField, mayLeave } from '../../src/lib/index.js';

  interface Props {
    client: TarolClient;
    /** Where the route is. */
    by: 'path' | 'hash';
    /** ChangeForm's `ask`. */
    ask?: boolean;
    /** ChangeForm's `busy`. */
    busy?: boolean;
    second?: boolean;
    upload?: boolean;
    closeOnBackdrop?: boolean;
    /** The form of the dialog is there while it is closed too. */
    kept?: boolean;
    german?: boolean;
    /** Tabs, with a form in the first one: `kept` while another one is selected, or not. */
    tabs?: 'one' | 'kept';
    /** Gets the first form. */
    onform?: (form: Form<{ title: string }, undefined>) => void;
  }
  const {
    client,
    by,
    ask,
    busy = false,
    second = false,
    upload = false,
    closeOnBackdrop,
    kept = false,
    german = false,
    tabs,
    onform,
  }: Props = $props();
  setTarol(untrack(() => client));
  const make = () =>
    changeForm<{ title: string }>((body) => ({ method: 'POST', path: '/sheds', body }), { title: '' }, {});
  const form = make();
  const other = make();
  const inDialog = make();
  const inTab = make();
  untrack(() => onform?.(form));
  let sending = $state(false);
  let open = $state(false);
  let query = $state('');
  let answer = $state('');

  // the router: `/new` or `#/new` is the page with the form
  const routeNow = (): string => (by === 'path' ? location.pathname : location.hash.slice(1));
  let route = $state(routeNow());
  const to = (path: string): string => (by === 'path' ? path : `#${path}`);
  function follow(e: MouseEvent): void {
    const link = (e.target as Element).closest('a');
    if (by === 'hash' || !link || link.target || link.hash || link.hasAttribute('download')) return;
    if (link.origin !== location.origin || e.defaultPrevented) return;
    e.preventDefault();
    history.pushState({ n: 2 }, '', link.href);
    route = routeNow();
  }
</script>

<svelte:window
  onpopstate={() => {
    if (by === 'path') route = routeNow();
  }}
  onhashchange={() => (route = routeNow())}
/>
<svelte:document onclick={follow} />

<ThemeRoot locale={german ? 'de' : 'en'} messages={german ? de : en}>
  <AppShell title="Sheds" navLabel="Main">
    {#snippet nav()}
      <ul>
        <li><a href={to('/new')}>New shed</a></li>
        <li><a href={to('/all')}>All sheds</a></li>
      </ul>
    {/snippet}
    <h1>{route === '/new' ? 'New shed' : 'All sheds'}</h1>
    <!-- a form that is there on both pages, as a search is -->
    <TextField label="Find" bind:value={query} />
    {#if route === '/new'}
      <a href="#further">Further down</a>
      <a href={to('/all')} target="_blank">In a tab</a>
      <a href={to('/all')} download>As a file</a>
      <a href="mailto:a@example.org">Write to us</a>
      <ChangeForm {form} {ask} {busy} submitLabel="Save"><FormField {form} path="title" label="Title" /></ChangeForm>
      {#if second}
        <ChangeForm form={other} submitLabel="Save too">
          <FormField form={other} path="title" label="Other" />
        </ChangeForm>
      {/if}
      {#if upload}
        <AskBeforeLeaving when={() => sending} />
        <Button onclick={() => (sending = !sending)}>Send a file</Button>
      {/if}
      {#if tabs}
        <Tabs
          label="Parts"
          tabs={['Form', 'Words'].map((id) => ({ id, label: id }))}
          keep={tabs === 'kept' ? ['Form'] : undefined}
        >
          {#snippet children(id)}
            {#if id === 'Form'}
              <ChangeForm form={inTab} submitLabel="Write">
                <FormField form={inTab} path="title" label="Note" />
              </ChangeForm>
            {:else}<p>Words</p>{/if}
          {/snippet}
        </Tabs>
      {/if}
      <Button onclick={() => (open = true)}>Add a shelf</Button>
      <Dialog bind:open title="Shelf" {closeOnBackdrop}>
        {#if open || kept}
          <ChangeForm form={inDialog} submitLabel="Add" {ask}>
            <FormField form={inDialog} path="title" label="Name" />
          </ChangeForm>
        {/if}
      </Dialog>
      <Button
        onclick={async () => {
          answer = (await mayLeave()) ? 'goes' : 'stays';
        }}
      >
        Sign out
      </Button>
      <p data-testid="answer">{answer}</p>
      <h2 id="further">Further</h2>
    {/if}
  </AppShell>
</ThemeRoot>
