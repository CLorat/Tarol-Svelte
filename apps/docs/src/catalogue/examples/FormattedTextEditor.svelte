<script lang="ts">
  import { mark, type FormattedText } from '@clorat/tarol-richtext';
  import { FormattedTextEditor } from '@clorat/tarol-richtext/svelte';
  import { guide, image, kinds, names, rules, search, styles } from '../texts-demo.js';

  let value = $state.raw<FormattedText>(guide);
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
<!-- the mark of what an application saves: two texts that are the same have the same -->
<p>{#await mark(value) then now}Its mark: <code>{now.slice(0, 12)}</code>{/await}</p>
