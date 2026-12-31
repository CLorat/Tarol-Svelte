<script lang="ts">
  import { FormattedTextView } from '@clorat/tarol-richtext/svelte';
  import { guide, href, image, kinds, names, styles } from '../texts-demo.js';
</script>

<!-- it stands below an h2 of the page, so its own headings begin with h3 -->
<FormattedTextView text={guide} {names} {kinds} {styles} {image} {href} rank={3} />
