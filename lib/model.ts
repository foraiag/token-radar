// Token Radar v3 — model, board and farm plans for token-radar-01.
//
// A protocol records no token when the snapshot records no market cap, no
// CoinGecko id and no symbol for it. That is DefiLlama's record, not proof:
// say "records no token", never that it has none.
//
// Implied value, radar-3, from the snapshot's own figures only. Two ideas
// keep the board from collapsing into a TVL table:
//   1. Diminishing size: effectiveTvl = tvl^0.85 * medianTvl^0.15, so a
//      whale's tenth billion counts for less than a newcomer's first
//      fifty million, while values stay in dollars at the board median.
//   2. A normalized quality score (0..1), every factor a percentile or a
//      capped share across the board itself, with documented weights:
//        growth        30%  percentile of clamped 7-day TVL change
//        maturity      20%  percentile of age since DefiLlama listing
//        chain breadth 15%  chains deployed, capped at 8
//        peer evidence 15%  live-token peers pricing the category, cap 12
//        size quality  20%  percentile of log TVL (capped by the log)
//      quality = 0.55 + 1.05 * score  (0.55x .. 1.60x)
//   peerRatio = median mcap_usd/tvl_usd of live-token protocols in the
//   same category (at least 3 peers, clamped 0.05..1.50), else the global
//   live median. Zero-cap tokens are not priced peers and are left out.
//   implied = max(1, round(effectiveTvl * peerRatio * quality))
// No protocol name is ever special-cased. Live-token protocols are kept
// apart and shown as the market's own values, never mixed into the board.
//
// Farm plans are category playbooks, not one template: each category has
// its own primary action, second action, weekly cadence, named risk and
// exit, then the plan is priced from the protocol's own figures — capital
// by TVL tier, wallet and gas by chain, hold and review trigger by age
// and 7-day change. The dashboard renders these exact strings.

export interface SnapshotProtocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot {
  as_of: string; source: string; floor_usd: number;
  protocols: SnapshotProtocol[]; watchlist: string[];
}
export interface ModelConstants {
  tvl_exponent: number; quality_floor: number; quality_range: number;
  weights: { growth: number; maturity: number; chains: number; peers: number; size: number };
  growth_floor: number; growth_cap: number; unknown_age_days: number;
  ratio_floor: number; ratio_cap: number; min_peers: number;
  chain_cap: number; peer_cap: number;
}
export const MODEL: ModelConstants = {
  tvl_exponent: 0.85, quality_floor: 0.55, quality_range: 1.05,
  weights: { growth: 0.30, maturity: 0.20, chains: 0.15, peers: 0.15, size: 0.20 },
  growth_floor: -60, growth_cap: 150, unknown_age_days: 365,
  ratio_floor: 0.05, ratio_cap: 1.5, min_peers: 3,
  chain_cap: 8, peer_cap: 12,
};
export const MODEL_VERSION = 'radar-3';
export const LIVE_ROWS = 24;

