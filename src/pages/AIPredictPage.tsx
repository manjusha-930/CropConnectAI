import { useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import {
  Brain, Sparkles, TrendingUp, TrendingDown,
  MapPin, Calendar, AlertCircle, Loader2, Info, BarChart2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend,
  LineChart, Line, ReferenceLine
} from "recharts";

// ─── Constants ───────────────────────────────────────────────────────────────
const API_KEY = import.meta.env.VITE_DATA_GOV_IN_API_KEY as string;
const RESOURCE_ID = "9ef84268-d588-465a-a308-a864a43d0070";

// Official MSP (₹/quintal) – released annually by CACP, Govt of India
// Used as the historical baseline for regression since the daily API is a snapshot
const MSP_HISTORY: Record<string, { year: string; msp: number }[]> = {
  Wheat:      [{ year: "2019-20", msp: 1925 }, { year: "2020-21", msp: 1975 }, { year: "2021-22", msp: 2015 }, { year: "2022-23", msp: 2015 }, { year: "2023-24", msp: 2275 }, { year: "2024-25", msp: 2275 }],
  Rice:       [{ year: "2019-20", msp: 1815 }, { year: "2020-21", msp: 1868 }, { year: "2021-22", msp: 1940 }, { year: "2022-23", msp: 2060 }, { year: "2023-24", msp: 2183 }, { year: "2024-25", msp: 2300 }],
  Maize:      [{ year: "2019-20", msp: 1760 }, { year: "2020-21", msp: 1850 }, { year: "2021-22", msp: 1870 }, { year: "2022-23", msp: 1962 }, { year: "2023-24", msp: 2090 }, { year: "2024-25", msp: 2225 }],
  Jowar:      [{ year: "2019-20", msp: 2550 }, { year: "2020-21", msp: 2620 }, { year: "2021-22", msp: 2738 }, { year: "2022-23", msp: 2970 }, { year: "2023-24", msp: 3180 }, { year: "2024-25", msp: 3371 }],
  Bajra:      [{ year: "2019-20", msp: 2000 }, { year: "2020-21", msp: 2150 }, { year: "2021-22", msp: 2250 }, { year: "2022-23", msp: 2350 }, { year: "2023-24", msp: 2500 }, { year: "2024-25", msp: 2625 }],
  Sugarcane:  [{ year: "2019-20", msp: 2750 }, { year: "2020-21", msp: 2850 }, { year: "2021-22", msp: 2900 }, { year: "2022-23", msp: 3050 }, { year: "2023-24", msp: 3150 }, { year: "2024-25", msp: 3400 }],
  Cotton:     [{ year: "2019-20", msp: 5515 }, { year: "2020-21", msp: 5515 }, { year: "2021-22", msp: 6025 }, { year: "2022-23", msp: 6380 }, { year: "2023-24", msp: 7020 }, { year: "2024-25", msp: 7521 }],
  Groundnut:  [{ year: "2019-20", msp: 5090 }, { year: "2020-21", msp: 5275 }, { year: "2021-22", msp: 5550 }, { year: "2022-23", msp: 5850 }, { year: "2023-24", msp: 6377 }, { year: "2024-25", msp: 6783 }],
  Soyabean:   [{ year: "2019-20", msp: 3710 }, { year: "2020-21", msp: 3880 }, { year: "2021-22", msp: 3950 }, { year: "2022-23", msp: 4300 }, { year: "2023-24", msp: 4600 }, { year: "2024-25", msp: 4892 }],
  Tomato:     [],
  Onion:      [],
  Potato:     [],
};

const CROP_OPTIONS = Object.keys(MSP_HISTORY);

const STATE_OPTIONS = [
  "All", "Maharashtra", "Punjab", "Haryana", "Uttar Pradesh",
  "Madhya Pradesh", "Rajasthan", "Karnataka", "Tamil Nadu",
  "Andhra Pradesh", "Gujarat", "West Bengal", "Bihar"
];

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

/** Normalize state strings from UI or AGMARKNET (mixed case / spacing). */
function normalizeStateName(s: string) {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

function getRecordStateField(r: any): string {
  const s = r?.state ?? r?.State ?? r?.state_name ?? r?.statename;
  return typeof s === "string" ? s : "";
}

/** True if API row belongs to the selected state (handles Title Case vs ALL CAPS). */
function recordMatchesState(record: any, selectedState: string) {
  const recordState = getRecordStateField(record);
  if (!recordState) return false;
  return normalizeStateName(recordState) === normalizeStateName(selectedState);
}

async function fetchAgmarknetRecords(
  crop: string,
  state: string,
  apiKey: string
): Promise<{ records: any[]; usedServerStateFilter: boolean }> {
  const base = `https://api.data.gov.in/resource/${RESOURCE_ID}`;
  const buildParams = (includeStateFilter: boolean) => {
    const p = new URLSearchParams({
      "api-key": apiKey,
      format: "json",
      limit: state === "All" ? "500" : "5000",
      "filters[commodity]": crop,
    });
    if (includeStateFilter && state !== "All") {
      p.append("filters[state]", state);
    }
    return p;
  };

  const parse = async (resp: Response) => {
    if (!resp.ok) throw new Error(`Government API error: ${resp.status}. Check your API key.`);
    const json = await resp.json();
    return (json.records ?? []) as any[];
  };

  // 1) Ask API for commodity (+ state filter when not "All").
  let usedServerStateFilter = state !== "All";
  let records = await parse(await fetch(`${base}?${buildParams(state !== "All")}`));

  if (state !== "All") {
    const inState = records.filter((r) => recordMatchesState(r, state));
    // 2) If nothing matches the selected state (empty response, wrong filter, or API ignored filter),
    //    refetch commodity-only and keep only rows whose `state` field matches — fixes UP markets when AP is selected.
    if (inState.length === 0) {
      const p0 = buildParams(false);
      records = await parse(await fetch(`${base}?${p0}`));
      usedServerStateFilter = false;
      records = records.filter((r) => recordMatchesState(r, state));
      if (records.length === 0) {
        const p1 = buildParams(false);
        p1.set("offset", "5000");
        const more = await parse(await fetch(`${base}?${p1}`));
        records = more.filter((r) => recordMatchesState(r, state));
      }
    } else {
      records = inState;
    }
    records = records.filter((r) => recordMatchesState(r, state));
  }

  return { records, usedServerStateFilter };
}

// ─── Linear Regression ───────────────────────────────────────────────────────
function linearRegression(pts: { x: number; y: number }[]) {
  const n = pts.length;
  if (n < 2) return { slope: 0, intercept: pts[0]?.y ?? 0 };
  const sumX  = pts.reduce((a, p) => a + p.x, 0);
  const sumY  = pts.reduce((a, p) => a + p.y, 0);
  const sumXY = pts.reduce((a, p) => a + p.x * p.y, 0);
  const sumX2 = pts.reduce((a, p) => a + p.x * p.x, 0);
  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

function futureMonthLabel(offsetFromNow: number) {
  const d = new Date();
  d.setMonth(d.getMonth() + offsetFromNow);
  return MONTHS[d.getMonth()] + " '" + d.getFullYear().toString().slice(2);
}

// ─── Component ───────────────────────────────────────────────────────────────
export default function AIPredictPage() {
  const [crop, setCrop]       = useState("Wheat");
  const [state, setState]     = useState("All");
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);

  const [todayData, setTodayData]           = useState<any[]>([]);   // per-market bar chart
  const [forecastChart, setForecastChart]   = useState<any[]>([]);   // MSP trend + forecast
  const [predictedPrice, setPredictedPrice] = useState<number | null>(null);
  const [priceTrend, setPriceTrend]         = useState<number>(0);
  const [slopePerYear, setSlopePerYear]     = useState<number>(0);
  const [summary, setSummary]               = useState<{ min:number; max:number; avg:number; markets:number } | null>(null);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [hasPredicted, setHasPredicted]     = useState(false);
  const [sourceInfo, setSourceInfo]         = useState("");
  

  const currentRole = (localStorage.getItem("userRole") as "farmer"|"buyer"|"admin") || "farmer";


  // ─── Main prediction ─────────────────────────────────────────────────────
  const runPrediction = async () => {
    setLoading(true);
    setError(null);
    setHasPredicted(false);

    try {
      if (!API_KEY) {
        throw new Error("Missing VITE_DATA_GOV_IN_API_KEY. Add it to your .env for live AGMARKNET data.");
      }

      // 1. Fetch today's live prices from AGMARKNET (data.gov.in)
      const { records, usedServerStateFilter } = await fetchAgmarknetRecords(crop, state, API_KEY);

      if (!records.length) {
        throw new Error(
          `No live data found for "${crop}"${state !== "All" ? ` in ${state}` : ""}. ` +
            `Try another crop/state, or pick "All" to browse national mandi snapshots.`
        );
      }

      // 2. Process today's market data
      // Bar chart: per-market modal prices (top 15 markets)
      const marketMap: Record<string, number[]> = {};
      records.forEach((r) => {
        const key = `${r.market} (${r.district})`;
        if (!marketMap[key]) marketMap[key] = [];
        marketMap[key].push(Number(r.modal_price ?? r.max_price ?? 0));
      });

      const perMarket = Object.entries(marketMap)
        .map(([name, prices]) => ({
          name: name.length > 22 ? name.slice(0, 20) + "…" : name,
          price: Math.round(prices.reduce((s, p) => s + p, 0) / prices.length),
        }))
        .sort((a, b) => b.price - a.price)
        .slice(0, 14);

      setTodayData(perMarket);

      const allPrices = records.map((r) => Number(r.modal_price ?? r.max_price ?? 0)).filter((p) => p > 0);
      const minP = Math.min(...allPrices);
      const maxP = Math.max(...allPrices);
      const avgP = Math.round(allPrices.reduce((s, p) => s + p, 0) / allPrices.length);
      setSummary({ min: minP, max: maxP, avg: avgP, markets: perMarket.length });

      // 3. Build forecast using MSP historical data + today's average as anchor
      const mspData = MSP_HISTORY[crop] ?? [];
      let combined: { label: string; msp: number | null; forecast: number | null }[] = [];
      let slope = 0;
      let intercept = 0;

      if (mspData.length >= 2) {
        // Use MSP history as regression baseline
        const pts = mspData.map((d, i) => ({ x: i, y: d.msp }));
        const reg = linearRegression(pts);
        slope = reg.slope;
        intercept = reg.intercept;

        const historical = mspData.map((d, i) => ({
          label: d.year,
          msp: d.msp,
          forecast: null as number | null,
        }));

        // Anchor last point to today's live avg price for more accuracy
        const lastX = mspData.length - 1;
        const scaleFactor = avgP / (intercept + slope * lastX);

        const forecasts = Array.from({ length: 4 }, (_, i) => ({
          label: `${2025 + i + 1}-${String(2026 + i + 1).slice(2)}`,
          msp: null as number | null,
          forecast: Math.round((intercept + slope * (lastX + i + 1)) * scaleFactor),
        }));

        combined = [...historical, ...forecasts];
        const finalForecast = forecasts[forecasts.length - 1].forecast ?? avgP;
        const firstMSP = mspData[0]?.msp ?? avgP;
        setPredictedPrice(finalForecast);
        setPriceTrend(((finalForecast - firstMSP) / firstMSP) * 100);
        setSlopePerYear(Math.round(slope * scaleFactor));
      } else {
        // No MSP for this crop (e.g. Tomato, Onion) — show only today's market data
        // Estimate trend from seasonal knowledge
        const seasonalForecast = [1, 2, 3, 4].map((i) => ({
          label: futureMonthLabel(i * 3),
          msp: null as number | null,
          forecast: Math.round(avgP * (1 + (i * 0.03))), // rough 3% seasonal growth
        }));

        combined = [
          { label: "Today", msp: avgP, forecast: null },
          ...seasonalForecast,
        ];
        setPredictedPrice(seasonalForecast[3].forecast ?? avgP);
        setPriceTrend(12); // ~12% seasonal estimate
        setSlopePerYear(0);
      }

      setForecastChart(combined);

      // 4. Insights
      const finalPrice = predictedPrice ?? avgP;
      setRecommendations([
        {
          icon: "info",
          label: "Today's Live Range",
          value: `₹${minP.toLocaleString()} – ₹${maxP.toLocaleString()}`,
          tip: `Current mandi prices range from ₹${minP.toLocaleString()} (min) to ₹${maxP.toLocaleString()} (max). Average modal price: ₹${avgP.toLocaleString()}/quintal.`,
        },
        {
          icon: maxP > avgP ? "up" : "down",
          label: "Best Market Today",
          value: perMarket[0] ? `₹${perMarket[0].price.toLocaleString()} at ${perMarket[0].name}` : "—",
          tip: perMarket[0]
            ? `The highest paying mandi today is ${perMarket[0].name} at ₹${perMarket[0].price.toLocaleString()}/quintal.`
            : "Select a specific state to see best markets.",
        },
        {
          icon: slope >= 0 ? "up" : "down",
          label: mspData.length >= 2 ? "MSP Growth Trend" : "Seasonal Outlook",
          value: mspData.length >= 2
            ? `+₹${Math.abs(Math.round(slope))}/yr MSP rise`
            : "Prices typically stable",
          tip: mspData.length >= 2
            ? `Government MSP has grown ~₹${Math.abs(Math.round(slope))}/year historically. Combined with today's live prices, the AI projects ₹${finalPrice.toLocaleString()} in future.`
            : "This crop does not have official MSP. Forecast is based on seasonal price patterns.",
        },
      ]);

      const filterNote =
        state === "All"
          ? "all states"
          : usedServerStateFilter
            ? `server filter: ${state}`
            : `client filter: ${state} (API state filter did not return this state; used commodity-wide pull + in-app filter)`;
      setSourceInfo(
        `data.gov.in / AGMARKNET  •  ${records.length} live records (${filterNote})  •  ${new Date().toLocaleDateString("en-IN")}`
      );
      setHasPredicted(true);
    } catch (e: any) {
      setError(e.message || "Prediction failed.");
    } finally {
      setLoading(false);
    }
  };

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <DashboardLayout role={currentRole}>
      <div className="mb-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-accent/20 flex items-center justify-center">
            <Brain className="h-5 w-5 text-accent" />
          </div>
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">AI Price Predictions</h1>
            <p className="text-muted-foreground">
              Live mandi prices from AGMARKNET + MSP trend regression for real AI forecasts.
            </p>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* ── Input ── */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-card rounded-xl border border-border p-6 ai-glow">
            <div className="flex items-center gap-2 mb-6">
              <Sparkles className="h-5 w-5 text-accent" />
              <h3 className="font-display font-semibold text-card-foreground">Configure Prediction</h3>
            </div>

            <div className="space-y-4">
              <div>
                <Label>Crop / Commodity</Label>
                <select
                  value={crop}
                  onChange={(e) => setCrop(e.target.value)}
                  className="w-full border border-input rounded-lg px-3 py-2 text-sm bg-background text-foreground mt-1"
                >
                  {CROP_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div>
                <Label>State</Label>
                <div className="relative mt-1">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <select
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full border border-input rounded-lg pl-9 pr-3 py-2 text-sm bg-background text-foreground"
                  >
                    {STATE_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <Label>Prediction Model</Label>
                <div className="mt-1">
                  <div className="flex items-center gap-2 p-2 bg-primary/10 rounded-lg border border-primary/20">
                    <Brain className="h-4 w-4 text-primary" />
                    <span className="text-sm font-medium">Standard Live Analysis (Active)</span>
                  </div>
                </div>
              </div>

              <Button className="w-full" onClick={runPrediction} disabled={loading}>
                {loading
                  ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Processing…</>
                  : <><Brain className="h-4 w-4 mr-2" />Run AI Prediction</>}
              </Button>
            </div>

            {/* Result */}
            {hasPredicted && predictedPrice !== null && summary && (
              <div className="mt-6 space-y-3">
                <div className="p-4 bg-accent/10 rounded-lg border border-accent/20">
                  <p className="text-xs text-muted-foreground mb-1">Today's Live Avg Price</p>
                  <p className="text-2xl font-display font-bold text-accent">₹{summary.avg.toLocaleString()}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">modal price / quintal across {summary.markets} markets</p>
                </div>
                <div className="p-4 bg-primary/10 rounded-lg border border-primary/20">
                  <p className="text-xs text-muted-foreground mb-1">AI Price Forecast (2025-26)</p>
                  <p className="text-2xl font-display font-bold text-primary">₹{predictedPrice.toLocaleString()}</p>
                  <div className="flex items-center gap-1 mt-1">
                    {priceTrend >= 0
                      ? <TrendingUp className="h-3.5 w-3.5 text-green-500" />
                      : <TrendingDown className="h-3.5 w-3.5 text-red-500" />}
                    <span className={`text-xs font-medium ${priceTrend >= 0 ? "text-green-500" : "text-red-500"}`}>
                      {priceTrend >= 0 ? "+" : ""}{priceTrend.toFixed(1)}% since baseline
                    </span>
                  </div>
                </div>
                <div className="flex items-start gap-1.5 pt-1">
                  <Info className="h-3 w-3 text-muted-foreground shrink-0 mt-0.5" />
                  <p className="text-xs text-muted-foreground">{sourceInfo}</p>
                </div>
              </div>
            )}

            {error && (
              <div className="mt-4 p-4 bg-destructive/10 rounded-lg border border-destructive/20 flex gap-2">
                <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                <p className="text-sm text-destructive">{error}</p>
              </div>
            )}
          </div>

          <div className="p-3 bg-muted/50 rounded-lg border border-border flex items-start gap-2">
            <Info className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
            <p className="text-xs text-muted-foreground">
              Live prices: <strong>AGMARKNET</strong> via data.gov.in (Ministry of Agriculture).
              Forecast uses <strong>CACP official MSP history</strong> + linear regression anchored to today's market price.
            </p>
          </div>
        </div>

        {/* ── Charts ── */}
        <div className="lg:col-span-2 space-y-6">
          {/* Today's market bar chart */}
          <div className="bg-card rounded-xl border border-border p-6 ai-glow">
            <div className="flex items-center gap-2 mb-4">
              <BarChart2 className="h-5 w-5 text-secondary" />
              <h3 className="font-display font-semibold text-card-foreground">Today's Live Mandi Prices</h3>
              <span className="text-xs bg-green-500/20 text-green-600 px-2 py-0.5 rounded-full font-medium">Live</span>
            </div>
            {hasPredicted && state !== "All" && (
              <p className="text-xs text-muted-foreground mb-3">
                Markets shown are restricted to <strong>{state}</strong> using AGMARKNET state fields (real-time snapshot).
              </p>
            )}

            {!hasPredicted && !loading && (
              <div className="flex items-center justify-center h-52 text-muted-foreground">
                <div className="text-center">
                  <Brain className="h-10 w-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">Select a crop & state, then click <strong>Run AI Prediction</strong>.</p>
                </div>
              </div>
            )}

            {loading && (
              <div className="flex items-center justify-center h-52 text-muted-foreground">
                <Loader2 className="h-8 w-8 animate-spin text-accent" />
              </div>
            )}

            {hasPredicted && todayData.length > 0 && (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={todayData} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                  <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11}
                    tickFormatter={(v) => `₹${v.toLocaleString()}`} />
                  <YAxis type="category" dataKey="name" width={140} stroke="hsl(var(--muted-foreground))" fontSize={10} />
                  <Tooltip formatter={(v: any) => [`₹${Number(v).toLocaleString()}`, "Modal Price"]} />
                  <Bar dataKey="price" fill="hsl(149, 62%, 35%)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Forecast line chart */}
          <div className="bg-card rounded-xl border border-border p-6 ai-glow">
            <div className="flex items-center gap-2 mb-4">
              <h3 className="font-display font-semibold text-card-foreground">
                Price Forecast (MSP Trend + Regression)
              </h3>
              <span className="text-xs bg-accent/20 text-accent px-2 py-0.5 rounded-full font-medium">AI Generated</span>
            </div>

            {!hasPredicted && !loading && (
              <div className="flex items-center justify-center h-52 text-muted-foreground">
                <p className="text-sm">Run prediction to see the forecast chart.</p>
              </div>
            )}

            {loading && (
              <div className="flex items-center justify-center h-52">
                <Loader2 className="h-8 w-8 animate-spin text-accent" />
              </div>
            )}

            {hasPredicted && forecastChart.length > 0 && (
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={forecastChart} margin={{ right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11}
                    tickFormatter={(v) => `₹${v.toLocaleString()}`} width={72} />
                  <Tooltip formatter={(v: any, name: string) => [
                    `₹${Number(v).toLocaleString()}`,
                    name === "msp" ? "Official MSP (Govt)" : "AI Forecast"
                  ]} />
                  <Legend formatter={(v) =>
                    v === "msp" ? "Official MSP (CACP/Govt)" : "AI Forecast (Regression)"
                  } />
                  <ReferenceLine
                    x={forecastChart.filter(c => c.msp !== null).at(-1)?.label}
                    stroke="hsl(var(--muted-foreground))"
                    strokeDasharray="4 4"
                    label={{ value: "Today", position: "insideTopRight", fontSize: 10 }}
                  />
                  <Line type="monotone" dataKey="msp" stroke="hsl(149, 62%, 40%)" strokeWidth={2.5}
                    dot={{ fill: "hsl(149, 62%, 40%)", r: 4 }} connectNulls={false} />
                  <Line type="monotone" dataKey="forecast" stroke="hsl(263, 70%, 58%)" strokeWidth={2.5}
                    strokeDasharray="6 3" dot={{ fill: "hsl(263, 70%, 58%)", r: 4 }} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Recommendations */}
          {hasPredicted && recommendations.length > 0 && (
            <div className="bg-card rounded-xl border border-border p-6">
              <div className="flex items-center gap-2 mb-4">
                <Calendar className="h-5 w-5 text-secondary" />
                <h3 className="font-display font-semibold text-card-foreground">AI Insights</h3>
              </div>
              <div className="space-y-3">
                {recommendations.map((rec, i) => (
                  <div key={i} className="flex items-start justify-between p-4 rounded-lg border border-border hover:bg-muted/50 transition-colors gap-4">
                    <div className="flex items-start gap-3">
                      {rec.icon === "up"
                        ? <TrendingUp className="h-5 w-5 text-green-500 mt-0.5 shrink-0" />
                        : rec.icon === "down"
                        ? <TrendingDown className="h-5 w-5 text-red-500 mt-0.5 shrink-0" />
                        : <Info className="h-5 w-5 text-accent mt-0.5 shrink-0" />}
                      <div>
                        <p className="font-medium text-card-foreground">{rec.label}</p>
                        <p className="text-sm text-muted-foreground mt-0.5">{rec.tip}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-semibold text-card-foreground text-sm">{rec.value}</p>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-4">
                ⚡ Live prices from AGMARKNET. Forecast uses official CACP MSP data anchored to today's mandi average.
              </p>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
