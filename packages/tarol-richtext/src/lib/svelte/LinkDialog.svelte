<!-- The web address of some words. -->
<script lang="ts">
  import { Button, Dialog, TextField } from '@clorat/tarol-design';
  import { isAddress } from '../form/check.js';
  import type { LinkHere } from './place.js';
  import type { Say } from './say.js';

  interface Props {
    say: Say;
    here: LinkHere;
    /** `null` takes the link away. False if it can't be done. */
    onapply: (link: string | null | { readonly address: string; readonly words: string }) => boolean;
    onclose: () => void;
  }

  // no word of a language
  const scheme = 'https://';
  let { say, here, onapply, onclose }: Props = $props();
  let open = $state(true);
  // svelte-ignore state_referenced_locally
  let address = $state(here.address);
  // svelte-ignore state_referenced_locally
  let words = $state(here.words ?? '');
  let wrong = $state(false);

  /** An address as somebody writes it: without the beginning, or one of mail. */
  function whole(typed: string): string {
    const s = typed.trim();
    if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[^/:]+:\d+(\/|$)/.test(s)) return s;
    return /^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(s) ? `mailto:${s}` : `https://${s}`;
  }
  function apply(e: SubmitEvent): void {
    // the form of the page around the text isn't meant
    e.preventDefault();
    e.stopPropagation();
    const to = whole(address);
    const same = here.words === undefined || (words === here.words && words !== '');
    wrong = !isAddress(to) || !onapply(same ? to : { address: to, words: words.trim() || address.trim() });
    if (!wrong) open = false;
  }
</script>

<Dialog bind:open title={say('link')} {onclose}>
  <form novalidate onsubmit={apply}>
    <TextField
      label={say('address')}
      type="url"
      bind:value={address}
      error={wrong ? say('address.wrong') : undefined}
      autocapitalize="off"
      autocomplete="off"
      spellcheck="false"
      placeholder={scheme}
    />
    {#if here.words !== undefined}<TextField label={say('words')} bind:value={words} />{/if}
    <div class="t-actions">
      {#if here.address}
        <Button
          variant="ghost"
          onclick={() => {
            onapply(null);
            open = false;
          }}
        >
          {say('link.remove')}
        </Button>
      {/if}
      <Button type="submit">{say('apply')}</Button>
    </div>
  </form>
</Dialog>

<style>
  form {
    display: grid;
    gap: var(--t-space-4);
  }
  .t-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: end;
    gap: var(--t-space-2);
  }
</style>
