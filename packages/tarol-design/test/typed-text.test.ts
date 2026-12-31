// What is typed in a Combobox and not chosen: an app that binds `text` keeps it, and Enter chooses instead of sending the form
// (docs/migration/meridian-requests-3.md).
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../dist/tokens.css';
import { expectAccessible } from './axe.js';
import Typed from './fixtures/Typed.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (app) await unmount(app);
  app = undefined;
  document.body.innerHTML = '';
});
function render(props: ComponentProps<typeof Typed> = {}): void {
  app = mount(Typed, { target: document.body, props });
  flushSync();
}
const box = (name: string) => page.getByRole('combobox', { name });
const press = (keys: string) => userEvent.keyboard(keys);
const type = async (name: string, text: string): Promise<void> => {
  await userEvent.click(box(name));
  await press(text);
};
const listed = (): string[] =>
  [...document.querySelectorAll('.t-listbox:popover-open [role=option]')].map((o) => o.textContent.trim());
const values = () =>
  JSON.parse(document.querySelector('[data-testid=values]')?.textContent ?? '{}') as Record<string, unknown>;

describe('the text of a combobox', () => {
  it('stays when the box is left and an app reads it', async () => {
    render();
    await type('City', 'Bre');
    await press('{Tab}');
    await expect.element(box('City')).toHaveValue('Bre');
    expect(values()).toMatchObject({ typed: 'Bre', city: null });
    expect(listed()).toEqual([]);
    // back in the box, the list is the one for the text
    await userEvent.click(box('City'));
    expect(listed()).toEqual(['Bremen', 'Bremerhaven']);
    await expectAccessible();
  });

  it('stays beside the value chosen before, and spaces give way to it', async () => {
    render({ start: 'Bern' });
    await expect.element(box('City')).toHaveValue('Bern');
    expect(values()['typed']).toBe('Bern');
    await userEvent.fill(box('City'), 'Ber');
    await press('{Tab}');
    await expect.element(box('City')).toHaveValue('Ber');
    expect(values()).toMatchObject({ typed: 'Ber', city: 'Bern' });
    await userEvent.fill(box('City'), '  ');
    await press('{Tab}');
    await expect.element(box('City')).toHaveValue('Bern');
    // emptied by hand, nothing is chosen
    await userEvent.fill(box('City'), '');
    await press('{Tab}');
    expect(values()).toMatchObject({ typed: '', city: null });
  });

  it('is emptied by the app, and set by it when it chooses', async () => {
    render();
    await type('City', 'Bre');
    await userEvent.click(page.getByRole('button', { name: 'Empty' }));
    await expect.element(box('City')).toHaveValue('');
    await type('City', 'x');
    await userEvent.click(page.getByRole('button', { name: 'Pick Bern' }));
    await expect.element(box('City')).toHaveValue('Bern');
    expect(values()['typed']).toBe('Bern');
  });

  it('shows the choice again when the app takes back what is typed beside it', async () => {
    render({ start: 'Bern' });
    await userEvent.fill(box('City'), 'Ber');
    await userEvent.click(page.getByRole('button', { name: 'Empty' }));
    await expect.element(box('City')).toHaveValue('Bern');
    expect(values()).toMatchObject({ typed: 'Bern', city: 'Bern' });
  });

  it('is still there for an app that hears Enter above the box', async () => {
    render();
    await type('City', 'Bre{Enter}');
    expect(values()).toMatchObject({ left: 'Bre', city: null });
    await userEvent.fill(box('City'), 'Bern');
    await press('{Enter}');
    expect(values()).toMatchObject({ left: 'Bern', city: 'Bern' });
  });

  it('starts with what the app has', async () => {
    render({ initial: 'Brem' });
    await expect.element(box('City')).toHaveValue('Brem');
    await userEvent.click(box('City'));
    expect(listed()).toEqual(['Bremen', 'Bremerhaven']);
  });

  it('goes back to the chosen option when nobody reads it', async () => {
    render({ start: 'Bern' });
    await userEvent.fill(box('Plain'), 'Bre');
    await press('{Tab}');
    await expect.element(box('Plain')).toHaveValue('Bern');
  });

  it("is not taken away by the server's answer that lacks the option chosen before", async () => {
    render({ start: 'Bern', answer: (q: string) => (q.startsWith('Bre') ? ['Bremen', 'Bremerhaven'] : undefined) });
    await userEvent.fill(box('Server'), 'Bre');
    await expect.poll(listed).toEqual(['Bremen', 'Bremerhaven']);
    await expect.element(box('Server')).toHaveValue('Bre');
  });

  it('is not taken away while it is the name of the choice and the server has not answered', async () => {
    let answer!: (rows: string[]) => void;
    const later = () => new Promise<string[]>((done) => (answer = done));
    render({ start: 'Bern', answer: (q: string) => (q === 'Ber' ? ['Berlin', 'Bern'] : later()) });
    await userEvent.fill(box('Server'), 'Ber');
    await expect.poll(listed).toEqual(['Berlin', 'Bern']);
    await press('n');
    await expect.element(box('Server')).toHaveValue('Bern');
    await press('a');
    await expect.element(box('Server')).toHaveValue('Berna');
    answer(['Bernau']);
    await expect.poll(listed).toEqual(['Bernau']);
    await expect.element(box('Server')).toHaveValue('Berna');
    await press('{Tab}');
    await userEvent.click(page.getByRole('button', { name: 'Loud hits' }));
    await expect.element(box('Server')).toHaveValue('BERN');
  });

  it('follows a new name of the choice, also when its options were gone in between', async () => {
    render({ start: 'Bern' });
    await userEvent.click(page.getByRole('button', { name: 'No hits' }));
    await expect.element(box('Server')).toHaveValue('Bern');
    await userEvent.click(page.getByRole('button', { name: 'Loud hits' }));
    await expect.element(box('Server')).toHaveValue('BERN');
  });

  it('is empty after each choice of a box that adds to a list', async () => {
    render();
    await type('Add', 'Berl');
    expect(values()['adding']).toBe('Berl');
    await press('{Enter}');
    expect(values()).toMatchObject({ added: ['Berlin'], adding: '', sent: 0 });
    await expect.element(box('Add')).toHaveValue('');
  });
});

