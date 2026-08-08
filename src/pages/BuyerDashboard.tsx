import { useState, useEffect, useRef } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { TrendingUp, ShoppingBag, Bell, RefreshCw, Loader2, MapPin } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

const DATA_GOV_API_KEY = import.meta.env.VITE_DATA_GOV_IN_API_KEY as string;
const AGMARKNET_RESOURCE = "9ef84268-d588-465a-a308-a864a43d0070";

const MARKET_COMMODITIES = [
  "Wheat", "Rice", "Maize", "Tomato", "Onion", "Potato",
  "Sugarcane", "Cotton", "Soyabean", "Groundnut"
];

export default function BuyerDashboard() {
  const [orders, setOrders] = useState<any[]>([]);
  const [marketPriceData, setMarketPriceData] = useState<any[]>([]);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketCommodity, setMarketCommodity] = useState("Wheat");
  const [marketLastUpdated, setMarketLastUpdated] = useState<string>("");
  const [user, setUser] = useState<any>(null);
  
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
      
      // Fetch Buyer Orders
      const { data: ordersData } = await supabase
        .from('orders')
        .select('*')
        .eq('buyer_id', authData.user.id)
        .order('created_at', { ascending: false })
        .limit(5);
      
      if (ordersData) setOrders(ordersData);
    };
    fetchData();
    fetchMarketPrices("Wheat");
  }, []);

  const fetchMarketPrices = async (commodity: string) => {
    const now = Date.now();
    if (marketCache.current[commodity] && (now - marketCache.current[commodity].ts < 300000)) {
      setMarketPriceData(marketCache.current[commodity].data);
      return;
    }

    setMarketLoading(true);
    try {
      const response = await fetch(
        `https://api.data.gov.in/resource/${AGMARKNET_RESOURCE}?api-key=${DATA_GOV_API_KEY}&format=json&filters[commodity]=${commodity}&limit=50`
      );
      const resData = await response.json();
      
      if (resData.records && resData.records.length > 0) {
        const stateGroups: Record<string, { min: number; max: number; avg: number; count: number }> = {};
        
        resData.records.forEach((r: any) => {
          const state = r.state;
          const min = parseFloat(r.min_price) || 0;
          const max = parseFloat(r.max_price) || 0;
          const modal = parseFloat(r.modal_price) || 0;
          
          if (!stateGroups[state]) {
            stateGroups[state] = { min: Infinity, max: -Infinity, avg: 0, count: 0 };
          }
          stateGroups[state].min = Math.min(stateGroups[state].min, min);
          stateGroups[state].max = Math.max(stateGroups[state].max, max);
          stateGroups[state].avg += modal;
          stateGroups[state].count += 1;
        });

        const formatted = Object.keys(stateGroups).map(state => ({
          state,
          min: stateGroups[state].min === Infinity ? 0 : stateGroups[state].min,
          max: stateGroups[state].max === -Infinity ? 0 : stateGroups[state].max,
          avg: Math.round(stateGroups[state].avg / stateGroups[state].count)
        })).slice(0, 8);

        setMarketPriceData(formatted);
        marketCache.current[commodity] = { data: formatted, ts: now };
        setMarketLastUpdated(new Date().toLocaleTimeString());
      } else {
        setMarketPriceData([]);
      }
    } catch (error) {
      console.error("Failed to fetch market prices:", error);
    } finally {
      setMarketLoading(false);
    }
  };

  return (
    <DashboardLayout role="buyer">
      <div className="mb-8">
        <h1 className="text-2xl font-display font-bold text-foreground">Buyer Dashboard</h1>
        <p className="text-muted-foreground">Welcome back, {user?.user_metadata?.name || 'Buyer'}! Here's your personalized overview.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Recent Orders Section */}
        <div className="lg:col-span-2 bg-card rounded-xl border border-border overflow-hidden">
          <div className="p-6 border-b border-border flex items-center justify-between">
            <h2 className="font-semibold text-lg flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-primary" /> Recent Orders
            </h2>
            <Button variant="ghost" size="sm" onClick={() => window.location.href='/buyer/orders'}>View All</Button>
          </div>
          <div className="p-0">
            {orders.length === 0 ? (
              <div className="p-12 text-center text-muted-foreground">
                <ShoppingBag className="h-12 w-12 mx-auto mb-4 opacity-20" />
                <p className="mb-4">No orders yet. Start shopping in the Marketplace!</p>
                <Button onClick={() => window.location.href='/buyer/marketplace'}>
                  Go to Marketplace
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {orders.map((order) => (
                  <div key={order.id} className="p-4 hover:bg-muted/30 transition-colors flex justify-between items-center">
                    <div>
                      <p className="font-medium text-foreground">{order.crop_name}</p>
                      <p className="text-xs text-muted-foreground">₹{order.amount} • {new Date(order.created_at).toLocaleDateString()}</p>
                    </div>
                    <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
                      order.status === 'Paid' ? 'bg-green-100 text-green-700' : 
                      order.status === 'Delivered' ? 'bg-blue-100 text-blue-700' :
                      'bg-yellow-100 text-yellow-700'
                    }`}>
                      {order.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Notifications Section */}
        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <div className="p-6 border-b border-border flex items-center gap-2">
            <Bell className="h-5 w-5 text-secondary" /> 
            <h2 className="font-semibold text-lg">Notifications</h2>
          </div>
          <div className="p-4 space-y-4">
            <div className="p-3 bg-primary/5 rounded-lg border border-primary/10">
              <p className="text-sm font-medium text-foreground">Welcome to CropConnect!</p>
              <p className="text-xs text-muted-foreground mt-1">Start exploring fresh crops from farmers across India.</p>
            </div>
            {orders.some(o => o.status === 'Paid') && (
              <div className="p-3 bg-secondary/5 rounded-lg border border-secondary/10">
                <p className="text-sm font-medium text-foreground">Order Confirmed</p>
                <p className="text-xs text-muted-foreground mt-1">Your payment was successful. The farmer is preparing your shipment.</p>
              </div>
            )}
            <p className="text-center text-[10px] text-muted-foreground pt-2 italic">You're all caught up!</p>
          </div>
        </div>
      </div>

      {/* Price Trends / Market Prices Section */}
      <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
          <div>
            <h2 className="text-xl font-display font-bold text-foreground flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary" /> India Market Prices (Real‑time)
            </h2>
            <p className="text-sm text-muted-foreground">Live daily mandi prices from AGMARKNET</p>
          </div>
          <div className="flex items-center gap-2">
            <select 
              className="bg-background border border-input rounded-md px-3 py-1.5 text-sm"
              value={marketCommodity}
              onChange={(e) => {
                setMarketCommodity(e.target.value);
                fetchMarketPrices(e.target.value);
              }}
            >
              {MARKET_COMMODITIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <Button 
              variant="outline" 
              size="icon" 
              className="h-9 w-9" 
              onClick={() => fetchMarketPrices(marketCommodity)}
              disabled={marketLoading}
            >
              <RefreshCw className={`h-4 w-4 ${marketLoading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        <div className="h-[350px] w-full">
          {marketLoading ? (
            <div className="h-full w-full flex flex-col items-center justify-center text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin mb-2" />
              <p>Fetching latest mandi data...</p>
            </div>
          ) : marketPriceData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={marketPriceData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.1} />
                <XAxis dataKey="state" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value) => `₹${value}`} />
                <Tooltip 
                  cursor={{fill: 'rgba(0,0,0,0.05)'}}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                />
                <Bar dataKey="avg" name="Modal Price" fill="#16a34a" radius={[4, 4, 0, 0]} barSize={40} />
                <Bar dataKey="min" name="Min Price" fill="#94a3b8" radius={[4, 4, 0, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full w-full flex items-center justify-center text-muted-foreground border-2 border-dashed rounded-xl">
              No live price data found for {marketCommodity} today.
            </div>
          )}
        </div>
        {marketLastUpdated && (
          <p className="text-[10px] text-muted-foreground mt-4 text-right">
            Last updated: {marketLastUpdated}
          </p>
        )}
      </div>
    </DashboardLayout>
  );
}
