<script lang="ts">
  import { FormattedTextView } from '@clorat/tarol-richtext/svelte';
  import { guide, href, image, kinds, names } from '../texts-demo.js';
</script>

<!-- below the page's h1: the text's first heading is an h2 -->
<FormattedTextView text={guide} {names} {kinds} {image} {href} rank={3} />
