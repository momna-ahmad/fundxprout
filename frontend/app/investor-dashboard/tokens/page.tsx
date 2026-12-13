// ── frontend/app/investor-dashboard/tokens/page.tsx ───────────────────────────────────────────────
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, ArrowUpRight, ArrowDownRight, ChevronDown } from 'lucide-react';
import { LineChart, Line, ResponsiveContainer, Tooltip } from 'recharts';
import { formatNumber, formatPercent, truncateAddress } from '@/lib/formatters';
import { getUserTokenHoldings } from '@/utils/supabase/getPortfolio';
import { Token } from '@/types';

// ── Badge helper ─────────────────────────────────────────────────────
function Badge({
  children,
  variant = 'purple',
}: {
  children: React.ReactNode;
  variant?: 'green' | 'red' | 'purple';
}) {
  const cls: Record<string, string> = {
    green:  'bg-green-500/10 text-green-400 border-green-500/20',
    red:    'bg-destructive/10 text-destructive border-destructive/20',
    purple: 'bg-[#6f42c1]/15 text-[#a78bfa] border-[#6f42c1]/25',
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${cls[variant]}`}>
      {children}
    </span>
  );
}

function formatEther(value: number): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  return `${safeValue.toLocaleString('en-US', { maximumFractionDigits: 4 })} ETH`;
}

export default function TokensPage() {
  const [tokenHoldings, setTokenHoldings] = useState<Token[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  useEffect(() => {
    async function loadTokens() {
      try {
        const holdings = await getUserTokenHoldings();
        setTokenHoldings(holdings);
      } finally {
        setLoading(false);
      }
    }
    loadTokens();
  }, []);

  if (loading) {
    return <div className="text-center text-muted-foreground pt-10">Loading tokens...</div>;
  }

  return (
    <div className="flex flex-col gap-6">

      {/* ── Network status bar ── */}
      <div className="bg-card border border-border rounded-2xl px-6 py-4 flex items-center gap-6">
        <div className="flex items-center gap-2.5 text-[13px]">
          <span
            className="w-2 h-2 rounded-full flex-shrink-0"
            style={{ background: 'var(--chart-3)', boxShadow: '0 0 6px var(--chart-3)' }}
          />
          <span className="text-muted-foreground font-medium">Ethereum Mainnet</span>
        </div>  
        <div className="ml-auto">
          <button className="bg-[#6f42c1] hover:bg-[#5a3599] text-white text-xs font-semibold px-[18px] py-2 rounded-xl transition-all">
            + Import Token
          </button>
        </div>
      </div>

      {/* ── Token Cards ── */}
      {tokenHoldings.length > 0 ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {tokenHoldings.map((token) => {
            const changeIsPositive = token.change24h !== null && token.change24h >= 0;
            const isExpanded = expandedIds.has(String(token.id));

            return (
            <div
              key={token.id}
              className="flex flex-col justify-between bg-card border border-border rounded-2xl p-4 hover:border-muted-foreground/40 transition-all duration-200"
            >
              <div>
                {/* Token header */}
                <div className="flex items-start gap-3 mb-3">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                    style={{ backgroundColor: token.color }}
                  >
                    {token.symbol.slice(0, 2)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-foreground line-clamp-2 leading-snug">{token.name}</div>
                    <div className="font-mono text-[11px] text-muted-foreground mt-0.5">
                      {truncateAddress(token.contractAddress || '0x...', 6, 4)}
                    </div>
                  </div>
                  {token.change24h !== null && (
                    <Badge variant={changeIsPositive ? 'green' : 'red'}>
                      {changeIsPositive ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}
                      {formatPercent(token.change24h)}
                    </Badge>
                  )}
                </div>

                {/* Balance + value */}
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-background/60 p-3 mb-3">
                  <div>
                    <div className="text-[10px] text-muted-foreground uppercase tracking-[0.1em]">Balance</div>
                    <div className="mt-1 text-sm font-semibold text-foreground">{formatNumber(token.balance)}</div>
                    <div className="text-[10px] text-muted-foreground">{token.symbol}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-muted-foreground uppercase tracking-[0.1em]">Value</div>
                    <div className="mt-1 text-sm font-semibold text-foreground">
                      {formatEther(token.balance * token.priceEth)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-muted-foreground uppercase tracking-[0.1em]">Price</div>
                    <div className="mt-1 text-sm font-semibold text-foreground">{formatEther(token.priceEth ?? 0)}</div>
                  </div>
                </div>

                {/* Expandable Recorded Trade History */}
                {isExpanded && (
                  <div className="mb-3 rounded-xl border border-border/70 bg-background/40 p-3">
                    <div className="text-[11px] text-muted-foreground mb-2 font-semibold">
                      {token.priceLabel === 'Launch Reference Price' ? token.priceLabel : 'Recorded Trade History (ETH/token)'}
                    </div>
                    <ResponsiveContainer width="100%" height={64}>
                      <LineChart data={(token.priceHistory || []).map((item: any, idx: number) => typeof item === 'object' ? { v: Number(item.priceEth), time: item.time } : { v: item, time: `P${idx+1}` })}>
                        <Tooltip
                          formatter={(v: any) => [formatEther(Number(v)), 'Price']}
                          labelFormatter={(label: any, payload: any) => payload?.[0]?.payload?.time || label}
                          contentStyle={{
                            background:   'var(--card)',
                            border:       '1px solid var(--border)',
                            borderRadius: 12,
                            fontSize:     11,
                            color:        'var(--foreground)',
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="v"
                          stroke={token.change24h === null ? 'var(--muted-foreground)' : changeIsPositive ? 'var(--chart-3)' : 'var(--destructive)'}
                          strokeWidth={2}
                          dot={false}
                          activeDot={{ r: 4, fill: token.change24h === null ? 'var(--muted-foreground)' : changeIsPositive ? 'var(--chart-3)' : 'var(--destructive)' }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex gap-2">
                <Link
                  href={`/investor-dashboard/marketInvestor/${token.campaignId}`}
                  className="flex-1 justify-center text-xs font-bold px-3 py-2.5 rounded-xl transition-all inline-flex items-center gap-1.5 hover:opacity-90"
                  style={{ background: 'var(--ring)', color: 'var(--primary-foreground, #ffffff)' }}
                >
                  <ArrowUpRight size={14} /> Sell
                </Link>
                <button
                  type="button"
                  onClick={() => toggleExpand(String(token.id))}
                  aria-expanded={isExpanded}
                  title="Show Recorded Trade History"
                  className="text-muted-foreground hover:text-foreground px-3 py-2.5 rounded-xl border border-border hover:bg-muted transition-all inline-flex items-center justify-center"
                >
                  <ChevronDown size={15} className={`transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                </button>
                {token.contractAddress && (
                  <a
                    href={`https://sepolia.etherscan.io/token/${token.contractAddress}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-muted-foreground hover:text-foreground px-3 py-2.5 rounded-xl border border-border hover:bg-muted transition-all inline-flex items-center justify-center"
                    title="View on Etherscan"
                  >
                    <ExternalLink size={14} />
                  </a>
                )}
              </div>
            </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-card border border-border rounded-2xl text-center px-16 py-16 text-muted-foreground">
          No tokens yet. Invest in campaigns to receive equity tokens.
        </div>
      )}

    </div>
  );
}
