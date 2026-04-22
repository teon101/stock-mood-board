"use client";
import { useState, useEffect, useCallback } from "react";

const DEFAULT_WATCHLIST = ["BTC", "ETH", "AAPL", "TSLA"];

const BULLISH_WORDS = ["surge","rally","soar","moon","pump","beats","record","high","gain","rise","up","bull","buy","growth","profit","positive","strong","boost","recover","breakthrough","jump","climb","spike"];
const BEARISH_WORDS = ["crash","dump","fear","drop","plunge","loss","ban","sell","down","bear","weak","risk","crisis","fall","decline","cut","trouble","warn","miss","lawsuit","tumble","slide","slump"];

type Asset = {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  type: "crypto" | "stock" | "forex";
  sentiment: "Bullish" | "Neutral" | "Bearish";
  sentimentScore: number;
  news: { title: string; score: number }[];
  sparkline: number[];
};

function scoreSentiment(headlines: string[]): { sentiment: "Bullish"|"Neutral"|"Bearish"; score: number; news: {title:string;score:number}[] } {
  let total = 0;
  const news = headlines.slice(0, 5).map((title) => {
    const lower = title.toLowerCase();
    let s = 0;
    BULLISH_WORDS.forEach((w) => { if (lower.includes(w)) s += 1; });
    BEARISH_WORDS.forEach((w) => { if (lower.includes(w)) s -= 1; });
    total += s;
    return { title, score: s };
  });
  return { sentiment: total > 0 ? "Bullish" : total < 0 ? "Bearish" : "Neutral", score: total, news };
}

const MOOD = {
  Bullish: { bg: "bg-emerald-500/10", border: "border-emerald-500/30", text: "text-emerald-400", dot: "bg-emerald-400", badge: "bg-emerald-500/20 text-emerald-300", bar: "bg-emerald-400", line: "#34d399" },
  Neutral: { bg: "bg-amber-500/10", border: "border-amber-500/30", text: "text-amber-400", dot: "bg-amber-400", badge: "bg-amber-500/20 text-amber-300", bar: "bg-amber-400", line: "#fbbf24" },
  Bearish: { bg: "bg-rose-500/10", border: "border-rose-500/30", text: "text-rose-400", dot: "bg-rose-400", badge: "bg-rose-500/20 text-rose-300", bar: "bg-rose-400", line: "#fb7185" },
};

const TYPE_LABELS: Record<string, string> = { crypto: "CRYPTO", stock: "STOCK", forex: "FOREX" };

