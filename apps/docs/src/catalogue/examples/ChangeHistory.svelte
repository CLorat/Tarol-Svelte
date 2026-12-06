<script lang="ts">
  import { ChangeHistory } from '@clorat/tarol-components';
  import { en, setMessages, translator } from '@clorat/tarol-design';
  import { changeHistory } from '@clorat/tarol-svelte';
  import { firstAuction } from '../demo.js';

  // the generated audit read (`requests.tarolAudit` of tarol-codegen, from MapAudit("/history", …))
  const tarolAudit = (query: { target: readonly string[]; limit: number; after?: string }) => ({
    path: '/history',
    query,
  });
  const history = changeHistory(tarolAudit, () => [firstAuction]);

  // the app's texts, as Tarol-Language generates them in messages.ts (fieldEnums too); "settled" has none: readable
  setMessages(
    translator(
      {
        'event.Auction.Opened': 'Opened',
        'event.Auction.Renamed': 'Renamed',
        'event.Auction.ReserveLowered': 'Reserve lowered',
        'field.Auction.title': 'Title',
        'field.Auction.reserve': 'Reserve',
        'field.Auction.kind': 'Kind',
        'field.Auction.ends': 'Ends',
        'enum.ArtKind.Painting': 'Painting on canvas',
      },
      en,
    ),
  );
  const fieldEnums = { 'Auction.kind': 'ArtKind' };
  const names: Record<string, string> = { [firstAuction]: 'Irises', alice: 'Alice', claude: 'Claude' };
  const label = (id: string): Promise<string | undefined> => Promise.resolve(names[id]);
</script>

<ChangeHistory {history} {label} enums={fieldEnums} showTarget rows={4} />
