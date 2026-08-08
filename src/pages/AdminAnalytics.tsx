import { useState, useEffect } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { 
  LineChart, Line, AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend 
} from "recharts";
import { 
  TrendingUp, TrendingDown, Users, ShoppingBag, 
  IndianRupee, Activity, Box, Filter, Download
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

export default function AdminAnalytics() {
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState({
    totalRevenue: 0,
    totalOrders: 0,
    activeListings: 0,
    avgOrderValue: 0
  });
  const [revenueHistory, setRevenueHistory] = useState<any[]>([]);
  const [categoryData, setCategoryData] = useState<any[]>([]);
  const [recentActivities, setRecentActivities] = useState<any[]>([]);

  useEffect(() => {
    fetchAnalyticsData();

    // Real-time updates for analytics
    const ordersChannel = supabase.channel('admin-analytics-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        fetchAnalyticsData();
      })
      .subscribe();

    const cropsChannel = supabase.channel('admin-analytics-crops')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crops' }, () => {
        fetchAnalyticsData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(cropsChannel);
    };
  }, []);

  const fetchAnalyticsData = async () => {
    try {
      // 1. Fetch Orders for Revenue & Volume
      const { data: orders, error: ordersError } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: true });

      if (ordersError) throw ordersError;

      // 2. Fetch Crops for Inventory
      const { data: crops, error: cropsError } = await supabase
        .from('crops')
        .select('name, price, stock');

      if (cropsError) throw cropsError;

      // Process Metrics
      const totalRev = orders?.reduce((sum, o) => sum + Number(o.amount), 0) || 0;
      const totalOrders = orders?.length || 0;
      const activeListings = crops?.length || 0;
      const avgValue = totalOrders > 0 ? totalRev / totalOrders : 0;

      setMetrics({
        totalRevenue: totalRev,
        totalOrders: totalOrders,
        activeListings: activeListings,
        avgOrderValue: avgValue
      });

      // Process Revenue History (grouped by date)
      const historyMap: Record<string, number> = {};
      orders?.forEach(o => {
        const date = new Date(o.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
        historyMap[date] = (historyMap[date] || 0) + Number(o.amount);
      });

      const processedHistory = Object.entries(historyMap).map(([date, amount]) => ({
        date,
        revenue: amount
      }));
      setRevenueHistory(processedHistory);

      // Process Category Distribution (Top Crops)
      const cropMap: Record<string, number> = {};
      orders?.forEach(o => {
        cropMap[o.crop_name] = (cropMap[o.crop_name] || 0) + 1;
      });

      const processedCategories = Object.entries(cropMap)
        .map(([name, count]) => ({ name, value: count }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 5);
      
      setCategoryData(processedCategories);

      // Set Recent Activities
      setRecentActivities(orders?.slice(-5).reverse() || []);

    } catch (error) {
      console.error("Error fetching analytics:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout role="admin">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold text-slate-900">Live Platform Analytics</h1>
          <p className="text-slate-500 mt-1">Real-time performance monitoring across all stakeholders.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="gap-2">
            <Download className="h-4 w-4" /> Export Report
          </Button>
          <Button size="sm" className="gap-2 bg-emerald-600 hover:bg-emerald-700">
            <Activity className="h-4 w-4 text-white" /> Live View
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {[
          { label: "Gross Revenue", value: `₹${(metrics.totalRevenue / 1000).toFixed(1)}k`, icon: IndianRupee, color: "text-emerald-600", bg: "bg-emerald-50", trend: "+12%" },
          { label: "Total Transactions", value: metrics.totalOrders, icon: ShoppingBag, color: "text-blue-600", bg: "bg-blue-50", trend: "+8%" },
          { label: "Platform Supply", value: metrics.activeListings, icon: Box, color: "text-orange-600", bg: "bg-orange-50", trend: "+5%" },
          { label: "Avg. Order Value", value: `₹${metrics.avgOrderValue.toFixed(0)}`, icon: Activity, color: "text-purple-600", bg: "bg-purple-50", trend: "-2%" },
        ].map((kpi, i) => (
          <div key={i} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex justify-between items-start mb-4">
              <div className={`p-3 rounded-xl ${kpi.bg}`}>
                <kpi.icon className={`h-6 w-6 ${kpi.color}`} />
              </div>
              <span className={`text-xs font-bold px-2 py-1 rounded-full ${kpi.trend.startsWith('+') ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                {kpi.trend}
              </span>
            </div>
            <p className="text-slate-500 text-sm font-medium">{kpi.label}</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-1">{kpi.value}</h3>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
        {/* Main Chart */}
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-slate-900">Revenue Growth Trend</h3>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" className="h-8 text-xs bg-slate-100">7D</Button>
              <Button variant="ghost" size="sm" className="h-8 text-xs">30D</Button>
            </div>
          </div>
          <div className="h-[350px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueHistory}>
                <defs>
                  <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.1}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis 
                  dataKey="date" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{fill: '#64748b', fontSize: 12}} 
                  dy={10}
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{fill: '#64748b', fontSize: 12}}
                  tickFormatter={(val) => `₹${val}`}
                />
                <Tooltip 
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                  formatter={(val) => [`₹${val}`, 'Revenue']}
                />
                <Area 
                  type="monotone" 
                  dataKey="revenue" 
                  stroke="#10b981" 
                  strokeWidth={3}
                  fillOpacity={1} 
                  fill="url(#colorRev)" 
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Pie Chart */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-lg font-bold text-slate-900 mb-6">Market Share by Crop</h3>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {categoryData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend layout="horizontal" verticalAlign="bottom" align="center" />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-6 space-y-3">
            {categoryData.map((item, i) => (
              <div key={i} className="flex justify-between items-center text-sm">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                  <span className="text-slate-600 font-medium">{item.name}</span>
                </div>
                <span className="font-bold text-slate-900">{item.value} sales</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Activity Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center">
          <h3 className="text-lg font-bold text-slate-900">Recent Platform Activity</h3>
          <Button variant="ghost" size="sm" className="text-emerald-600 hover:text-emerald-700 font-bold">View All</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase font-bold tracking-wider">
              <tr>
                <th className="px-6 py-4">Transaction ID</th>
                <th className="px-6 py-4">Crop Item</th>
                <th className="px-6 py-4">Buyer</th>
                <th className="px-6 py-4">Amount</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentActivities.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4 font-mono text-xs text-slate-400">#{o.id.split('-')[0]}</td>
                  <td className="px-6 py-4 font-bold text-slate-900">{o.crop_name}</td>
                  <td className="px-6 py-4 text-slate-600">{o.buyer_name}</td>
                  <td className="px-6 py-4 font-bold text-emerald-600">₹{o.amount}</td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-tighter ${
                      o.status === 'Delivered' ? 'bg-emerald-100 text-emerald-700' : 
                      o.status === 'Paid' ? 'bg-blue-100 text-blue-700' : 'bg-orange-100 text-orange-700'
                    }`}>
                      {o.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-xs text-slate-400">
                    {new Date(o.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