describe('Enter in a combobox', () => {
  it('takes the only option shown, and sends the form with the next one', async () => {
    render();
    await type('Plain', 'berl{Enter}');
    expect(values()).toMatchObject({ plain: 'Berlin', sent: 0 });
    await expect.element(box('Plain')).toHaveValue('Berlin');
    await press('{Enter}');
    expect(values()['sent']).toBe(1);
  });

  it('takes the option of exactly this name among others, whatever its capitals', async () => {
    render();
    await type('Plain', ' bremen {Enter}');
    expect(values()).toMatchObject({ plain: 'Bremen', sent: 0 });
  });

  it('neither chooses nor sends where several can be meant, and shows them', async () => {
    render();
    await type('Plain', 'Bre{Escape}');
    expect(listed()).toEqual([]);
    await press('{Enter}');
    expect(listed()).toEqual(['Bremen', 'Bremerhaven']);
    await expect.element(box('Plain')).toHaveValue('Bre');
    // two of the same name
    await userEvent.fill(box('Twice'), 'Bremen');
    await press('{Enter}');
    expect(values()).toMatchObject({ plain: null, twice: null, sent: 0 });
  });

  it('neither chooses nor sends where nothing matches, and says so', async () => {
    render();
    await type('Plain', 'Paris{Enter}');
    await expect.element(page.getByText('No matches.')).toBeVisible();
    expect(values()).toMatchObject({ plain: null, sent: 0 });
  });

  it('says what the app says where there is nothing to choose', async () => {
    render({ failed: true, answer: () => [] });
    await type('Server', 'Paris');
    await expect.element(page.getByRole('status').getByText('The search failed.')).toBeVisible();
    expect(page.getByText('No matches.').query()).toBeNull();
  });

  it("takes from a server's answer the exact name only: there may be more than it shows", async () => {
    render({ answer: (q: string) => ['Berlin', 'Bern'].filter((c) => c.startsWith(q)) });
    await type('Server', 'Berl{Enter}');
    expect(values()).toMatchObject({ found: null, sent: 0 });
    await press('in{Enter}');
    expect(values()).toMatchObject({ found: 'Berlin', sent: 0 });
  });

  it("takes the only one of a server's answer that is known to hold every match", async () => {
    render({ complete: true, answer: (q: string) => (q === 'B' ? ['Berlin', 'Bern'] : ['Berlin']) });
    await type('Server', 'B{Enter}');
    expect(values()['found']).toBeNull();
    await press('erl{Enter}');
    expect(values()).toMatchObject({ found: 'Berlin', sent: 0 });
  });

  it('takes the exact name only of options that are a part of all there are', async () => {
    render({ part: true });
    await type('Plain', 'Berl{Enter}');
    expect(values()).toMatchObject({ plain: null, sent: 0 });
    expect(listed()).toEqual(['Berlin']);
    await press('in{Enter}');
    expect(values()).toMatchObject({ plain: 'Berlin', sent: 0 });
  });

  it('waits for the rest of a list that is loading', async () => {
    render({ loading: true });
    await type('City', 'Berl{Enter}');
    expect(values()).toMatchObject({ city: null, sent: 0 });
    await press('in{Enter}');
    expect(values()['city']).toBe('Berlin');
  });

  it('chooses as soon as the answer is there, by the same rule', async () => {
    const answers: ((rows: string[]) => void)[] = [];
    const answer = () => new Promise<string[]>((done) => answers.push(done));
    render({ complete: true, answer });
    await type('Server', 'Berl{Enter}');
    expect(values()).toMatchObject({ found: null, sent: 0 });
    answers.at(-1)?.(['Berlin']);
    await expect.poll(() => values()['found']).toBe('Berlin');
    await expect.element(box('Server')).toHaveValue('Berlin');
    expect(listed()).toEqual([]);
    // several can be meant: they are shown, and nothing is chosen later on
    await userEvent.fill(box('Server'), 'Bre');
    await press('{Enter}');
    answers.at(-1)?.(['Bremen', 'Bremerhaven']);
    await expect.poll(listed).toEqual(['Bremen', 'Bremerhaven']);
    await press('m');
    answers.at(-1)?.(['Bremen']);
    await expect.poll(listed).toEqual(['Bremen']);
    expect(values()).toMatchObject({ found: 'Berlin', sent: 0 });
  });

  it('forgets that key once somebody types on, closes the list or leaves', async () => {
    for (const next of ['i', '{Escape}', '{Tab}']) {
      const answers: ((rows: string[]) => void)[] = [];
      render({ complete: true, answer: () => new Promise<string[]>((done) => answers.push(done)) });
      await type('Server', `Berl{Enter}${next}`);
      answers.at(-1)?.(['Berlin']);
      await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
      expect(values()).toMatchObject({ found: null, sent: 0 });
      if (app) await unmount(app);
      document.body.innerHTML = '';
      app = undefined;
    }
  });

  it('sends the form when nothing is typed, or only what is chosen', async () => {
    render({ start: 'Bern' });
    await userEvent.click(box('Plain'));
    await press('{Enter}');
    expect(values()['sent']).toBe(1);
    await press('{Tab} {Enter}');
    await expect.element(box('Twice')).toHaveFocus();
    expect(values()['sent']).toBe(2);
  });

  it("is the input method's while a word is composed", async () => {
    render();
    await type('Plain', 'Berl');
    const input = box('Plain').element();
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }),
    );
    flushSync();
    expect(values()).toMatchObject({ plain: null, sent: 0 });
  });
});
