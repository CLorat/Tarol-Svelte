import type { Result } from '@clorat/tarol-client';
import { en } from '@clorat/tarol-design';
import { flushSync, mount, unmount, type Component } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@clorat/tarol-design/tokens.css';
import { adminDe, adminEn, adminErrors } from '../src/lib/index.js';
import { expectAccessible } from './axe.js';
import { fakeAdmin } from './fake.js';
import Host from './fixtures/Host.svelte';

let mounted: ReturnType<typeof mount> | undefined;
function render<P extends Record<string, unknown>>(component: Component<P>, props: NoInfer<P>): void {
  mounted = mount(component, { target: document.body, props });
  flushSync();
}
afterEach(() => {
  if (mounted) void unmount(mounted);
  mounted = undefined;
  document.body.innerHTML = '';
});

describe('dead letters', () => {
  it('lists the kinds and the dead letters, re-drives and discards after a confirmation', async () => {
    const f = fakeAdmin();
    render(Host, { client: f.client });
    await expect.element(page.getByRole('combobox', { name: 'Kind' })).toHaveValue('jobs');
    await userEvent.selectOptions(page.getByRole('combobox', { name: 'Kind' }), 'reactions');
    const grid = page.getByRole('grid', { name: 'Dead letters' });
    await expect.element(grid.getByText('Reactions.Step2')).toBeInTheDocument();
    await expectAccessible();

    await page.getByRole('button', { name: 'Actions 1' }).click();
    await page.getByRole('menuitem', { name: 'Re-drive' }).click();
    await expect.element(page.getByRole('dialog').getByText('Re-drive dead letter 1? It runs again.')).toBeVisible();
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect.element(page.getByText('Re-driven: 1.')).toBeInTheDocument();
    expect(f.calls).toContainEqual({ method: 'POST', path: '/tarol/admin/dead/reactions/1/redrive', query: {} });

    await page.getByRole('button', { name: 'Actions 2' }).click();
    await page.getByRole('menuitem', { name: 'Discard' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    expect(f.calls.filter((c) => c.method === 'DELETE')).toHaveLength(0); // cancelled: nothing sent
    await page.getByRole('button', { name: 'Actions 2' }).click();
    await page.getByRole('menuitem', { name: 'Discard' }).click();
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect.element(page.getByText('Discarded.')).toBeInTheDocument();
    expect(f.calls).toContainEqual({ method: 'DELETE', path: '/tarol/admin/dead/reactions/2', query: {} });

    await page.getByRole('button', { name: 'Re-drive all' }).click();
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect.element(page.getByText('Re-driven: 2.')).toBeInTheDocument();
  });

  it('shows a refused action by its code and reference', async () => {
    const f = fakeAdmin((c) =>
      c.method === 'POST'
        ? {
            ok: false,
            status: 404,
            requestId: 'r-9',
            violation: { kind: 'error', code: 'Admin.NotFound', detail: 'no dead letter 1 of kind reactions' },
          }
        : undefined,
    );
    render(Host, { client: f.client, prefix: '/ops/' });
    await userEvent.selectOptions(page.getByRole('combobox', { name: 'Kind' }), 'reactions');
    await page.getByRole('button', { name: 'Actions 1' }).click();
    await page.getByRole('menuitem', { name: 'Re-drive' }).click();
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect
      .element(page.getByText('This dead letter does not exist (any more). Reference: r-9'))
      .toBeInTheDocument();
    expect(f.calls).toContainEqual({ method: 'POST', path: '/ops/dead/reactions/1/redrive', query: {} });
  });

  it('shows the 403 of a user without the admin role, with its reference', async () => {
    const f = fakeAdmin(() => ({
      ok: false,
      status: 403,
      requestId: 'r-1',
      violation: { kind: 'error', code: 'Auth.Forbidden' },
    }));
    render(Host, { client: f.client });
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent('You are not allowed to do this. Reference: r-1 Try again');
    await expectAccessible();
  });
});

describe('projections', () => {
  it('offers to drop only a superseded version, and shows the backend refusal', async () => {
    let refuse = false;
    const f = fakeAdmin((c) =>
      c.method === 'DELETE' && refuse
        ? { ok: false, status: 409, violation: { kind: 'error', code: 'Projection.Drop' } }
        : undefined,
    );
    render(Host, { client: f.client, section: 'projections' });
    const table = page.getByRole('table', { name: 'Projections' });
    await expect.element(table.getByRole('row')).toHaveLength(3);
    expect(document.querySelectorAll('tbody button')).toHaveLength(1); // the current version has no drop
    await page.getByRole('button', { name: 'Drop auction-list v1' }).click();
    await expect
      .element(page.getByRole('dialog').getByText('Drop auction-list v1? Its table is deleted.'))
      .toBeVisible();
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect.element(page.getByText('Dropped.')).toBeInTheDocument();
    expect(f.calls).toContainEqual({ method: 'DELETE', path: '/tarol/admin/projections/auction-list/1', query: {} });
    refuse = true;
    await page.getByRole('button', { name: 'Drop auction-list v1' }).click();
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect.element(page.getByText('Only superseded versions can be dropped.')).toBeInTheDocument();
    await expectAccessible();
  });
});

describe('data subject', () => {
  const id = '01a1fa48-b4d9-7175-9ea2-afe1328ee641';

  it('exports as a download, and erases after typing the id; an incomplete erasure can be repeated', async () => {
    let incomplete = true;
    const f = fakeAdmin((c) => {
      if (!c.path.endsWith('/erase') || !incomplete) return undefined;
      incomplete = false;
      return {
        ok: false,
        status: 409,
        requestId: 'r-5',
        violation: {
          kind: 'error',
          code: 'DataProtection.ErasureIncomplete',
          detail: 'search',
          extensions: { failed: ['search'] },
        },
      };
    });
    render(Host, { client: f.client, section: 'subject' });
    await userEvent.type(page.getByLabelText(/Subject id/), id);
    await page.getByRole('button', { name: 'Export' }).click();
    const link = page.getByRole('link', { name: 'Download the export (1 events)' });
    await expect.element(link).toHaveAttribute('download', `${id}.json`);
    expect(f.calls).toContainEqual({
      method: 'GET',
      path: `/tarol/admin/subjects/${id}/export`,
      query: { tenant: '00000000-0000-0000-0000-000000000000' },
    });

    await page.getByRole('button', { name: 'Erase personal data' }).click();
    const dialog = page.getByRole('dialog');
    const erase = dialog.getByRole('button', { name: 'Erase personal data' });
    await expect.element(erase).toBeDisabled();
    await userEvent.type(dialog.getByLabelText(/Type the subject id/), id);
    await expect.element(erase).toBeEnabled();
    await erase.click();
    await expect
      .element(page.getByRole('alert'))
      .toHaveTextContent(
        'The erasure did not finish everywhere. Reference: r-5 Not finished in: search. Try again. Try again',
      );
    expect(f.calls).toContainEqual({
      method: 'POST',
      path: `/tarol/admin/subjects/${id}/erase`,
      query: { tenant: '00000000-0000-0000-0000-000000000000' },
    });
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect.element(page.getByRole('status').getByText('Erased (1 streams).')).toBeInTheDocument();
    await expectAccessible();
  });

  it('drops the download of an export once the subject is erased or exported again', async () => {
    // the old export holds the personal data the erasure removed: it must not stay offered (and the e2e must not download it)
    let erased = false;
    let releaseExport: (() => void) | undefined;
    const f = fakeAdmin((c) => {
      if (c.path.endsWith('/erase')) erased = true;
      if (!c.path.endsWith('/export') || !erased) return undefined;
      // the export after the erasure answers only when the test lets it
      return new Promise<Result<unknown>>((resolve) => {
        releaseExport = () => {
          resolve({ ok: true, value: { events: [] }, status: 200, replayed: false, stale: false, notModified: false });
        };
      });
    });
    render(Host, { client: f.client, section: 'subject' });
    await userEvent.type(page.getByLabelText(/Subject id/), id);
    await page.getByRole('button', { name: 'Export' }).click();
    const link = page.getByRole('link', { name: /^Download the export/ });
    await expect.element(link).toBeInTheDocument();

    await page.getByRole('button', { name: 'Erase personal data' }).click();
    const dialog = page.getByRole('dialog');
    await userEvent.type(dialog.getByLabelText(/Type the subject id/), id);
    await dialog.getByRole('button', { name: 'Erase personal data' }).click();
    await expect.element(page.getByRole('status').getByText('Erased (1 streams).')).toBeInTheDocument();
    await expect.element(link).not.toBeInTheDocument();

    await page.getByRole('button', { name: 'Export' }).click();
    await expect.element(link).not.toBeInTheDocument(); // the new export is still on its way
    releaseExport?.();
    await expect.element(link).toBeInTheDocument();
  });

  it('speaks German with adminDe', async () => {
    render(Host, { client: fakeAdmin().client, section: 'subject', locale: 'de' });
    await expect.element(page.getByRole('button', { name: 'Personenbezogene Daten löschen' })).toBeInTheDocument();
  });
});

describe('messages', () => {
  it('has the same keys in English and German, and a message for every code of the admin entry', () => {
    expect(Object.keys(adminDe).sort()).toEqual(Object.keys(adminEn).sort());
    const codes = new Set(Object.values(adminErrors).flat());
    for (const code of codes) expect(code in adminEn || code in en, code).toBe(true);
  });
});

describe('settings', () => {
  const put = '/tarol/admin/settings';
  const sent = (f: ReturnType<typeof fakeAdmin>) => f.calls.filter((c) => c.method === 'PUT').map((c) => c.body);
  const refused = (code: string, more: object = {}): Result<unknown> => ({
    ok: false,
    status: 409,
    violation: { kind: 'error', code, ...more },
  });
  const mail = () => page.getByRole('textbox', { name: 'Server' });
  const days = () => page.getByRole('textbox', { name: /Forget users after/ });
  const save = (n: number) => page.getByRole('button', { name: 'Save' }).nth(n);

  it('saves only what changed, asks before users are forgotten sooner, not before later or never', async () => {
    const f = fakeAdmin();
    render(Host, { client: f.client });
    await page.getByRole('tab', { name: 'Settings' }).click();
    await expect.element(days()).toHaveValue('365');
    await expect.element(page.getByText(/Changed by ida/)).toBeVisible();
    await expect.element(save(1)).toBeDisabled();
    await expectAccessible();

    await userEvent.fill(days(), '30');
    await save(1).click();
    await expect.element(page.getByRole('dialog').getByText(/not here for 30 days are deleted for good/)).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    expect(sent(f)).toEqual([]);
    await save(1).click();
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect.element(page.getByText('Saved.')).toBeInTheDocument();
    for (const later of ['730', '0']) {
      await userEvent.fill(days(), later);
      await save(1).click();
      await expect.element(save(1)).toBeDisabled();
    }
    expect(sent(f)).toEqual(['30', '730', '0'].map((v) => ({ values: { 'Tarol:Users:ForgetAfterDays': v } })));
  });

  it('never shows the password, sends a typed one, and shows a refusal at its field', async () => {
    let refuse = true;
    const f = fakeAdmin((c) =>
      c.path === put && c.method === 'PUT' && refuse
        ? refused('Settings.SecretAgain', { extensions: { setting: 'Tarol:Mail:Password' } })
        : undefined,
    );
    render(Host, { client: f.client });
    await page.getByRole('tab', { name: 'Settings' }).click();
    const password = page.getByLabelText('Password', { exact: true });
    await expect.element(password).toHaveValue('');
    await expect.element(password).toHaveAttribute('type', 'password');
    await userEvent.fill(mail(), 'other.example.com');
    await expect.element(page.getByRole('button', { name: 'Send a test e-mail' })).toBeDisabled(); // it would test the old one
    await save(0).click();
    await expect.element(password).toHaveAccessibleDescription(/enter the password again/);
    refuse = false;
    await userEvent.fill(password, 'pw 2');
    await save(0).click();
    await expect.element(password).toHaveValue('');
    expect(sent(f)).toEqual([
      { values: { 'Tarol:Mail:Host': 'other.example.com' } },
      { values: { 'Tarol:Mail:Host': 'other.example.com', 'Tarol:Mail:Password': 'pw 2' } },
    ]);
    await page.getByRole('checkbox', { name: 'Remove the stored password' }).click();
    await save(0).click();
    await expect.poll(() => sent(f).at(-1)).toEqual({ values: { 'Tarol:Mail:Password': '' } });
  });

  it('asks before what was typed and not saved is lost: another section, a closed tab', async () => {
    const f = fakeAdmin();
    render(Host, { client: f.client });
    const isHeld = (): boolean => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    const question = page.getByRole('dialog', { name: 'Leave without saving?' });
    const settings = page.getByRole('tab', { name: 'Settings' });
    await settings.click();
    await expect.element(mail()).toBeVisible();
    const before = (mail().element() as HTMLInputElement).value;
    expect(isHeld()).toBe(false);
    await userEvent.fill(mail(), 'other.example.com');
    expect(isHeld()).toBe(true);
    await page.getByRole('tab', { name: 'Dead letters' }).click();
    await question.getByRole('button', { name: 'Stay' }).click();
    await expect.element(mail()).toHaveValue('other.example.com');
    await userEvent.fill(mail(), before);
    expect(isHeld()).toBe(false);
    await userEvent.fill(mail(), 'other.example.com');
    await save(0).click();
    await expect.element(page.getByText('Saved.')).toBeInTheDocument();
    await expect.poll(isHeld).toBe(false);
    await page.getByRole('tab', { name: 'Dead letters' }).click();
    await expect.element(settings).toHaveAttribute('aria-selected', 'false');
    expect(question.query()).toBeNull();
  });

  it('sends a test e-mail and says what the server answered', async () => {
    let wrong = true;
    const f = fakeAdmin((c) =>
      c.path.endsWith('/settings/test') && wrong
        ? refused('Settings.Test', { detail: 'Connection refused' })
        : undefined,
    );
    render(Host, { client: f.client });
    await page.getByRole('tab', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Send a test e-mail' }).click();
    await expect.element(page.getByRole('alert')).toHaveTextContent('It did not work. Connection refused');
    wrong = false;
    await page.getByRole('button', { name: 'Send a test e-mail' }).click();
    await expect.element(page.getByText('The test e-mail was sent to your address.')).toBeInTheDocument();
    expect(f.calls.at(-1)).toMatchObject({ path: '/tarol/admin/settings/test', query: { group: 'Tarol:Mail' } });
  });

  it('shows what the deployment decided without changing it, and says when there is nothing to set', async () => {
    const locked = {
      group: 'Tarol:Mail',
      kind: 'text',
      value: 'fixed.example.com',
      default: null,
      isSet: true,
      locked: true,
    };
    const rest = { testable: false, min: null, max: null, zeroTurnsOff: false, changedBy: null, changedAt: null };
    const f = fakeAdmin((c) =>
      c.path === put
        ? ({
            ok: true,
            status: 200,
            value: [{ key: 'Tarol:Mail:Host', ...locked, ...rest }],
          } as unknown as Result<unknown>)
        : undefined,
    );
    render(Host, { client: f.client });
    await page.getByRole('tab', { name: 'Settings' }).click();
    await expect.element(mail()).toBeDisabled();
    await expect.element(page.getByText(/Set by the deployment/)).toBeVisible();
    expect(page.getByRole('button', { name: 'Save' }).query()).toBeNull();
    if (mounted) void unmount(mounted);
    document.body.innerHTML = '';

    const none = fakeAdmin((c) => (c.path === put ? { ...refused('NotFound'), status: 404 } : undefined));
    render(Host, { client: none.client });
    await page.getByRole('tab', { name: 'Settings' }).click();
    await expect.element(page.getByText('This application has no settings to change here.')).toBeVisible();
  });
});
