<!--
  @component
  Asks before somebody leaves the page, or closes the dialog it stands in, while something there isn't saved: stay, or leave
  and lose it. ChangeForm has it already; put it beside anything else that would be lost, such as a form of your own, an
  upload on its way or a question nobody has answered. It asks at a link, at the browser's back and forward, at Escape and
  the cross of a Dialog, and lets the browser ask when the tab is closed or the page is left for another site. Several that
  have something are one question. It shows nothing itself.
-->
<script lang="ts">
  import { asksFirst } from './leaving.js';

  interface Props {
    /** Whether something would be lost now. It is called when somebody leaves. */
    when: () => boolean;
  }
  const { when }: Props = $props();
  const asks = asksFirst(() => when());
</script>

<span hidden {@attach asks}></span>
