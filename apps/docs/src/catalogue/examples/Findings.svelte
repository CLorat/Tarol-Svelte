<script lang="ts">
  import { Findings, ScreenApp } from '@clorat/tarol-components';
  import { api, app, texts } from '../screens-demo.js';

  // the demo backend's findings: Tarol-Net's `GET /findings`, which tarol-codegen writes as `requests.tarolFindings`
  const withFindings = {
    ...api,
    requests: { ...api.requests, tarolFindings: (query: object) => ({ path: '/findings', query }) },
  };
  // a finding's message is the model's text `finding.<code>`, its `{values}` filled in
  const messages = {
    ...texts,
    'finding.auction-unsold': '{title} ended on {ends} without a bid above its reserve.',
    'finding.reserve-not-met': 'The highest bid for {title} is below its reserve.',
    'finding.seller-unverified': 'The seller {seller} has not confirmed their address.',
  };
</script>

<!-- what needs attention, linked to each item's detail; a finding about an aggregate no screen shows stays text -->
{#snippet page()}
  <Findings title="Needs attention" refresh={0} />
{/snippet}

<ScreenApp
  {app}
  api={withFindings}
  roles={['seller']}
  texts={messages}
  title="Auctions"
  navLabel="Screens"
  base="/components/Findings"
  screens={{ AuctionsScreen: page }}
/>
