// ── frontend/components/Marketplace/MarketOverview.tsx ─────────────────────────
// Secondary-market analytics dashboard (exchange-style):
//   • Market-wide stats (24h volume, trades, # tokens advancing / declining)
//   • Token ticker table: last price, 24h change %, 24h volume, mini sparkline
//   • Top gainers / top losers
//   • Live price chart for the selected token + market volume chart
// Data source: Supabase tables `token_trades` (settled executions) and `campaigns`
// (primary issue price_per_token used as baseline when a token has no older trade).
// "Live": subscribes to Supabase Realtime INSERT/UPDATE on token_trades, with a
// 15s polling fallback in case the websocket is blocked.
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Activity, ArrowDownRight, ArrowUpRight, BarChart3, Radio, TrendingDown, TrendingUp } from 'lucide-react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';

type Trade = { campaign_id: string; price: number; quantity: number; executed_at: string };
type Campaign = { id: string; title: string; category: string | null; price_per_token: number | null };

// Per-token computed ticker row
type Ticker = {
  id: string;
  title: string;
  category: string;
  lastPrice: number;
  basePrice: number;      // price ~24h ago (or issue price if no older trade)
  changePct: number;
  volume24h: number;      // ETH volume in last 24h
  trades24h: number;
  spark: { t: number; p: number }[];
};

const DAY_MS = 24 * 60 * 60 * 1000;
const fmtEth = (v: number, d = 4) => `${v.toFixed(d)} ETH`;

