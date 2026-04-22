import { NextRequest, NextResponse } from "next/server";

const CRYPTO_IDS: Record<string, string> = {
  BTC: "bitcoin", ETH: "ethereum", SOL: "solana", BNB: "binancecoin",
  ADA: "cardano", XRP: "ripple", DOGE: "dogecoin", AVAX: "avalanche-2",
  MATIC: "matic-network", DOT: "polkadot", LINK: "chainlink", LTC: "litecoin",
  SHIB: "shiba-inu", TON: "the-open-network", UNI: "uniswap",
};

const FOREX_MAP: Record<string, string> = {
  GBPUSD: "GBPUSD=X", EURUSD: "EURUSD=X", USDJPY: "USDJPY=X",
  AUDUSD: "AUDUSD=X", USDCAD: "USDCAD=X", USDCHF: "USDCHF=X",
  NZDUSD: "NZDUSD=X", EURGBP: "EURGBP=X", USDZAR: "USDZAR=X",
  USDNGN: "USDNGN=X", XAUUSD: "GC=F", XAGUSD: "SI=F",
  XAU: "GC=F", XAG: "SI=F", OIL: "CL=F", WTI: "CL=F",
};

function detectType(symbol: string): "crypto" | "forex" | "stock" {
  if (symbol in CRYPTO_IDS) return "crypto";
  if (symbol in FOREX_MAP || (symbol.length === 6 && /^[A-Z]{6}$/.test(symbol))) return "forex";
  return "stock";
}

async function fetchCryptoPrice(symbol: string) {
  const id = CRYPTO_IDS[symbol];
  if (!id) return null;
  try {
    const [priceRes, sparkRes] = await Promise.all([
      fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=usd&include_24hr_change=true`),
      fetch(`https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=usd&days=7&interval=daily`),
    ]);
    const priceData = await priceRes.json();
    const sparkData = await sparkRes.json();
    if (!priceData[id]) return null;
    const sparkline = sparkData?.prices?.map((p: number[]) => p[1]) ?? [];
    return {
      symbol,
      name: id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, " "),
      price: priceData[id].usd,
      change24h: priceData[id].usd_24h_change ?? 0,
      type: "crypto" as const,
      sparkline,
    };
  } catch { return null; }
}

async function fetchYahooAsset(symbol: string, type: "stock" | "forex") {
  const yahooSym = FOREX_MAP[symbol] ?? (type === "forex" ? symbol + "=X" : symbol);
  try {
    const [chartRes, sparkRes] = await Promise.all([
      fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${yahooSym}?interval=1d&range=2d`, { headers: { "User-Agent": "Mozilla/5.0" } }),
      fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${yahooSym}?interval=1d&range=7d`, { headers: { "User-Agent": "Mozilla/5.0" } }),
    ]);
    const chartData = await chartRes.json();
    const sparkData = await sparkRes.json();
    const meta = chartData?.chart?.result?.[0]?.meta;
    if (!meta) return null;
    const price = meta.regularMarketPrice ?? 0;
    const prev = meta.previousClose ?? price;
    const change24h = prev ? ((price - prev) / prev) * 100 : 0;
    const closes = sparkData?.chart?.result?.[0]?.indicators?.quote?.[0]?.close ?? [];
    const sparkline = closes.filter((v: any) => v != null);
    let name = meta.longName || meta.shortName || symbol;
    if (symbol === "XAU" || symbol === "XAUUSD") name = "Gold (XAU/USD)";
    else if (symbol === "XAG" || symbol === "XAGUSD") name = "Silver (XAG/USD)";
    else if (symbol === "OIL" || symbol === "WTI") name = "Crude Oil (WTI)";
    else if (type === "forex") name = symbol + " Forex Pair";
    return { symbol, name, price, change24h, type, sparkline };
  } catch { return null; }
}

async function fetchNews(query: string): Promise<string[]> {
  const key = process.env.NEWSDATA_API_KEY;
  if (!key) return [];
  try {
    const res = await fetch(
      `https://newsdata.io/api/1/news?apikey=${key}&q=${encodeURIComponent(query)}&language=en&category=business,technology&size=5`
    );
    const data = await res.json();
    if (!data.results) return [];
    return data.results.map((r: any) => r.title).filter(Boolean);
  } catch { return []; }
}

export async function POST(req: NextRequest) {
  const { symbols }: { symbols: string[] } = await req.json();

  const results = await Promise.all(
    symbols.map(async (sym) => {
      const type = detectType(sym);
      let asset = null;
      if (type === "crypto") asset = await fetchCryptoPrice(sym);
      else asset = await fetchYahooAsset(sym, type);
      if (!asset) return null;
      const newsQuery =
        sym === "BTC" ? "Bitcoin" :
        sym === "ETH" ? "Ethereum" :
        sym === "XAU" || sym === "XAUUSD" ? "Gold price" :
        sym === "OIL" || sym === "WTI" ? "Crude oil price" :
        sym;
      const headlines = await fetchNews(newsQuery);
      return { ...asset, headlines };
    })
  );

  return NextResponse.json(results.filter(Boolean));
}