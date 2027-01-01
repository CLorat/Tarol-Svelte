import { mount, unmount, type Component } from 'svelte';
import type { Draw, Drawn } from '../extension.js';

/**
 * Draws an own kind with a Svelte component: its props are what an own kind gets (`Drawn`), and change with it. If it exports
 * a function `focus`, F2 leads to its first control.
 */
export function fromSvelte(component: Component<Drawn, { focus?: () => void }>): Draw {
  return (target, first) => {
    const box = holder(first);
    const made = mount(component, { target, props: box.props });
    return {
      update: box.update,
      destroy() {
        void unmount(made);
      },
      ...(made.focus ? { focus: made.focus } : {}),
    };
  };
}

/** Props that change from outside. */
function holder(first: Drawn): { readonly props: Drawn; readonly update: (now: Drawn) => void } {
  let now = $state.raw(first);
  return {
    props: {
      get data() {
        return now.data;
      },
      get alt() {
        return now.alt;
      },
      get part() {
        return now.part;
      },
      get editing() {
        return now.editing;
      },
      set(data, alt) {
        now.set(data, alt);
      },
    },
    update: (to) => (now = to),
  };
}