function Sparkline({ data, color }: { data: number[]; color: string }) {
  if (!data || data.length < 2) return <div className="w-full h-12 flex items-center justify-center text-white/10 text-xs tracking-widest">NO CHART DATA</div>;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const w = 200, h = 48, pad = 4;
  const pts = data.map((v, i) => {
    const x = pad + (i / (data.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / range) * (h - pad * 2);
    return `${x},${y}`;
  });
  const fill = pts.map((p, i) => {
    if (i === 0) return `M${p}`;
    return `L${p}`;
  }).join(" ");
  const area = fill + ` L${pad + (w - pad * 2)},${h} L${pad},${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-12" preserveAspectRatio="none">
      <defs>
        <linearGradient id={`grad-${color.replace("#","")}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.25" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#grad-${color.replace("#","")})`} />
      <path d={fill} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SkeletonCard() {
  return (
    <div className="border border-white/5 rounded-xl p-5 bg-white/[0.02] animate-pulse">
      <div className="flex justify-between mb-4">
        <div>
          <div className="h-5 w-20 bg-white/10 rounded mb-2" />
          <div className="h-3 w-32 bg-white/5 rounded" />
        </div>
        <div className="h-4 w-4 bg-white/5 rounded" />
      </div>
      <div className="h-8 w-36 bg-white/10 rounded mb-1" />
      <div className="h-3 w-16 bg-white/5 rounded mb-4" />
      <div className="h-12 w-full bg-white/5 rounded" />
      <div className="h-1.5 w-full bg-white/5 rounded-full mt-4" />
    </div>
  );
}

export default function Home() {
  const [watchlist, setWatchlist] = useState<string[]>(DEFAULT_WATCHLIST);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetchAll = useCallback(async (symbols: string[]) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbols }),
      });
      if (!res.ok) throw new Error("Failed");
      const data: any[] = await res.json();
      const enriched: Asset[] = data.map((a) => {
        let priceSentiment: "Bullish"|"Neutral"|"Bearish" = "Neutral";
        if (a.change24h > 2) priceSentiment = "Bullish";
        else if (a.change24h < -2) priceSentiment = "Bearish";
        if (a.headlines && a.headlines.length > 0) {
          const { sentiment, score, news } = scoreSentiment(a.headlines);
          return { ...a, sentiment, sentimentScore: score, news };
        }
        return { ...a, sentiment: priceSentiment, sentimentScore: a.change24h, news: [], sparkline: a.sparkline ?? [] };
      });
      setAssets(enriched);
      setLastUpdated(new Date());
    } catch {
      setError("Could not load assets. Check your connection.");
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetchAll(watchlist); }, []);

  function addSymbol() {
    const sym = input.trim().toUpperCase();
    if (!sym || watchlist.includes(sym)) return;
    const next = [...watchlist, sym];
    setWatchlist(next);
    setInput("");
    fetchAll(next);
  }

  function removeSymbol(sym: string) {
    const next = watchlist.filter((s) => s !== sym);
    setWatchlist(next);
    setAssets((prev) => prev.filter((a) => a.symbol !== sym));
  }

  const overallScore = assets.length ? assets.reduce((acc, a) => acc + a.sentimentScore, 0) / assets.length : 0;
  const overallMood: "Bullish"|"Neutral"|"Bearish" = overallScore > 0.3 ? "Bullish" : overallScore < -0.3 ? "Bearish" : "Neutral";

  function formatTime(d: Date) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }

  function formatPrice(price: number, type: string) {
    if (type === "forex") return price.toFixed(4);
    if (price < 0.01) return price.toFixed(6);
    if (price < 1) return price.toFixed(4);
    return price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  return (
    <main className="min-h-screen bg-[#0a0a0f] text-white font-mono">
      {/* Header */}
      <div className="border-b border-white/5 px-6 py-5 flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-widest uppercase text-white/90">MOODBOARD</h1>
          <p className="text-xs text-white/30 tracking-wider mt-0.5">MARKET SENTIMENT TRACKER</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {lastUpdated && (
            <span className="text-[10px] text-white/20 tracking-widest">
              UPDATED {formatTime(lastUpdated)}
            </span>
          )}
          {!loading && (
            <div className={`flex items-center gap-2 px-4 py-2 rounded-full border ${MOOD[overallMood].border} ${MOOD[overallMood].bg}`}>
              <span className={`w-2 h-2 rounded-full ${MOOD[overallMood].dot} animate-pulse`} />
              <span className={`text-xs font-bold tracking-widest ${MOOD[overallMood].text}`}>MARKET {overallMood.toUpperCase()}</span>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8">
        {/* Add ticker */}
        <div className="flex gap-3 mb-8">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addSymbol()}
            placeholder="BTC, ETH, AAPL, GBPUSD, XAU, OIL..."
            className="flex-1 bg-white/5 border border-white/10 rounded-lg px-4 py-3 text-sm text-white placeholder-white/20 focus:outline-none focus:border-white/30 tracking-wider"
          />
          <button onClick={addSymbol} className="bg-white text-black font-bold px-6 py-3 rounded-lg text-sm tracking-widest hover:bg-white/90 transition-colors">
            ADD
          </button>
          <button onClick={() => fetchAll(watchlist)} className="border border-white/10 text-white/50 font-bold px-4 py-3 rounded-lg text-sm tracking-widest hover:border-white/30 hover:text-white/80 transition-colors">
            ↻
          </button>
        </div>

        {/* Supported pairs hint */}
        <p className="text-[10px] text-white/15 tracking-widest mb-6">
          SUPPORTS: CRYPTO — BTC ETH SOL · STOCKS — AAPL TSLA NVDA · FOREX — GBPUSD EURUSD · COMMODITIES — XAU XAG OIL
        </p>

        {error && <p className="text-rose-400 text-xs tracking-wider mb-6">{error}</p>}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {watchlist.map((s) => <SkeletonCard key={s} />)}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {assets.map((asset) => {
              const m = MOOD[asset.sentiment];
              const isOpen = expanded === asset.symbol;
              return (
                <div
                  key={asset.symbol}
                  className={`border rounded-xl p-5 transition-all cursor-pointer ${m.bg} ${m.border} hover:brightness-110`}
                  onClick={() => setExpanded(isOpen ? null : asset.symbol)}
                >
                  {/* Top row */}
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xl font-bold tracking-widest">{asset.symbol}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold tracking-widest ${m.badge}`}>{asset.sentiment.toUpperCase()}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-white/30 tracking-widest">{TYPE_LABELS[asset.type]}</span>
                      </div>
                      <p className="text-xs text-white/30 mt-1 tracking-wider truncate max-w-[200px]">{asset.name}</p>
                    </div>
                    <button onClick={(e) => { e.stopPropagation(); removeSymbol(asset.symbol); }} className="text-white/20 hover:text-rose-400 text-lg leading-none transition-colors ml-2">×</button>
                  </div>

                  {/* Price */}
                  <div className="mb-3">
                    <p className="text-2xl font-bold">${formatPrice(asset.price, asset.type)}</p>
                    <p className={`text-sm font-bold mt-0.5 ${asset.change24h >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                      {asset.change24h >= 0 ? "▲" : "▼"} {Math.abs(asset.change24h).toFixed(2)}% 24h
                    </p>
                  </div>

                  {/* Sparkline */}
                  <Sparkline data={asset.sparkline} color={m.line} />

                  {/* Sentiment bar */}
                  <div className="mt-3">
                    <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${m.bar}`}
                        style={{ width: `${Math.min(100, Math.abs(asset.sentimentScore) * 15 + 35)}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-white/15 mt-1 tracking-widest">SENTIMENT STRENGTH</p>
                  </div>

                  {/* Expanded headlines */}
                  {isOpen && (
                    <div className="mt-4 pt-4 border-t border-white/10">
                      {asset.news.length > 0 ? (
                        <>
                          <p className="text-[10px] text-white/30 tracking-widest mb-3">LATEST HEADLINES</p>
                          <div className="space-y-2">
                            {asset.news.map((n, i) => (
                              <div key={i} className="flex items-start gap-2">
                                <span className={`mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0 ${n.score > 0 ? "bg-emerald-400" : n.score < 0 ? "bg-rose-400" : "bg-amber-400"}`} />
                                <p className="text-xs text-white/50 leading-relaxed">{n.title}</p>
                              </div>
                            ))}
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-white/20 tracking-wider">Sentiment based on 24h price movement. No headlines available.</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <p className="text-center text-white/10 text-xs tracking-widest mt-10">CLICK ANY CARD TO EXPAND HEADLINES</p>
      </div>
    </main>
  );
}