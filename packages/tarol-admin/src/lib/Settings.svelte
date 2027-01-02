<!--
  @component
  The technical settings (Tarol-Net's `AddAdminSettings`), a form per group: the mail server with a test e-mail, how long users
  are remembered. A group the deployment decided is shown and can't be changed; a stored password is never shown. Lowering a
  number that deletes something is confirmed first (`admin.lower.<key>`). Who leaves with something unsaved is asked first.
-->
<script lang="ts">
  import { getTarol, query } from '@clorat/tarol-svelte';
  import { AskBeforeLeaving, QueryState } from '@clorat/tarol-components';
  import { Button, Checkbox, Dialog, getMessages, getToasts, TextField } from '@clorat/tarol-design';
  import { requests, type SettingView } from './api.js';
  import { refusal, under } from './entry.js';

  interface Props {
    /** Where the backend mapped the admin entry. */
    prefix: string;
  }

  let { prefix }: Props = $props();
  const { client } = getTarol();
  const t = getMessages();
  const toasts = getToasts();
  const settings = query<SettingView[]>(() => under(prefix, requests.tarolAdminSettings()));
  const none = $derived(settings.violation?.kind === 'error' && settings.violation.code === 'NotFound');
  const groups = $derived([...new Set((settings.value ?? []).map((s) => s.group))]);

  // what was typed and not saved yet, by key; a password only ever is here
  let typed = $state<Record<string, string>>({});
  let busy = $state<string>();
  let failed = $state<{ group: string; key?: string | undefined; text: string }>();
  let asking = $state<{ group: string; text: string }>();

  const of = (group: string): SettingView[] => (settings.value ?? []).filter((s) => s.group === group);
  const label = (kind: 'group' | 'set', key: string): string =>
    t.has?.(`admin.${kind}.${key}`) ? t(`admin.${kind}.${key}`) : key;
  const current = (s: SettingView): string => s.value ?? s.default ?? '';
  const shown = (s: SettingView): string => typed[s.key] ?? (s.kind === 'secret' ? '' : current(s));
  const changed = (group: string): SettingView[] =>
    of(group).filter((s) => s.key in typed && (s.kind === 'secret' || typed[s.key]?.trim() !== current(s)));

  function hint(s: SettingView): string {
    const word = (v: string): string => (v === '0' && s.zeroTurnsOff ? t('admin.never') : v);
    return [
      s.kind === 'secret' && s.isSet && !s.locked ? t('admin.secretSet') : '',
      s.min !== null && s.max !== null ? t('admin.range', { min: s.min, max: s.max }) : '',
      s.zeroTurnsOff ? t('admin.zero') : '',
      s.default && s.kind !== 'switch' ? t('admin.default', { value: word(s.default) }) : '',
      s.changedBy && s.changedAt
        ? t('admin.changedBy', { name: s.changedBy, at: new Date(s.changedAt).toLocaleString(t.locale) })
        : '',
    ]
      .filter((x) => x)
      .join(' · ');
  }

  /** The warning for a number that goes down (0 means never), when the catalogue has one for it. */
  function warning(group: string): string | undefined {
    // 0 and nothing mean never: longer than any number
    const days = (v: string | null | undefined): number => (Number(v ?? 0) === 0 ? Infinity : Number(v));
    for (const s of changed(group)) {
      const entered = (typed[s.key] ?? '').trim();
      const next = entered === '' ? s.default : entered;
      if (s.kind === 'number' && t.has?.(`admin.lower.${s.key}`) && days(next) < days(current(s)))
        return t(`admin.lower.${s.key}`, { value: next ?? '' });
    }
    return undefined;
  }

  async function save(group: string): Promise<void> {
    asking = undefined;
    const values = Object.fromEntries(
      changed(group).map((s) => [s.key, s.kind === 'secret' ? (typed[s.key] ?? '') : (typed[s.key] ?? '').trim()]),
    );
    busy = group;
    failed = undefined;
    const r = await client.change(under(prefix, requests.tarolAdminChangeSettings({ values })));
    if (r.ok) {
      await settings.refresh();
      typed = Object.fromEntries(Object.entries(typed).filter(([k]) => !(k in values)));
      toasts.show(t('admin.saved'), { kind: 'success' });
    } else {
      const key = r.violation.kind === 'error' ? r.violation.extensions?.['setting'] : undefined;
      failed = { group, key: typeof key === 'string' ? key : undefined, text: refusal(t, r) };
    }
    busy = undefined;
  }

  async function test(group: string): Promise<void> {
    busy = group;
    failed = undefined;
    const r = await client.change(under(prefix, requests.tarolAdminTestSettings({ group })));
    busy = undefined;
    if (r.ok) toasts.show(t('admin.tested'), { kind: 'success' });
    else {
      // what the mail server answered is for the administrator, who has to repair it
      const detail =
        r.violation.kind === 'error' && r.violation.code === 'Settings.Test' ? r.violation.detail : undefined;
      failed = { group, text: [refusal(t, r), detail].filter((x) => x).join(' ') };
    }
  }

  const error = (s: SettingView): string | undefined => (failed?.key === s.key ? failed.text : undefined);
</script>

<AskBeforeLeaving when={() => groups.some((g) => changed(g).length > 0)} />
{#if none}
  <p>{t('admin.noSettings')}</p>
{:else}
  <QueryState state={settings}>
    {#each groups as group (group)}
      {const locked = $derived(of(group).some((s) => s.locked))}
      <form
        class="t-admin-settings"
        novalidate
        onsubmit={(e) => {
          e.preventDefault();
          const text = warning(group);
          if (text) asking = { group, text };
          else void save(group);
        }}
      >
        <h2>{label('group', group)}</h2>
        {#if locked}<p>{t('admin.locked')}</p>{/if}
        {#each of(group) as s (s.key)}
          {#if s.kind === 'switch'}
            <Checkbox
              label={label('set', s.key)}
              hint={hint(s)}
              error={error(s)}
              disabled={locked}
              bind:checked={() => shown(s) === 'true', (v) => (typed[s.key] = String(v))}
            />
          {:else}
            <TextField
              label={label('set', s.key)}
              hint={hint(s)}
              error={error(s)}
              disabled={locked}
              type={s.kind === 'secret' ? 'password' : 'text'}
              autocomplete={s.kind === 'secret' ? 'new-password' : 'off'}
              inputmode={s.kind === 'number' ? 'numeric' : undefined}
              bind:value={
                () => shown(s),
                (v) => {
                  if (s.kind === 'secret' && !v)
                    typed = Object.fromEntries(Object.entries(typed).filter(([k]) => k !== s.key));
                  else typed[s.key] = v;
                }
              }
            />
            {#if s.kind === 'secret' && s.isSet && !locked}
              <Checkbox
                label={t('admin.secretRemove')}
                bind:checked={
                  () => typed[s.key] === '',
                  (v) => {
                    typed = Object.fromEntries(Object.entries(typed).filter(([k]) => k !== s.key));
                    if (v) typed[s.key] = '';
                  }
                }
              />
            {/if}
          {/if}
        {/each}
        {#if failed?.group === group && !failed.key}<p class="t-admin-error" role="alert">{failed.text}</p>{/if}
        <div class="t-admin-actions">
          {#if !locked}<Button type="submit" loading={busy === group} disabled={changed(group).length === 0}>
              {t('admin.save')}
            </Button>{/if}
          {#if of(group).some((s) => s.testable)}<Button
              variant="secondary"
              disabled={busy !== undefined || changed(group).length > 0}
              onclick={() => void test(group)}
            >
              {t('admin.test')}
            </Button>{/if}
        </div>
      </form>
    {/each}
  </QueryState>
{/if}

<Dialog open={asking !== undefined} title={t('admin.settings')} onclose={() => (asking = undefined)}>
  <p>{asking?.text ?? ''}</p>
  {#snippet footer()}
    <Button variant="secondary" onclick={() => (asking = undefined)}>{t('admin.cancel')}</Button>
    <Button variant="danger" onclick={() => void (asking && save(asking.group))}>{t('admin.confirm')}</Button>
  {/snippet}
</Dialog>

<style>
  .t-admin-settings {
    display: grid;
    gap: var(--t-space-4);
    max-inline-size: 40rem;
    margin-block-end: var(--t-space-6);
  }
  .t-admin-settings h2,
  .t-admin-settings p {
    margin: 0;
  }
  .t-admin-settings h2 {
    font-size: var(--t-text-lg);
  }
  .t-admin-actions {
    display: flex;
    gap: var(--t-space-2);
  }
  .t-admin-error {
    color: var(--t-color-danger);
  }
</style>
