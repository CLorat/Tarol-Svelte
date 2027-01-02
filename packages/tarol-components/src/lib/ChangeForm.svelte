<!--
  @component
  A `<form>` around a `changeForm(...)`: Enter submits, the submit button shows the pending state, and a violation that
  belongs to no field (403, 409, malformed body) is shown and announced above the button, with the request's reference
  (`Tarol-Request-Id`) for a user to quote; the reasons of a refusal (`reasons`) are listed under its message, and a warning to confirm (Tarol-Net TN-37) gets a
  Confirm button that sends the same input again with `Tarol-Confirm`. A change that needs a fresh sign-in (`FreshSignIn`) gets a
  button that signs in again. Who leaves the page or closes the dialog while something typed isn't saved is asked first.
-->
<script lang="ts">
  import { Button, getMessages, TextField } from '@clorat/tarol-design';
  import type { Form } from '@clorat/tarol-svelte';
  import type { Snippet } from 'svelte';
  import { asksFirst } from './leaving.js';

  interface Props {
    /** The form from `changeForm(...)`. */
    form: Form<object, unknown>;
    /** The submit button's text (the app's own). */
    submitLabel: string;
    /** The fields. */
    children: Snippet;
    /** More buttons next to submit (e.g. cancel). */
    actions?: Snippet | undefined;
    /** Something of the input is still on its way (a picture): the form can't be sent yet. */
    busy?: boolean | undefined;
    /**
     * Ask before somebody leaves the page, or closes the dialog the form is in, while something typed isn't saved
     * (`form.unsaved`) or is on its way (`busy`). Default `true`; `false` for a form that nobody minds losing.
     */
    ask?: boolean | undefined;
  }

  let { form, submitLabel, children, actions, busy = false, ask = true }: Props = $props();
  const asks = asksFirst(() => ask && (form.unsaved || busy));
  const t = getMessages();
  const message = $derived.by(() => {
    const v = form.formError;
    if (!v) return undefined;
    return v.kind === 'error' ? t(v.code, v.confirm?.args) : t(Object.values(v.errors)[0]?.[0] ?? 'error.generic');
  });
  // the one-time code the person got by e-mail (Tarol-Net's factor `email`); a refused one is typed anew
  let code = $state('');
  const sentTo = $derived(form.signInCode?.sentTo);
  // the codes of the reasons of a refusal (Tarol-Net `reasons`), each a message of its own
  const reasons = $derived(form.formError?.kind === 'error' ? (form.formError.reasons ?? []) : []);
</script>

<form
  class="t-change-form"
  novalidate
  {@attach asks}
  onsubmit={(e) => {
    e.preventDefault();
    if (busy) return;
    if (sentTo && code.trim()) {
      const typed = code;
      code = '';
      void form.submitCode(typed);
    } else void form.submit();
  }}
>
  {@render children()}
  {#if message}<div class="t-form-error" role="alert">
      <p>{message}</p>
      {#if reasons.length > 0}<ul>
          {#each reasons as r, i (i)}<li>{t(r)}</li>{/each}
        </ul>{/if}
      {#if form.confirmation}<Button
          variant="secondary"
          loading={form.pending}
          onclick={() => {
            void form.confirm();
          }}
        >
          {t('ui.confirm')}
        </Button>{/if}
      {#if form.signIn}<Button
          variant="secondary"
          onclick={() => {
            void form.signInAgain();
          }}
        >
          {t('ui.signInAgain')}
        </Button>{/if}
      {#if form.requestId}<span class="t-reference">{t('ui.reference', { id: form.requestId })}</span>{/if}
    </div>{/if}
  {#if form.signInCode}<div class="t-form-code">
      {#if sentTo}<TextField
          label={t('ui.code')}
          hint={t('ui.codeSent', { to: sentTo })}
          bind:value={code}
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength={12}
        />{/if}
      <Button
        variant="secondary"
        loading={form.pending}
        onclick={() => {
          code = '';
          void form.requestCode();
        }}
      >
        {t(sentTo ? 'ui.sendCodeAgain' : 'ui.sendCode')}
      </Button>
    </div>{/if}
  <div class="t-form-actions">
    {@render actions?.()}
    <Button type="submit" loading={form.pending || busy}>{submitLabel}</Button>
  </div>
</form>

<style>
  .t-change-form {
    display: flex;
    flex-direction: column;
    gap: var(--t-space-4);
  }
  .t-form-error {
    color: var(--t-color-danger);
    font-size: var(--t-text-sm);
  }
  .t-form-error p,
  .t-form-error ul {
    margin: 0;
  }
  .t-form-error ul {
    padding-inline-start: var(--t-space-4);
  }
  .t-form-code {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: var(--t-space-2);
  }
  .t-form-actions {
    display: flex;
    justify-content: end;
    gap: var(--t-space-2);
  }
  /* the request id a user can quote when reporting the error */
  .t-reference {
    display: block;
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-xs);
  }
</style>
