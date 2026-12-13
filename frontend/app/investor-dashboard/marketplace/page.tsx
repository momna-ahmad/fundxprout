//frontend/app/investor-dashboard/marketplace/page.tsx
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, Gavel, Tag, Zap, ChevronDown, BarChart2, AlertTriangle } from 'lucide-react';
import PlaceBidModal from '@/components/Marketplace/PlaceBidModal';
// Exchange-style analytics: gainers/losers, live price chart, ticker table, volume
import MarketOverview from '@/components/Marketplace/MarketOverview';
import { getOpenSellOrders, type MarketplaceSellOrder } from '@/lib/marketplace-api';
import { createClient } from '@/utils/supabase/client';

function numeric(value: string | number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function shortAddress(address: string | null) {
  return address ? `${address.slice(0, 6)}…${address.slice(-4)}` : 'Unknown';
}

// Deterministic colour from the seller address -> small gradient avatar next to "seller: 0x…"
function addressGradient(address: string | null) {
  const seed = (address || 'x').slice(2, 8) || 'a78bfa';
  const h1 = parseInt(seed.slice(0, 3), 16) % 360;
  return `hsl(${h1} 60% 55%)`;
}

// Card matching the requested design: campaign image header with pills overlaid,
// seller row, title, bordered stats box, then Place Bid / Market buttons.
function ListingCard({
  order,
  onBidPlaced,
}: {
  order: MarketplaceSellOrder;
  onBidPlaced: () => void;
}) {
  const [showBidModal, setShowBidModal] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const quantity = numeric(order.quantity_remaining);
  const price = numeric(order.price);
  const isAuto = order.listing_mode === 'auto';
  const imageUrl = order.campaign?.image_url;

  return (
    <>
      <article className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition hover:border-muted-foreground/40">
        {/* ── Header: the campaign's own image (falls back to a gradient) ── */}
        <div className="relative h-40 w-full overflow-hidden bg-muted">
          {imageUrl && !imgFailed && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt={order.campaign?.title || 'Campaign'}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            />
          )}
          {/* Category pill (top-left) */}
          <span className="absolute left-3 top-3 rounded-full border border-white/10 bg-black/60 px-2.5 py-1 text-[11px] font-semibold capitalize text-white backdrop-blur">
            {order.campaign?.category || 'Uncategorized'}
          </span>
          {/* Auction / For-sale pills (top-right) */}
          <div className="absolute right-3 top-3 flex items-center gap-1.5">
            {isAuto && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-amber-400 backdrop-blur">
                <Zap size={11} /> Auto Auction
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 backdrop-blur">
              <Tag size={11} /> For Sale
            </span>
          </div>
          {/* Wallet-not-linked warning icon (bottom-right of image, never shifts card layout) */}
          {!order.seller_wallet_address && (
            <div
              className="group/warn absolute bottom-3 right-3"
              title="Seller must link their wallet before this order can be traded."
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-amber-400/50 bg-black/70 text-amber-400 backdrop-blur">
                <AlertTriangle size={14} />
              </span>
              <span className="pointer-events-none absolute bottom-9 right-0 z-20 hidden w-52 rounded-lg border border-amber-400/30 bg-[#0d1117] px-2.5 py-1.5 text-[11px] font-medium text-amber-300 shadow-xl group-hover/warn:block">
                Seller must link their wallet before this order can be traded.
              </span>
            </div>
          )}
        </div>

        {/* ── Body ── */}
        <div className="flex flex-1 flex-col p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span
              className="inline-block h-5 w-5 rounded-full"
              style={{ backgroundColor: addressGradient(order.seller_wallet_address) }}
            />
            seller: {shortAddress(order.seller_wallet_address)}
          </div>

          <h2 className="mt-3 line-clamp-2 min-h-[3.5rem] text-lg font-semibold leading-snug text-foreground">
            {order.campaign?.title || 'Token listing'}
          </h2>

          {/* Stats box */}
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-border bg-background/60 p-3">
            <div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Tokens</div>
              <div className="mt-1 text-sm font-semibold text-foreground">{quantity}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Asking</div>
              <div className="mt-1 text-sm font-semibold text-foreground">{price} ETH</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                {order.min_bid_price_per_token ? 'Min Bid' : 'Total'}
              </div>
              <div className="mt-1 text-sm font-semibold text-foreground">
                {order.min_bid_price_per_token
                  ? `${numeric(order.min_bid_price_per_token)} ETH`
                  : `${(quantity * price).toFixed(3)} ETH`}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="mt-4 flex items-center gap-2">
            <button
              onClick={() => setShowBidModal(true)}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold shadow-sm transition hover:opacity-90 active:scale-[0.99]"
              style={{ background: 'var(--ring)', color: 'var(--primary-foreground, #ffffff)' }}
            >
              <Gavel size={15} />
              Place Bid
            </button>
            <Link
              href={`/investor-dashboard/marketplace/${order.campaign_id}`}
              title="View Order Book & Financials"
              aria-label="View Order Book & Financials"
              className="inline-flex items-center justify-center rounded-xl border border-border bg-card px-3 py-2.5 text-muted-foreground transition hover:border-ring hover:text-foreground"
            >
              <BarChart2 size={16} />
            </Link>
          </div>
        </div>
      </article>

      {showBidModal && (
        <PlaceBidModal
          order={order}
          onClose={() => setShowBidModal(false)}
          onBidPlaced={() => {
            setShowBidModal(false);
            onBidPlaced();
          }}
        />
      )}
    </>
  );
}

type SortKey = 'recent' | 'price_asc' | 'price_desc' | 'total_desc';

export default function InvestorMarketplacePage() {
  const [orders, setOrders] = useState<MarketplaceSellOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState<SortKey>('recent');

  const loadOrders = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await getOpenSellOrders();
      let list = result.orders || [];

      // Make sure every card has its campaign's cover image, even if the API response
      // doesn't include image_url: read it straight from the campaigns table.
      const missing = Array.from(new Set(list.filter((o) => !o.campaign?.image_url).map((o) => o.campaign_id)));
      if (missing.length) {
        const { data: imgs } = await createClient().from('campaigns').select('id, image_url').in('id', missing);
        const imgById = new Map((imgs || []).map((c: any) => [String(c.id), c.image_url as string | null]));
        list = list.map((o) =>
          o.campaign && !o.campaign.image_url
            ? { ...o, campaign: { ...o.campaign, image_url: imgById.get(String(o.campaign_id)) ?? null } }
            : o,
        );
      }
      setOrders(list);
    } catch (err) {
      console.error(err);
      setError('Unable to load token listings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  // Category chips are built from the categories that actually have listings
  const categories = useMemo(
    () =>
      Array.from(
        new Set(orders.map((o) => o.campaign?.category?.trim().toLowerCase()).filter(Boolean) as string[]),
      ).sort(),
    [orders],
  );

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = orders.filter((order) => {
      const matchesCategory = category === 'all' || order.campaign?.category?.trim().toLowerCase() === category;
      const matchesSearch =
        !q ||
        [order.campaign?.title, order.campaign?.category, order.campaign?.token_contract_address, order.seller_wallet_address]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(q));
      return matchesCategory && matchesSearch;
    });

    const total = (o: MarketplaceSellOrder) => numeric(o.quantity_remaining) * numeric(o.price);
    list = [...list].sort((a, b) => {
      if (sort === 'price_asc') return numeric(a.price) - numeric(b.price);
      if (sort === 'price_desc') return numeric(b.price) - numeric(a.price);
      if (sort === 'total_desc') return total(b) - total(a);
      return new Date((b as any).created_at || 0).getTime() - new Date((a as any).created_at || 0).getTime();
    });
    return list;
  }, [orders, search, category, sort]);

  return (
    <div className="flex flex-col gap-6">
      {/* Market analytics section shown above the listings */}
      <MarketOverview />

      <div className="space-y-2">
        <div className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Investor Marketplace</div>
        <h1 className="text-3xl font-bold text-foreground">Tokens for sale</h1>
      </div>

      {/* Toolbar: search · category chips · count · sort */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative lg:w-80">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search tokens, creators, addresses…"
            className="w-full rounded-xl border border-border bg-card py-2.5 pl-10 pr-4 text-sm text-foreground outline-none transition focus:border-ring focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1">
          {['all', ...categories].map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize transition ${
                category === c ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 lg:ml-auto">
          <span className="text-sm text-muted-foreground">
            {filteredOrders.length} item{filteredOrders.length === 1 ? '' : 's'}
          </span>
          <div className="relative">
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="appearance-none rounded-xl border border-border bg-card py-2.5 pl-3 pr-9 text-sm text-foreground outline-none focus:border-ring"
            >
              <option value="recent">Sort: Recent</option>
              <option value="price_asc">Sort: Price ↑</option>
              <option value="price_desc">Sort: Price ↓</option>
              <option value="total_desc">Sort: Total value</option>
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">Loading token listings…</div>
      ) : error ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-destructive">{error}</div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">No active token sell orders match your search.</div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {filteredOrders.map((order) => (
            <ListingCard key={order.id} order={order} onBidPlaced={loadOrders} />
          ))}
        </div>
      )}
    </div>
  );
}