export interface ScoreParts { growth: number; maturity: number; chains: number; peers: number; size: number; }
export interface FarmStep { text: string; cost: string; time: string; }
export interface BoardRow {
  rank: number; slug: string; name: string; category: string | null;
  chains: string[]; tvl_usd: number; change_7d: number | null;
  mcap_usd: number | null; listed_at: string | null;
  gecko_id: string | null; symbol: string | null;
  token_status: 'pre-token'; age_days: number | null;
  implied_value_usd: number; score: number;
  model: {
    peer_ratio: number; peer_count: number; effective_tvl_usd: number;
    quality_multiplier: number; score: number; parts: ScoreParts;
    growth_pct: number; age_days: number | null;
  };
  farm_steps: string[];
}
export interface RadarRow {
  rank: number; slug: string; name: string; category: string | null;
  chains: string[]; tvl_usd: number; change_7d: number | null;
  mcap_usd: number | null; listed_at: string | null; age_days: number | null;
  implied_value_usd: number; peer_ratio: number; peer_count: number;
  quality_multiplier: number; score: number; parts: ScoreParts;
  watchlist: boolean; farm_steps: string[];
}
export interface LiveRow {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; mcap_usd: number | null; change_7d: number | null;
  ratio: number | null;
}
export interface RadarData {
  as_of: string; source: string; floor_usd: number; model: ModelConstants;
  model_version: string; watchlist_size: number; board_size: number;
  early_size: number; live_size: number; global_peer_ratio: number;
  total_protocols: number; median_tvl_usd: number;
  rows: RadarRow[]; live: LiveRow[];
}
export class SnapshotError extends Error {
  constructor(m: string) { super(m); this.name = 'SnapshotError'; }
}
const DAY_MS = 86_400_000;
function finite(v: unknown, f: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : f;
}
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}
function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
function clampRatio(x: number, m: ModelConstants): number {
  return Math.min(m.ratio_cap, Math.max(m.ratio_floor, x));
}
/** Percentile of v inside xs: share of the board strictly below it, 0..1. */
function percentile(xs: number[], v: number): number {
  if (xs.length < 2) return 0.5;
  let below = 0;
  for (const x of xs) if (x < v) below++;
  return below / (xs.length - 1);
}
/** Live-peer ratios by category, from the snapshot's own live-token rows. */
export function peerRatios(snapshot: Snapshot, model: ModelConstants = MODEL): { byCategory: Map<string, { ratio: number; count: number }>; global: number } {
  const byCat = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.tvl_usd <= 0) continue;
    const r = p.mcap_usd / p.tvl_usd;
    if (!Number.isFinite(r) || r <= 0) continue;
    all.push(r);
    const k = p.category ?? '';
    if (!byCat.has(k)) byCat.set(k, []);
    byCat.get(k)!.push(r);
  }
  const global = clampRatio(median(all), model);
  const byCategory = new Map<string, { ratio: number; count: number }>();
  for (const [k, xs] of byCat) {
    byCategory.set(k, xs.length >= model.min_peers
      ? { ratio: clampRatio(median(xs), model), count: xs.length }
      : { ratio: global, count: xs.length });
  }
  return { byCategory, global };
}
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED = /\b(wrapped|staked|staking)\b/i;
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}
/** Rankable: records no token, and not a wrapped/staked/bridged product of one that trades. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED.test(p.name)) return false;
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return false;
  return true;
}
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

interface Scored {
  p: SnapshotProtocol; age: number | null; peerRatio: number; peerCount: number;
  growthPct: number; parts: ScoreParts; score: number; quality: number;
  effectiveTvl: number; implied: number;
}
function scoreBoard(chosen: SnapshotProtocol[], snapshot: Snapshot, model: ModelConstants): { scored: Scored[]; medianTvl: number } {
  const ratios = peerRatios(snapshot, model);
  const medianTvl = median(chosen.map((p) => p.tvl_usd));
  const growths = chosen.map((p) => Math.min(model.growth_cap, Math.max(model.growth_floor, finite(p.change_7d, 0))));
  const ages = chosen.map((p) => ageDays(snapshot.as_of, p.listed_at) ?? model.unknown_age_days);
  const logTvls = chosen.map((p) => Math.log10(Math.max(1, p.tvl_usd)));
  const w = model.weights;
  const scored = chosen.map((p, i) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const peer = ratios.byCategory.get(p.category ?? '') ?? { ratio: ratios.global, count: 0 };
    const parts: ScoreParts = {
      growth: percentile(growths, growths[i]!),
      maturity: percentile(ages, ages[i]!),
      chains: Math.min(p.chains.length, model.chain_cap) / model.chain_cap,
      peers: Math.min(peer.count, model.peer_cap) / model.peer_cap,
      size: percentile(logTvls, logTvls[i]!),
    };
    const score = w.growth * parts.growth + w.maturity * parts.maturity
      + w.chains * parts.chains + w.peers * parts.peers + w.size * parts.size;
    const quality = model.quality_floor + model.quality_range * score;
    const effectiveTvl = Math.pow(p.tvl_usd, model.tvl_exponent) * Math.pow(medianTvl, 1 - model.tvl_exponent);
    const implied = Math.max(1, Math.round(effectiveTvl * peer.ratio * quality));
    return { p, age, peerRatio: peer.ratio, peerCount: peer.count, growthPct: growths[i]!, parts, score, quality, effectiveTvl, implied };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return { scored, medianTvl };
}

export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  return buildRadar(snapshot, model).board;
}
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

// --- Farm playbooks -------------------------------------------------------
// One playbook per category: primary action, second action, weekly
// cadence, the risk that actually bites in that category, and the exit.
// {n}=name {c}=chain {k}=capital, filled from the protocol's own row.
interface Playbook { primary: string; second: string; cadence: string; risk: string; exit: string; }
const PLAYBOOKS: Record<string, Playbook> = {
  'Risk Curators': {
    primary: 'Deposit ${k} of USDC into a {n} curated vault on {c}; pick the vault whose curator page lists its markets, and keep the vault shares.',
    second: 'Split a second ${k2} into a different {n} vault on another chain it supports, so the curator sees you in two markets, not one.',
    cadence: 'Check the vault allocation weekly and add or trim $10 when {n} rebalances into a new market.',
    risk: 'Curator risk: the vault is only as safe as the markets {n} allocates to, so read its allocation list before every top-up.',
    exit: 'Withdraw to USDC from the vault page, then keep the shares\' history in your log; never sell vault shares on a random DEX.',
  },
  'Onchain Capital Allocator': {
    primary: 'Deposit ${k} of USDC into a {n} strategy vault on {c} and keep the receipt shares.',
    second: 'Move ${k2} into a second {n} strategy with a different risk label, so both strategy types carry your wallet.',
    cadence: 'Review the strategy allocation weekly; rotate $10 between strategies when {n} publishes a new one.',
    risk: 'Strategy risk: an allocator can chase yield into thin markets, so cap this at money you can leave for a full quarter.',
    exit: 'Redeem through the {n} app itself and wait out any withdrawal queue instead of dumping shares at a discount.',
  },
  'Dexs': {
    primary: 'Provide ${k} of liquidity to a {n} pool on {c} — pick the deepest stable pair, not the highest advertised APR.',
    second: 'Swap $25 through {n} on {c} once a week in both directions, so you are a trader as well as an LP.',
    cadence: 'Claim or compound LP fees weekly and re-centre the range if the pair drifts more than 5% from your entry.',
    risk: 'Impermanent loss: a volatile pair can leave you with less than holding, so start with a stable pair.',
    exit: 'Remove liquidity in the {n} app, claim fees first, and check you received both sides of the pair.',
  },
  'Lending': {
    primary: 'Supply ${k} of USDC to {n} on {c} and keep the supply position open; note the supply APY the day you enter.',
    second: 'Borrow $10 of a stablecoin against it on {n} and repay within the week, so both sides of the market know your wallet.',
    cadence: 'Top up or withdraw $10 weekly and watch utilisation: above 90% your exit can queue behind borrowers.',
    risk: 'Liquidation only bites borrowers, but a bad-debt event hits suppliers first — never supply more than the cap below.',
    exit: 'Repay any borrow, then withdraw the full supply in one transaction and screenshot the zero balance for your log.',
  },
  'Uncollateralized Lending': {
    primary: 'Lend ${k} of USDC through {n} on {c} only into pools with a named borrower and a public repayment record.',
    second: 'Lend a second, smaller ${k2} tranche to a different borrower pool so one default cannot take the whole position.',
    cadence: 'Check repayment status weekly; a missed payment on {n} is your signal to stop adding, not to average down.',
    risk: 'Credit risk is the whole game here: uncollateralised loans can default outright, so size this like a lottery ticket.',
    exit: 'Withdraw at the first maturity window the pool allows; do not roll a loan that was ever late.',
  },
  'Collateral Markets': {
    primary: 'Supply ${k} of collateral on {n} ({c}) and open the smallest position the market allows against it.',
    second: 'Adjust the position once — add collateral or repay a slice — so {n} records active management, not a parked deposit.',
    cadence: 'Check your health factor weekly and keep it above 1.5; top up collateral before it drifts toward 1.2.',
    risk: 'Liquidation: a fast price move can seize collateral, so the health-factor check is not optional.',
    exit: 'Repay in full first, then withdraw collateral; never withdraw collateral while a borrow is open.',
  },
  'CDP': {
    primary: 'Mint ${k} of the {n} stablecoin against collateral on {c} at a collateral ratio of at least 200%.',
    second: 'Put half the minted stablecoin into a {n} savings or stability module if it offers one, and keep the rest liquid.',
    cadence: 'Check the collateral ratio weekly and the peg daily in a volatile week; add collateral before 170%.',
    risk: 'Depeg plus liquidation is the double hit: if the stablecoin trades under $0.98, stop minting and de-risk.',
    exit: 'Repay the minted amount, close the vault, and only then withdraw collateral.',
  },
  'CDP Manager': {
    primary: 'Open a {n}-managed vault on {c} with ${k} of collateral and let it automate the ratio you set.',
    second: 'Change one automation setting — target ratio or keeper threshold — so {n} records an actively managed vault.',
    cadence: 'Verify weekly that the manager actually rebalanced when price moved; automation you never check is a hope, not a hedge.',
    risk: 'Manager risk stacks on CDP risk: a keeper failure in a crash can liquidate a vault you thought was automated.',
    exit: 'Turn automation off, repay, close the vault, then withdraw collateral in that order.',
  },
  'Yield': {
    primary: 'Deposit ${k} into the deepest {n} yield vault on {c} and keep the shares; record the APY and its source.',
    second: 'Add ${k2} to a second {n} vault on a different chain, so a single-chain outage cannot freeze the whole farm.',
    cadence: 'Compound or claim weekly, and leave any vault whose APY halves without explanation — that is usually incentives ending.',
    risk: 'Yield is paid by someone: if you cannot name the source of the APY on {n}, assume it is emissions and size down.',
    exit: 'Withdraw through the vault page and confirm the underlying asset, not just a share balance, came back.',
  },
  'Yield Aggregator': {
    primary: 'Deposit ${k} into a {n} aggregator vault on {c}; note which underlying protocols it routes to that day.',
    second: 'Deposit ${k2} into a {n} vault with a different underlying mix, so you are not doubling the same hidden exposure.',
    cadence: 'Check the route weekly: aggregators silently rotate into new protocols, and your risk changes when they do.',
    risk: 'Stacked contract risk: you hold {n} risk plus every protocol under it, so the position cap below is hard.',
    exit: 'Withdraw to the underlying stablecoin in the {n} app; if a route is paused, wait rather than selling shares cheap.',
  },
  'Leveraged Farming': {
    primary: 'Open a {n} leveraged farm on {c} with ${k} at the lowest leverage offered — never the advertised maximum.',
    second: 'Hedge or partially close once within the first week so {n} records you managing the position, not abandoning it.',
    cadence: 'Check the position every two days: funding and borrow rates on {n} can flip a farm negative overnight.',
    risk: 'Leverage liquidates: a 20% move against a 3x farm can wipe it, so this is the smallest position in the plan.',
    exit: 'Close the farm fully in the {n} app and confirm no borrow remains open behind it.',
  },
  'Liquidity Manager': {
    primary: 'Deposit ${k} into a {n} managed LP vault on {c} on a major pair, and keep the vault shares.',
    second: 'Add ${k2} to a second {n} range with a wider band, so one range is always in the money.',
    cadence: 'Check weekly whether your range is still earning; a manager that never rebalances is just a parked LP.',
    risk: 'Range risk: out-of-range liquidity earns nothing and still carries impermanent loss on the way back.',
    exit: 'Withdraw from the vault and verify both pair assets returned, not only the stable side.',
  },
  'Farm': {
    primary: 'Stake ${k} in a {n} farm pool on {c}, choosing the pool with the deepest liquidity over the highest APR.',
    second: 'Harvest once and restake the rewards, so {n} records a compounding farmer rather than a one-day deposit.',
    cadence: 'Harvest weekly; if rewards are paid in a thin token, sell half on harvest day instead of stacking it.',
    risk: 'Emission farms decay: APR that depends on printing usually falls fastest exactly when everyone exits.',
    exit: 'Unstake, harvest everything, and confirm no reward balance is left behind in the pool.',
  },
  'Derivatives': {
    primary: 'Deposit ${k} of USDC margin on {n} ({c}) and open one small, fully hedged position — size for activity, not profit.',
    second: 'Close and reopen a position once, and place one limit order that rests for a day, so {n} sees maker and taker flow.',
    cadence: 'Trade one small position weekly and withdraw profits monthly; idle margin on a perp venue earns nothing.',
    risk: 'Margin risk: an unhedged position can liquidate the whole deposit, so keep leverage at 1–2x maximum.',
    exit: 'Close every position, cancel resting orders, then withdraw margin — in that order, every time.',
  },
  'Interest Rate Derivatives': {
    primary: 'Deposit ${k} on {n} ({c}) and take a small fixed-rate position against the floating rate you already earn elsewhere.',
    second: 'Open the opposite side with ${k2} at a different maturity, so {n} records a curve trader, not a one-off click.',
    cadence: 'Check the implied rate weekly; roll the position before maturity instead of letting it settle by accident.',
    risk: 'Rate risk cuts both ways: locking fixed while floating spikes is a real, if slow, loss.',
    exit: 'Let positions mature or close them in the {n} app; confirm no margin stays locked after settlement.',
  },
  'Basis Trading': {
    primary: 'Deposit ${k} into a {n} basis strategy on {c} and keep the shares through at least one funding cycle.',
    second: 'Add ${k2} after the first week only if funding stayed positive; basis trades die when funding flips.',
    cadence: 'Check funding weekly: two negative weeks in a row on {n} means the trade is paying to exist — exit.',
    risk: 'Basis risk: the hedge leg can depeg or the venue can halt withdrawals exactly when funding turns.',
    exit: 'Redeem through {n} during a positive-funding week and confirm the full USDC amount returned.',
  },
  'Prediction Market': {
    primary: 'Fund ${k} on {n} ({c}) and place small positions in three different markets rather than one big call.',
    second: 'Provide a small limit order on a market you follow, so {n} records you as liquidity, not only as a bettor.',
    cadence: 'Trade one market weekly and keep a written record of your forecast and the price you paid for it.',
    risk: 'Resolution risk: a market can settle against the obvious reading, so never size one question above a third of the fund.',
    exit: 'Claim winnings promptly after resolution and withdraw; idle balances on {n} earn nothing.',
  },
  'RWA': {
    primary: 'Mint or buy ${k} of the {n} yield asset on {c} and hold it; note the stated yield and what backs it.',
    second: 'Add ${k2} after the first payout lands on time — with RWA, the first redemption or coupon is the real audit.',
    cadence: 'Check payout and NAV weekly, and read every {n} attestation or reserve update the day it posts.',
    risk: 'Off-chain risk: the asset is only as good as the issuer and custodian behind {n}, whatever the dashboard says.',
    exit: 'Redeem through {n} itself and time how long settlement actually takes; that number goes in your log.',
  },
  'Stablecoin Wrapper': {
    primary: 'Wrap ${k} of stablecoins through {n} on {c} and hold the wrapped balance where its yield accrues.',
    second: 'Use the wrapped asset once in a partner protocol {n} lists, so the balance is active, not parked.',
    cadence: 'Check the wrapper exchange rate weekly; it should only move one way, and any stall is a warning.',
    risk: 'Wrapper risk stacks on the underlying stablecoin: two issuers now stand between you and a dollar.',
    exit: 'Unwrap back to the base stablecoin in the {n} app and confirm the rate you received matches the quoted rate.',
  },
  'Dual-Token Stablecoin': {
    primary: 'Mint ${k} across the {n} pair on {c} — stable side for safety, volatile side only with money you can lose.',
    second: 'Rebalance once when the ratio drifts, so {n} records you maintaining the peg mechanism, not just minting.',
    cadence: 'Watch the peg weekly; a dual-token system under stress shows it in the volatile token first.',
    risk: 'Death-spiral risk is the known failure mode of this design: the volatile side can go to near zero fast.',
    exit: 'Redeem the stable side first while the peg holds; treat the volatile side as a bonus, not savings.',
  },
  'Anchor BTC': {
    primary: 'Bridge or mint ${k} of BTC through {n} on {c} and hold the receipt; verify the reserve address {n} publishes.',
    second: 'Use the receipt once in a lending or LP market {n} supports, so the BTC is working, not only wrapped.',
    cadence: 'Check the peg and reserve attestations weekly; anchored BTC lives or dies on redeemability.',
    risk: 'Custody risk: your BTC is only as safe as the signer set behind {n}, so keep this a small slice of any BTC you hold.',
    exit: 'Redeem back to native BTC through {n} and confirm the transaction on the Bitcoin chain itself.',
  },
  'Decentralized BTC': {
    primary: 'Mint ${k} of the {n} BTC asset on {c} against its stated collateral and hold the receipt.',
    second: 'Deploy half into a {n}-supported yield market and keep half liquid for a fast exit test.',
    cadence: 'Check collateralisation weekly; a falling ratio on {n} is your early-warning signal, not the peg.',
    risk: 'Collateral risk: if the backing asset falls faster than liquidations run, the BTC claim is what absorbs it.',
    exit: 'Redeem through {n} and verify you received the full BTC amount, not a substitute asset.',
  },
  'Cross Chain Bridge': {
    primary: 'Bridge ${k} of USDC through {n} to {c}, then make one real transaction with the funds on arrival.',
    second: 'Bridge ${k2} back on a different route {n} supports, so both directions carry your wallet history.',
    cadence: 'Bridge a small amount monthly and time it; a bridge that slows down is telling you something.',
    risk: 'Bridge risk is historically the largest loss category in DeFi: never leave funds sitting in the bridge contract.',
    exit: 'Always land on a chain you control and move funds out of the bridge contract the same day.',
  },
  'Chain': {
    primary: 'Bridge ${k} of USDC to {n} and use it in two different apps on the chain — a swap and a lend or stake.',
    second: 'Deploy a contract or mint the chain\'s test asset if {n} rewards builders; chain airdrops favour users and builders both.',
    cadence: 'Make one transaction weekly on {n} across different apps; breadth of usage is what chain snapshots usually count.',
    risk: 'Chain risk: a young chain can halt or its bridge can pause, so keep the amount small until withdrawals prove out.',
    exit: 'Bridge back through the official bridge once to prove the exit works before you ever scale up.',
  },
  'Staking Pool': {
    primary: 'Stake ${k} through {n} on {c} and keep the receipt token; note the unbonding period before you stake, not after.',
    second: 'Use the receipt once in a lending or LP market {n} supports, so the stake is visible in two places.',
    cadence: 'Check rewards and validator performance weekly; a slashing event on {n} is a same-day exit decision.',
    risk: 'Lockup plus slashing: your exit can take days and the balance can shrink while you wait.',
    exit: 'Unstake early enough to clear the unbonding period, and confirm the full amount plus rewards returned.',
  },
  'Restaking': {
    primary: 'Restake ${k} through {n} on {c} into one operator set you can name, and keep the receipt.',
    second: 'Delegate a second ${k2} to a different operator, so {n} records you choosing operators, not accepting defaults.',
    cadence: 'Review operator performance and any new slashing conditions weekly; restaking terms change faster than staking terms.',
    risk: 'Stacked slashing: the same collateral now secures several services, and each can take a cut.',
    exit: 'Start withdrawal before you need the funds — restaking queues are the longest in DeFi.',
  },
  'Insurance': {
    primary: 'Buy ${k} of cover on {n} ({c}) for a protocol you actually use, and keep the policy active.',
    second: 'Stake ${k2} in the {n} underwriting pool if it offers one, so you appear on both sides of the market.',
    cadence: 'Renew before expiry and re-check what the policy actually covers; exclusions are where insurance hides.',
    risk: 'Cover risk: a policy that excludes the exact failure that happens is worth zero, however cheap it was.',
    exit: 'Let cover lapse only after the underlying position is closed, and withdraw any underwriting stake separately.',
  },
  'Payments': {
    primary: 'Route ${k} of real payments through {n} on {c} — small, repeated, to different counterparties.',
    second: 'Set up one recurring payment or invoice flow on {n}, so usage looks like a business, not a farm.',
    cadence: 'Make at least one payment weekly and keep amounts varied; identical round amounts read as farming.',
    risk: 'Counterparty and compliance risk: payment rails can freeze flows, so never route money you need this week.',
    exit: 'Withdraw settled balances weekly to a wallet you control; do not let a balance build up on {n}.',
  },
  'OTC Marketplace': {
    primary: 'Post or take a ${k} OTC trade on {n} ({c}) with escrow, starting with a counterparty with a public history.',
    second: 'Complete a second, smaller trade in the opposite direction so {n} records two-sided flow.',
    cadence: 'Trade monthly and keep every escrow receipt; reputation history is the asset on an OTC venue.',
    risk: 'Counterparty risk is the product: escrow reduces it, it does not remove it, so start below your comfort size.',
    exit: 'Settle fully on-chain and confirm escrow released before marking any trade complete in your log.',
  },
  'Governance Incentives': {
    primary: 'Deposit ${k} into a {n} incentivised pool on {c} and vote once with whatever governance weight it gives you.',
    second: 'Bribe or boost a second pool with ${k2} if {n} runs a vote market, so both sides of the incentive flow know you.',
    cadence: 'Vote every epoch and claim incentives weekly; unclaimed bribes are the most common farm leak.',
    risk: 'Incentive decay: rewards follow votes, and votes move — last epoch\'s best pool is rarely this epoch\'s.',
    exit: 'Withdraw after an epoch ends, not mid-epoch, and claim every incentive balance before leaving.',
  },
  'Crypto Card Issuer': {
    primary: 'Fund a {n} card with ${k} on {c} and make small real purchases across at least three merchant categories.',
    second: 'Set up one recurring subscription on the card, so {n} records retained, everyday usage.',
    cadence: 'Spend weekly and repay or top up on a fixed day; card programmes reward habit, not one big load.',
    risk: 'Issuer risk: card programmes freeze and wind down with little notice, so keep the loaded balance small.',
    exit: 'Spend down or withdraw the balance before any announced programme change, and keep statements for your log.',
  },
  'Indexes': {
    primary: 'Buy ${k} of a {n} index token on {c} and hold it through at least one rebalance.',
    second: 'Add ${k2} after the rebalance and compare the new composition with the old — that diff is the product.',
    cadence: 'Check composition and tracking weekly; an index that drifts from its stated basket is just a fund with extra steps.',
    risk: 'Composition risk: you hold every token in the basket, including the one that goes to zero.',
    exit: 'Redeem through {n} for the underlying basket or its cash value, whichever the app quotes better that day.',
  },
  'CeDeFi': {
    primary: 'Deposit ${k} into {n} on {c} only after reading its custody terms; keep the deposit receipt and terms page saved.',
    second: 'Withdraw ${k2} once within the first month to prove the exit, then redeposit if it settled cleanly.',
    cadence: 'Check proof-of-reserves or attestation updates monthly and withdraw on any missed publication.',
    risk: 'Custodial risk in DeFi clothing: if {n} holds the keys, its balance sheet is your counterparty.',
    exit: 'Withdraw to self-custody on a schedule, not only when worried — exits tested in calm weather are the ones that work.',
  },
};
const DEFAULT_PLAYBOOK: Playbook = {
  primary: 'Deposit ${k} of USDC into {n} on {c} through its own app and keep the position open.',
  second: 'Make a second, smaller ${k2} action of a different kind in {n} — a swap, a vote or a top-up — so the wallet looks like a user.',
  cadence: 'Use {n} once a week with a small real action and note what changed in the app each time.',
  risk: 'Contract risk: {n} is only as safe as its audits and its age, so the position cap below is hard.',
  exit: 'Withdraw through the {n} app itself and confirm the full balance returned to your wallet.',
};

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}
function walletFor(chain: string): string {
  const c = chain.toLowerCase();
  if (c.includes('solana')) return 'a fresh Phantom or Solflare wallet';
  if (c.includes('bitcoin')) return 'a fresh Xverse or Leather wallet';
  if (c.includes('stacks')) return 'a fresh Leather wallet';
  if (c.includes('hyperliquid')) return 'a fresh EVM wallet funded for Hyperliquid';
  return 'a fresh Rabby or MetaMask wallet';
}
function gasFor(chain: string): string {
  const c = chain.toLowerCase();
  if (c.includes('solana')) return 'about $0.05 of gas per transaction';
  if (c.includes('bitcoin')) return 'about $2 of network fees per transaction';
  if (c === 'ethereum') return 'about $5 of gas per transaction on Ethereum';
  return `about $0.20 of gas per transaction on ${chain}`;
}
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 2_000_000_000) return 300;
  if (p.tvl_usd >= 1_000_000_000) return 225;
  if (p.tvl_usd >= 500_000_000) return 175;
  if (p.tvl_usd >= 100_000_000) return 125;
  if (p.tvl_usd >= 50_000_000) return 90;
  if (p.tvl_usd >= 20_000_000) return 65;
  return 40;
}
function money(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  return `$${Math.round(n / 1e3)}K`;
}
function fill(t: string, p: SnapshotProtocol, chain: string, capital: number): string {
  return t.replaceAll('{n}', p.name).replaceAll('{c}', chain)
    .replaceAll('${k2}', `$${Math.max(10, Math.round(capital / 3 / 5) * 5)}`)
    .replaceAll('${k}', `$${capital}`);
}
export interface FarmContext { rank: number; implied: number; score: number; }
export function farmSteps(p: SnapshotProtocol, age: number | null, ctx: FarmContext): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const gas = gasFor(chain);
  const book = PLAYBOOKS[p.category ?? ''] ?? DEFAULT_PLAYBOOK;
  const f = (t: string) => fill(t, p, chain, capital);
  const hold = age === null ? 45 : age < 180 ? 60 : age < 365 ? 45 : 30;
  const change = p.change_7d;
  const trend = change === null
    ? 'its 7-day TVL change is unreported, so treat the first month as a probationary position'
    : change <= -10
      ? `TVL fell ${Math.abs(change).toFixed(1)}% in 7 days, so halve the position if it falls another 10% before adding anything`
      : change >= 10
        ? `TVL rose ${change.toFixed(1)}% in 7 days, so add the second tranche only after a flat week, not into the spike`
        : `TVL moved ${change >= 0 ? '+' : ''}${change.toFixed(1)}% in 7 days, so a steady weekly cadence beats timing entries`;
  const ageText = age === null ? 'its listing age is unreported' : `it has run ${age} days with no token recorded`;
  const chainText = p.chains.length > 1
    ? `It runs on ${p.chains.length} chains (${p.chains.slice(0, 3).join(', ')}${p.chains.length > 3 ? ', …' : ''}); start on ${chain} where gas is cheapest for you.`
    : `It runs only on ${chain}, so there is no cheaper chain to hide on — batch your actions.`;
  return [
    { text: `Open ${walletFor(chain)} holding only the $${capital} you plan to farm ${p.name} with, seed phrase offline. Radar rank #${ctx.rank}, signal score ${ctx.score.toFixed(2)}, implied ${money(ctx.implied)} on ${money(p.tvl_usd)} TVL; ${ageText}.`, cost: 'under $3 to set up', time: '5 minutes' },
    { text: `${f(book.primary)} ${chainText}`, cost: `$${capital} of capital and ${gas}`, time: '15 minutes to set up' },
    { text: f(book.second), cost: `up to $${Math.max(10, Math.round(capital / 3 / 5) * 5)} more and ${gas}`, time: '10 minutes' },
    { text: `${f(book.cadence)} Snapshot check: ${trend}.`, cost: `${gas} a week`, time: '10 minutes a week' },
    { text: `Hold at least ${hold} days so activity spans more than one snapshot, reviewing ${p.name} every week against its ${p.category ?? 'category'} peers.`, cost: `the $${capital} stays deployed`, time: `${hold} days` },
    { text: `${f(book.risk)} Hard cap: never more than $${capital * 2} total in ${p.name} until a token, points system or audited track record is public.`, cost: 'nothing to read the risk page', time: '10 minutes' },
    { text: `Check ${p.name}'s own points, rewards or governance page weekly and do any task it lists; claim only from links the protocol itself publishes and never pay a fee to claim.`, cost: 'no fee to check or claim', time: '10 minutes a week' },
    { text: `${f(book.exit)} Log wallet, dates, amounts and transaction hashes so the position can be repeated or unwound safely.`, cost: gas, time: '10 minutes' },
  ];
}
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d, ratio: p.tvl_usd > 0 && p.mcap_usd !== null ? round4(p.mcap_usd / p.tvl_usd) : null }));
}
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, p);
  const { scored, medianTvl } = scoreBoard([...chosen.values()], snapshot, model);
  const board: BoardRow[] = scored.map((s, i) => ({
    rank: i + 1, slug: s.p.slug, name: s.p.name, category: s.p.category,
    chains: s.p.chains, tvl_usd: s.p.tvl_usd, change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd, listed_at: s.p.listed_at, gecko_id: s.p.gecko_id,
    symbol: s.p.symbol, token_status: 'pre-token', age_days: s.age,
    implied_value_usd: s.implied, score: round4(s.score),
    model: {
      peer_ratio: round4(s.peerRatio), peer_count: s.peerCount,
      effective_tvl_usd: Math.round(s.effectiveTvl),
      quality_multiplier: round4(s.quality), score: round4(s.score),
      parts: { growth: round4(s.parts.growth), maturity: round4(s.parts.maturity), chains: round4(s.parts.chains), peers: round4(s.parts.peers), size: round4(s.parts.size) },
      growth_pct: s.growthPct, age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age, { rank: i + 1, implied: s.implied, score: s.score }).map(stepText),
  }));
  const live = liveRows(snapshot);
  const ratios = peerRatios(snapshot, model);
  const watch = new Set(snapshot.watchlist);
  const radar: RadarData = {
    as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd, model,
    model_version: MODEL_VERSION, watchlist_size: snapshot.watchlist.length, board_size: board.length,
    early_size: board.filter((r) => !watch.has(r.slug)).length, live_size: live.length,
    global_peer_ratio: ratios.global, total_protocols: snapshot.protocols.length,
    median_tvl_usd: Math.round(medianTvl),
    rows: board.map((r) => ({
      rank: r.rank, slug: r.slug, name: r.name, category: r.category, chains: r.chains,
      tvl_usd: r.tvl_usd, change_7d: r.change_7d, mcap_usd: r.mcap_usd, listed_at: r.listed_at,
      age_days: r.age_days, implied_value_usd: r.implied_value_usd,
      peer_ratio: r.model.peer_ratio, peer_count: r.model.peer_count,
      quality_multiplier: r.model.quality_multiplier, score: r.score, parts: r.model.parts,
      watchlist: watch.has(r.slug), farm_steps: r.farm_steps,
    })),
    live,
  };
  return { board, radar };
}
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new SnapshotError('snapshot.json is not JSON'); }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    return { slug: p.slug, name: p.name, category: typeof p.category === 'string' ? p.category : null, chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [], tvl_usd: p.tvl_usd, change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null, mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null, listed_at: typeof p.listed_at === 'string' ? p.listed_at : null, gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null, symbol: typeof p.symbol === 'string' ? p.symbol : null };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) return `all ${board.length} rows share the same implied value`;
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
