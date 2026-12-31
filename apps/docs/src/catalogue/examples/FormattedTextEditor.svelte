<script lang="ts">
  import { mark } from '@clorat/tarol-richtext';
  import { FormattedTextEditor } from '@clorat/tarol-richtext/svelte';
  import { guide, image, kinds, names, rules, search, styles } from '../texts-demo.js';

  let value = $state.raw(guide);
  let sent = 0;
  // an application stores the picture and gives its id
  const upload = (): Promise<string> => Promise.resolve(`new${String(++sent)}`);
</script>

<FormattedTextEditor
  label="Work instruction"
  description="What whoever loads has to know. Type @ to link to a role or an asset."
  bind:value
  stored={guide}
  {rules}
  {names}
  {kinds}
  {styles}
  {search}
  {image}
  {upload}
/>
<p>{value === guide ? 'Nothing changed yet' : `Changed: ${mark(value)}`}</p>
