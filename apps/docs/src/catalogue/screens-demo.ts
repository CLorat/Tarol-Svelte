// The screens of the demo auctions, as Tarol-Language's `screens.ts` writes them for a model with one screen, and the
// sample's generated client (tarol-codegen, src/artflow/api.ts): what the catalogue's screen examples run on.
import type { ScreenAppModel, ScreenModel } from '@clorat/tarol-components';
import { requests, rules, shapes } from '../artflow/api.js';

const screens: readonly ScreenModel[] = [
  {
    name: 'AuctionsScreen',
    route: '/auctions',
    title: 'screen.AuctionsScreen',
    reads: [
      { kind: 'list', request: 'auctionSearch', aggregate: 'Auction', route: '/auctions' },
      { kind: 'view', request: 'auctionView', aggregate: 'Auction', route: '/auctions/:id' },
    ],
    actions: [
      { request: 'createAuction', label: 'command.CreateAuction', aggregate: 'Auction', kind: 'create' },
      { request: 'placeBid', label: 'command.PlaceBid', aggregate: 'Auction', kind: 'change' },
      { request: 'settleAuction', label: 'command.SettleAuction', aggregate: 'Auction', kind: 'change' },
    ],
    navigation: { hidden: false },
  },
];

/** The model's screens (every role may open them here; the server decides). */
export const app: ScreenAppModel = {
  screens,
  reads: {
    auctionSearch: {
      kind: 'list',
      aggregate: 'Auction',
      columns: ['seller', 'reserve', 'highestBid', 'bids'],
      // `search title, seller` in the model: the demo backend answers `?q=`, the sample's own list has no search
      search: ['title', 'seller'],
    },
    auctionView: { kind: 'view', aggregate: 'Auction' },
  },
  // the demo backend names its rows by title
  pickers: { Auction: { list: 'auctionSearch', label: 'title' } },
  hints: {},
  errorFields: {},
  navigation: () => screens,
  actions: (screen) => screen.actions,
};

/** The generated client as ScreenApp takes it. */
export const api = { requests, rules, shapes };

/** The model's texts (Tarol-Language's `messages.ts`); what is missing is humanized from the names. */
export const texts: Readonly<Record<string, string>> = {
  'screen.AuctionsScreen': 'Auctions',
  'command.PlaceBid': 'Place bid',
  'field.Auction.highestBid': 'Highest bid',
};