export default function MarketOverview() {
  const supabase = useMemo(() => createClient(), []);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [live, setLive] = useState(false);

  // Fetch the last 30 days of settled trades + all campaigns that have tokens
  const load = useCallback(async () => {
    const since = new Date(Date.now() - 30 * DAY_MS).toISOString();
    const [tradeRes, campRes] = await Promise.all([
      supabase
        .from('token_trades')
        .select('campaign_id, price, quantity, executed_at')
        .eq('settlement_status', 'settled')
        .gte('executed_at', since)
        .order('executed_at', { ascending: true }),
      supabase.from('campaigns').select('id, title, category, price_per_token'),
    ]);
    if (tradeRes.error) console.error('[MarketOverview] trades:', tradeRes.error);
    if (campRes.error) console.error('[MarketOverview] campaigns:', campRes.error);
    setTrades(
      (tradeRes.data || []).map((t: any) => ({
        campaign_id: String(t.campaign_id),
        price: Number(t.price) || 0,
        quantity: Number(t.quantity) || 0,
        executed_at: t.executed_at,
      })),
    );
    setCampaigns((campRes.data || []).map((c: any) => ({ ...c, id: String(c.id) })));
    setLastUpdate(new Date());
    setLoading(false);
  }, [supabase]);

  // Initial load + realtime subscription + polling fallback
  useEffect(() => {
    load();
    const channel = supabase
      .channel('market-overview-trades')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'token_trades' }, () => load())
      .subscribe((status) => setLive(status === 'SUBSCRIBED'));
    const interval = setInterval(load, 15000);
    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [load, supabase]);

  // Build ticker rows: only tokens that have traded at least once in the window
  const tickers: Ticker[] = useMemo(() => {
    const now = Date.now();
    const byCampaign = new Map<string, Trade[]>();
    trades.forEach((t) => {
      const list = byCampaign.get(t.campaign_id) || [];
      list.push(t);
      byCampaign.set(t.campaign_id, list);
    });

    return campaigns
      .filter((c) => byCampaign.has(c.id))
      .map((c) => {
        const list = byCampaign.get(c.id)!; // already sorted ascending
        const last = list[list.length - 1];
        const older = list.filter((t) => now - new Date(t.executed_at).getTime() >= DAY_MS);
        // Baseline: last trade before 24h ago → else issue price → else first trade
        const basePrice = older.length
          ? older[older.length - 1].price
          : Number(c.price_per_token) || list[0].price;
        const recent = list.filter((t) => now - new Date(t.executed_at).getTime() < DAY_MS);
        return {
          id: c.id,
          title: c.title,
          category: c.category || 'Uncategorized',
          lastPrice: last.price,
          basePrice,
          changePct: basePrice > 0 ? ((last.price - basePrice) / basePrice) * 100 : 0,
          volume24h: recent.reduce((s, t) => s + t.price * t.quantity, 0),
          trades24h: recent.length,
          spark: list.slice(-20).map((t) => ({ t: new Date(t.executed_at).getTime(), p: t.price })),
        };
      })
      .sort((a, b) => b.volume24h - a.volume24h);
  }, [trades, campaigns]);

  // Default the chart to the most-traded token
  useEffect(() => {
    if (!selectedId && tickers.length) setSelectedId(tickers[0].id);
  }, [tickers, selectedId]);

  const gainers = useMemo(() => [...tickers].filter((t) => t.changePct > 0).sort((a, b) => b.changePct - a.changePct).slice(0, 5), [tickers]);
  const losers = useMemo(() => [...tickers].filter((t) => t.changePct < 0).sort((a, b) => a.changePct - b.changePct).slice(0, 5), [tickers]);

  // Market-wide stats
  const stats = useMemo(() => ({
    volume: tickers.reduce((s, t) => s + t.volume24h, 0),
    trades: tickers.reduce((s, t) => s + t.trades24h, 0),
    up: tickers.filter((t) => t.changePct > 0).length,
    down: tickers.filter((t) => t.changePct < 0).length,
  }), [tickers]);

  // Full price history for selected token
  const selected = tickers.find((t) => t.id === selectedId) || null;
  const priceSeries = useMemo(
    () => trades
      .filter((t) => t.campaign_id === selectedId)
      .map((t) => ({ time: new Date(t.executed_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }), price: t.price, qty: t.quantity })),
    [trades, selectedId],
  );

  // Daily market volume (all tokens) for the last 14 days
  const dailyVolume = useMemo(() => {
    const days: Record<string, number> = {};
    for (let i = 13; i >= 0; i--) {
      days[new Date(Date.now() - i * DAY_MS).toLocaleDateString([], { month: 'short', day: 'numeric' })] = 0;
    }
    trades.forEach((t) => {
      const key = new Date(t.executed_at).toLocaleDateString([], { month: 'short', day: 'numeric' });
      if (key in days) days[key] += t.price * t.quantity;
    });
    return Object.entries(days).map(([day, volume]) => ({ day, volume: Number(volume.toFixed(6)) }));
  }, [trades]);

  if (loading) {
    return <div className="rounded-3xl border border-border bg-card p-8 text-center text-muted-foreground">Loading market analytics…</div>;
  }

  const up = (selected?.changePct ?? 0) >= 0;
  const chartColor = up ? '#10b981' : '#f43f5e';

  return (
    <section className="flex flex-col gap-4">
      {/* Header with live indicator */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-foreground">Market Overview</h2>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Radio size={14} className={live ? 'text-emerald-500 animate-pulse' : 'text-muted-foreground'} />
          {live ? 'Live' : 'Polling'} · updated {lastUpdate?.toLocaleTimeString()}
        </div>
      </div>

      {/* Market-wide stat cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={<BarChart3 size={16} />} label="24h Volume" value={fmtEth(stats.volume)} />
        <StatCard icon={<Activity size={16} />} label="24h Trades" value={String(stats.trades)} />
        <StatCard icon={<TrendingUp size={16} className="text-emerald-500" />} label="Advancing" value={String(stats.up)} />
        <StatCard icon={<TrendingDown size={16} className="text-rose-500" />} label="Declining" value={String(stats.down)} />
      </div>

      {tickers.length === 0 ? (
        <div className="rounded-3xl border border-border bg-card p-8 text-center text-muted-foreground">
          No settled trades in the last 30 days yet. Charts will appear once tokens start trading.
        </div>
      ) : (
        <>
          {/* Live price chart for selected token */}
          <div className="rounded-3xl border border-border bg-card p-5">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <select
                  value={selectedId ?? ''}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="rounded-xl border border-border bg-background px-3 py-1.5 text-sm font-semibold text-foreground"
                >
                  {tickers.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                </select>
                {selected && (
                  <div className="mt-2 flex items-baseline gap-3">
                    <span className="text-2xl font-bold text-foreground">{fmtEth(selected.lastPrice, 6)}</span>
                    <ChangePill pct={selected.changePct} />
                  </div>
                )}
              </div>
              {selected && (
                <Link href={`/investor-dashboard/marketplace/${selected.id}`} className="text-sm font-semibold text-ring hover:underline">
                  Trade this token →
                </Link>
              )}
            </div>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={priceSeries}>
                  <defs>
                    <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={chartColor} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={chartColor} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-border" opacity={0.3} />
                  <XAxis dataKey="time" tick={{ fontSize: 11 }} minTickGap={40} />
                  <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} width={70} />
                  <Tooltip formatter={(v: number) => fmtEth(v, 6)} />
                  <Area type="monotone" dataKey="price" stroke={chartColor} strokeWidth={2} fill="url(#priceFill)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Gainers / losers */}
          <div className="grid gap-4 lg:grid-cols-2">
            <MoverList title="Top Gainers (24h)" items={gainers} onSelect={setSelectedId} empty="No tokens up in the last 24h" />
            <MoverList title="Top Losers (24h)" items={losers} onSelect={setSelectedId} empty="No tokens down in the last 24h" />
          </div>

          {/* All tokens ticker table */}
          <div className="overflow-x-auto rounded-3xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-3 text-left">Token</th>
                  <th className="px-4 py-3 text-right">Last Price</th>
                  <th className="px-4 py-3 text-right">24h Change</th>
                  <th className="px-4 py-3 text-right">24h Volume</th>
                  <th className="px-4 py-3 text-right">Trend</th>
                </tr>
              </thead>
              <tbody>
                {tickers.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => setSelectedId(t.id)}
                    className={`cursor-pointer border-b border-border/50 transition hover:bg-muted/40 ${t.id === selectedId ? 'bg-muted/40' : ''}`}
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">{t.title}</div>
                      <div className="text-xs text-muted-foreground">{t.category}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-foreground">{t.lastPrice.toFixed(6)}</td>
                    <td className="px-4 py-3 text-right"><ChangePill pct={t.changePct} /></td>
                    <td className="px-4 py-3 text-right font-mono text-muted-foreground">{t.volume24h.toFixed(4)}</td>
                    <td className="px-4 py-3">
                      {/* Mini sparkline of last 20 trades */}
                      <div className="ml-auto h-8 w-24">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={t.spark}>
                            <YAxis hide domain={['auto', 'auto']} />
                            <Line type="monotone" dataKey="p" dot={false} strokeWidth={1.5} stroke={t.changePct >= 0 ? '#10b981' : '#f43f5e'} isAnimationActive={false} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Market-wide daily volume */}
          <div className="rounded-3xl border border-border bg-card p-5">
            <div className="mb-3 text-sm font-semibold text-foreground">Market Volume (14 days, ETH)</div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyVolume}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} width={60} />
                  <Tooltip formatter={(v: number) => fmtEth(v)} />
                  <Bar dataKey="volume" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

// ── Small presentational helpers ──────────────────────────────────────────────
function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">{icon}{label}</div>
      <div className="mt-2 text-lg font-bold text-foreground">{value}</div>
    </div>
  );
}

function ChangePill({ pct }: { pct: number }) {
  const positive = pct >= 0;
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold ${positive ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'}`}>
      {positive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
      {positive ? '+' : ''}{pct.toFixed(2)}%
    </span>
  );
}

function MoverList({ title, items, onSelect, empty }: { title: string; items: Ticker[]; onSelect: (id: string) => void; empty: string }) {
  return (
    <div className="rounded-3xl border border-border bg-card p-5">
      <div className="mb-3 text-sm font-semibold text-foreground">{title}</div>
      {items.length === 0 ? (
        <div className="py-4 text-center text-sm text-muted-foreground">{empty}</div>
      ) : (
        <ul className="space-y-2">
          {items.map((t) => (
            <li key={t.id}>
              <button onClick={() => onSelect(t.id)} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-muted/40">
                <span className="truncate font-medium text-foreground">{t.title}</span>
                <span className="flex items-center gap-3">
                  <span className="font-mono text-xs text-muted-foreground">{t.lastPrice.toFixed(6)}</span>
                  <ChangePill pct={t.changePct} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
