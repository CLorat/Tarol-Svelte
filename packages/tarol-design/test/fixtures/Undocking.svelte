<script lang="ts">
  import { Button, Dialog, TextField, ThemeRoot, Undock, de, en, getMessages } from '../../src/lib/index.js';
  import Inner from './UndockingInner.svelte';

  let {
    locale = 'en',
    theme = 'light',
    away = false,
    onblocked,
    onlink,
  }: {
    locale?: 'en' | 'de';
    theme?: 'light' | 'dark';
    away?: boolean;
    onblocked?: () => void;
    onlink?: (href: string) => void;
  } = $props();
  let undocked = $state(false);
  let shown = $state(true);
  let count = $state(0);
  let name = $state('');
  let title = $state('Bids');
  let dialog = $state(false);
  let bids = $state<Undock>();
</script>

{#snippet place(actions: { show(): void; dock(): void })}
  <p>
    Elsewhere <button
      type="button"
      onclick={() => {
        actions.dock();
      }}
    >
      Dock
    </button>
  </p>
{/snippet}

<ThemeRoot {locale} messages={locale === 'de' ? de : en} {theme} density="compact" motion="reduce">
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <main
    onclick={(e) => {
      // an app's router: it sees the clicks on its links and shows the page itself
      const link = (e.target as Element).closest('a');
      if (!link || !onlink) return;
      e.preventDefault();
      onlink(link.getAttribute('href') ?? '');
    }}
  >
    <h1>Auction</h1>
    <Button onclick={() => (undocked = true)}>Open bids</Button>
    <Button onclick={() => (undocked = false)}>Close bids</Button>
    <Button onclick={() => (shown = false)}>Remove</Button>
    <Button onclick={() => (title = 'All bids')}>Rename</Button>
    <Button onclick={() => bids?.show()}>Where are they</Button>
    <output data-testid="values">{JSON.stringify({ undocked, count, name })}</output>
    {#if shown}
      <Undock bind:this={bids} {title} bind:undocked away={away ? place : undefined} {onblocked}>
        {#snippet children(out)}
          <section data-testid="part" data-out={out}>
            <h2>The bids</h2>
            <Inner />
            <Button onclick={() => count++}>Bid {count}</Button>
            <TextField label="Name" bind:value={name} />
            <a href="/bids/1">First bid</a>
            <Button onclick={() => (dialog = true)}>Ask</Button>
            <Dialog bind:open={dialog} title="Sure?"><p>Really</p></Dialog>
          </section>
        {/snippet}
      </Undock>
    {/if}
  </main>
</ThemeRoot>
