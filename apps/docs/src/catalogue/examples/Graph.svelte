<script lang="ts">
  import { Graph, type GraphEdge } from '@clorat/tarol-components';

  // systems and what each needs: an arrow from who needs to what is needed, its width from the number of links
  interface System {
    id: string;
    name: string;
    owner: string;
    retired?: boolean;
  }
  interface Need extends GraphEdge {
    links: string[];
  }
  const systems: System[] = [
    { id: 'crm', name: 'CRM', owner: 'Sales' },
    { id: 'erp', name: 'ERP', owner: 'Finance' },
    { id: 'hub', name: 'Integration Platform', owner: 'IT' },
    { id: 'legacy', name: 'Old Shop', owner: 'IT', retired: true },
    { id: 'dwh', name: 'Reporting', owner: 'Finance' },
    { id: 'shop', name: 'Webshop', owner: 'E-Commerce' },
  ];
  const needs: Need[] = [
    { source: 'shop', target: 'crm', links: ['web > customers'] },
    { source: 'shop', target: 'hub', links: ['web > orders', 'web > stock', 'web > prices'] },
    { source: 'crm', target: 'erp', links: ['sync > accounts'] },
    { source: 'erp', target: 'hub', links: ['erp > events'] },
    { source: 'dwh', target: 'erp', links: ['etl > ledger'] },
    { source: 'hub', target: 'crm', links: ['hub > leads'] },
    { source: 'legacy', target: 'erp', links: ['batch > orders'] },
  ];
  let chosen = $state('');
</script>

<Graph
  caption="System map"
  nodes={systems}
  edges={needs}
  nodeKey={(s: System) => s.id}
  label={(s: System) => s.name}
  onselect={(s: System) => (chosen = s.name)}
  edgeLabel={(e: Need) => e.links.join(', ')}
  weight={(e: Need) => e.links.length}
  dimmed={(s: System) => s.retired === true}
>
  {#snippet node(s: System)}
    <strong class="name">{s.name}</strong>
    <span class="meta">{s.owner}{s.retired ? ' · retired' : ''}</span>
  {/snippet}
</Graph>
<p aria-live="polite">{chosen ? `Chosen: ${chosen}` : 'Choose a system.'}</p>

<style>
  .name,
  .meta {
    display: block;
  }
  .meta {
    color: var(--t-color-fg-muted);
    font-size: var(--t-text-sm);
  }
</style>
