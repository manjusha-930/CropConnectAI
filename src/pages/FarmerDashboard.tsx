import { useState, useEffect, useRef } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { TrendingUp, ShoppingCart, IndianRupee, Wheat, Loader2, RefreshCw } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { supabase } from "@/integrations/supabase/client";

const DATA_GOV_API_KEY = import.meta.env.VITE_DATA_GOV_IN_API_KEY as string;
const AGMARKNET_RESOURCE = "9ef84268-d588-465a-a308-a864a43d0070";

const MARKET_COMMODITIES = [
  "Wheat", "Rice", "Maize", "Tomato", "Onion", "Potato",
  "Sugarcane", "Cotton", "Soyabean", "Groundnut"
];

export default function FarmerDashboard() {
  const [salesData, setSalesData] = useState<any[]>([]);
  const [priceData, setPriceData] = useState<any[]>([]);
  const [recentOrders, setRecentOrders] = useState<any[]>([]);
  const [marketPriceData, setMarketPriceData] = useState<any[]>([]);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketCommodity, setMarketCommodity] = useState("Wheat");
  const [marketLastUpdated, setMarketLastUpdated] = useState<string>("");
  const [user, setUser] = useState<any>(null);
  const [stats, setStats] = useState({
    revenue: 0,
    listings: 0,
    pending: 0
  });

  // Simple in‑memory cache for market prices (5 min TTL)
  const marketCache = useRef<Record<string, { data: any[]; ts: number }>>({});

  useEffect(() => {
    const fetchData = async () => {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) {
        window.location.href = "/auth";
        return;
      }
      
      setUser(authData.user);
      const userId = authData.user.id;
      // Market prices are now fetched separately via fetchMarketPrices()

      // Fetch Orders
      const { data: orders } = await supabase.from('orders').select('*').eq('farmer_id', userId).order('created_at', { ascending: false });
      
      // Fetch Crops
      const { data: crops } = await supabase.from('crops').select('*').eq('farmer_id', userId);

      if (orders) {
        setRecentOrders(orders.slice(0, 5));
        
        // Calculate Revenue and Pending Orders
        let totalRev = 0;
        let pendingCount = 0;
        
        orders.forEach(o => {
          totalRev += Number(o.amount);
          if (o.status === 'Pending') pendingCount++;
        });

        setStats(s => ({ ...s, revenue: totalRev, pending: pendingCount }));

        // Generate Sales Chart Data (simplified based on all orders)
        const salesByCrop: Record<string, number> = {};
        orders.forEach(o => {
          salesByCrop[o.crop_name] = (salesByCrop[o.crop_name] || 0) + Number(o.amount);
        });
        
        const chartData = Object.keys(salesByCrop).map(key => ({
          name: key,
          sales: salesByCrop[key]
        }));
        
        // If no orders, show empty state
        if (chartData.length === 0) {
           setSalesData([{ name: "No Sales Yet", sales: 0 }]);
        } else {
           setSalesData(chartData);
        }
      }

      if (crops) {
        setStats(s => ({ ...s, listings: crops.length }));
        
        // Generate Price Comparison Data
        const prices = crops.map(c => ({
          name: c.name,
          price: Number(c.price)
        }));
        
        if (prices.length === 0) {
          setPriceData([{ name: "No Crops", price: 0 }]);
        } else {
          setPriceData(prices);
        }
      }
    };

    fetchData();

    // Realtime Subscriptions
    const ordersChannel = supabase.channel('dashboard-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => fetchData())
      .subscribe();
      
    const cropsChannel = supabase.channel('dashboard-crops')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crops' }, () => fetchData())
      .subscribe();
      
    return () => {
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(cropsChannel);
    };
  }, []);

  // ── Fetch AGMARKNET live prices for the selected commodity ──────────────
  const fetchMarketPrices = async (commodity: string) => {
    const cacheKey = `agmarknet-${commodity}`;
    const cached = marketCache.current[cacheKey];
    if (cached && Date.now() - cached.ts < 5 * 60 * 1000) {
      setMarketPriceData(cached.data);
      return;
    }

    setMarketLoading(true);
    try {
      const params = new URLSearchParams({
        "api-key": DATA_GOV_API_KEY,
        format: "json",
        limit: "500",
        "filters[commodity]": commodity,
      });
      const resp = await fetch(`https://api.data.gov.in/resource/${AGMARKNET_RESOURCE}?${params}`);
      if (!resp.ok) throw new Error(`API error ${resp.status}`);
      const json = await resp.json();
      const records: any[] = json.records ?? [];

      if (records.length === 0) {
        setMarketPriceData([]);
        return;
      }

      // Group by state → average modal_price
      const byState: Record<string, number[]> = {};
      records.forEach((r) => {
        const key = r.state || "Unknown";
        const price = Number(r.modal_price ?? r.max_price ?? 0);
        if (price > 0) {
          if (!byState[key]) byState[key] = [];
          byState[key].push(price);
        }
      });

      const formatted = Object.entries(byState)
        .map(([state, prices]) => ({
          name: state,
          price: Math.round(prices.reduce((s, p) => s + p, 0) / prices.length),
          min: Math.min(...prices),
          max: Math.max(...prices),
        }))
        .sort((a, b) => b.price - a.price)
        .slice(0, 15);

      setMarketPriceData(formatted);
      setMarketLastUpdated(new Date().toLocaleTimeString("en-IN"));
      marketCache.current[cacheKey] = { data: formatted, ts: Date.now() };
    } catch (e) {
      console.error("AGMARKNET fetch error:", e);
      setMarketPriceData([]);
    } finally {
      setMarketLoading(false);
    }
  };

  // Fetch on mount and whenever commodity changes
  useEffect(() => {
    fetchMarketPrices(marketCommodity);
    const interval = setInterval(() => fetchMarketPrices(marketCommodity), 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [marketCommodity]);

  return (
    <DashboardLayout role="farmer">
      <div className="mb-8">
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
          Farmer Dashboard
        </h1>
        <p className="text-muted-foreground">Welcome back, {user?.user_metadata?.name || 'Farmer'}! Real database metrics are active.</p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="bg-card rounded-xl border border-border p-5 card-hover">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-muted-foreground">Total Revenue</span>
            <IndianRupee className="h-5 w-5 text-primary" />
          </div>
          <p className="text-2xl font-display font-bold text-card-foreground">₹{stats.revenue.toLocaleString()}</p>
        </div>
        
        <div className="bg-card rounded-xl border border-border p-5 card-hover">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-muted-foreground">Active Listings</span>
            <Wheat className="h-5 w-5 text-primary" />
          </div>
          <p className="text-2xl font-display font-bold text-card-foreground">{stats.listings}</p>
        </div>

        <div className="bg-card rounded-xl border border-border p-5 card-hover">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-muted-foreground">Pending Orders</span>
            <ShoppingCart className="h-5 w-5 text-primary" />
          </div>
          <p className="text-2xl font-display font-bold text-card-foreground">{stats.pending}</p>
        </div>

        <div className="bg-card rounded-xl border border-border p-5 card-hover">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-muted-foreground">Avg Rating</span>
            <TrendingUp className="h-5 w-5 text-primary" />
          </div>
          <p className="text-2xl font-display font-bold text-card-foreground">4.8</p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-6 mb-8">
        <div className="bg-card rounded-xl border border-border p-6">
          <h3 className="font-display font-semibold text-card-foreground mb-4">Revenue by Crop</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={salesData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <Tooltip cursor={{fill: 'hsl(var(--muted)/0.5)'}} />
              <Bar dataKey="sales" fill="hsl(149, 62%, 24%)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-card rounded-xl border border-border p-6">
          <div className="flex items-center gap-2 mb-4">
            <h3 className="font-display font-semibold text-card-foreground">Crop Price Comparison</h3>
          </div>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={priceData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <Tooltip cursor={{fill: 'hsl(var(--muted)/0.5)'}} />
              <Bar dataKey="price" fill="hsl(38, 92%, 50%)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* India Market Prices – Live AGMARKNET */}
      <div className="bg-card rounded-xl border border-border p-6 mb-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <h3 className="font-display font-semibold text-card-foreground">India Market Prices</h3>
            <span className="inline-flex items-center gap-1 text-xs bg-green-500/15 text-green-600 px-2 py-0.5 rounded-full font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              Live · AGMARKNET
            </span>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={marketCommodity}
              onChange={(e) => setMarketCommodity(e.target.value)}
              className="border border-input rounded-lg px-3 py-1.5 text-sm bg-background text-foreground"
            >
              {MARKET_COMMODITIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <button
              onClick={() => fetchMarketPrices(marketCommodity)}
              className="p-1.5 rounded-lg border border-border hover:bg-muted transition-colors"
              title="Refresh"
            >
              <RefreshCw className={`h-4 w-4 text-muted-foreground ${marketLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {marketLoading && (
          <div className="flex items-center justify-center h-60">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        )}

        {!marketLoading && marketPriceData.length === 0 && (
          <div className="flex items-center justify-center h-60 text-muted-foreground">
            <p className="text-sm">No data returned for {marketCommodity}. Try another commodity.</p>
          </div>
        )}

        {!marketLoading && marketPriceData.length > 0 && (
          <>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={marketPriceData} margin={{ bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} angle={-20} textAnchor="end" height={50} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(v) => `₹${v.toLocaleString()}`} width={70} />
                <Tooltip
                  cursor={{ fill: 'hsl(var(--muted)/0.3)' }}
                  formatter={(v: any, name: string) => [
                    `₹${Number(v).toLocaleString()}`,
                    name === 'price' ? 'Avg Modal Price' : name === 'min' ? 'Min Price' : 'Max Price'
                  ]}
                />
                <Bar dataKey="min" fill="hsl(200, 60%, 65%)" radius={[4,4,0,0]} name="min" />
                <Bar dataKey="price" fill="hsl(200, 80%, 40%)" radius={[4,4,0,0]} name="price" />
                <Bar dataKey="max" fill="hsl(149, 62%, 35%)" radius={[4,4,0,0]} name="max" />
              </BarChart>
            </ResponsiveContainer>
            {marketLastUpdated && (
              <p className="text-xs text-muted-foreground mt-2 text-right">
                Source: data.gov.in / AGMARKNET · Updated {marketLastUpdated}
              </p>
            )}
          </>
        )}
      </div>

      {/* Recent Orders */}
      <div className="bg-card rounded-xl border border-border p-6">
        <div className="flex justify-between items-center mb-4">
          <h3 className="font-display font-semibold text-card-foreground">Real-time Orders Feed</h3>
        </div>
        <div className="overflow-x-auto">
          {recentOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground">No orders found in database.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-2 text-muted-foreground font-medium">Order ID</th>
                  <th className="text-left py-3 px-2 text-muted-foreground font-medium">Crop</th>
                  <th className="text-left py-3 px-2 text-muted-foreground font-medium">Buyer</th>
                  <th className="text-left py-3 px-2 text-muted-foreground font-medium">Qty</th>
                  <th className="text-left py-3 px-2 text-muted-foreground font-medium">Amount</th>
                  <th className="text-left py-3 px-2 text-muted-foreground font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((order) => (
                  <tr key={order.id} className="border-b border-border/50 transition-colors">
                    <td className="py-3 px-2 font-medium text-card-foreground" title={order.id}>{order.id.split('-')[0]}...</td>
                    <td className="py-3 px-2 text-card-foreground">{order.crop_name}</td>
                    <td className="py-3 px-2 text-card-foreground">{order.buyer_name}</td>
                    <td className="py-3 px-2 text-card-foreground">{order.qty} kg</td>
                    <td className="py-3 px-2 font-medium text-card-foreground">₹{order.amount}</td>
                    <td className="py-3 px-2">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          order.status === "Delivered"
                            ? "bg-primary/10 text-primary"
                            : order.status === "In Transit"
                            ? "bg-secondary/20 text-secondary"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
