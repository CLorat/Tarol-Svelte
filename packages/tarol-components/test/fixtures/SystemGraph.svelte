<script lang="ts">
  import { ThemeRoot } from '@clorat/tarol-design';
  import { Graph, type GraphEdge } from '../../src/lib/index.js';

  interface System {
    id: string;
    name: string;
    retired?: boolean;
  }
  interface Need extends GraphEdge {
    links: string[];
  }
  const props: {
    nodes: System[];
    edges: Need[];
    links?: boolean;
    onselect?: (s: System) => void;
  } = $props();
</script>

<ThemeRoot locale="en">
  <main>
    <Graph
      caption="System map"
      nodes={props.nodes}
      edges={props.edges}
      nodeKey={(s) => s.id}
      label={(s) => s.name}
      href={props.links === false ? undefined : (s) => `#/systems/${s.id}`}
      onselect={props.onselect}
      edgeLabel={(e) => e.links.join(', ')}
      weight={(e) => e.links.length}
      dimmed={(s) => s.retired === true}
    >
      {#snippet node(s)}<strong>{s.name}</strong>{#if s.retired}{' '}<span>(retired)</span>{/if}{/snippet}
    </Graph>
  </main>
</ThemeRoot>
