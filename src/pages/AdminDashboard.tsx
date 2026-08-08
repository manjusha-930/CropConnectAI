import { useState, useEffect } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { Users, ShoppingCart, AlertTriangle, TrendingUp, Trash2 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const initialStats = [
  { title: "Total Users", value: "2,847", change: "+124", icon: Users },
  { title: "Active Listings", value: "1,293", change: "+56", icon: ShoppingCart },
  { title: "Flagged Listings", value: "12", change: "-3", icon: AlertTriangle },
  { title: "Revenue", value: "₹45L", change: "+18%", icon: TrendingUp },
];

const initialTransactionData = [
  { month: "Jan", value: 320000 },
  { month: "Feb", value: 450000 },
  { month: "Mar", value: 380000 },
  { month: "Apr", value: 520000 },
  { month: "May", value: 610000 },
  { month: "Jun", value: 580000 },
];

const initialUserDistribution = [
  { name: "Farmers", value: 1800, color: "hsl(149, 62%, 24%)" },
  { name: "Buyers", value: 900, color: "hsl(38, 92%, 50%)" },
  { name: "Admins", value: 47, color: "hsl(263, 70%, 58%)" },
];

const initialRecentUsers = [
  { name: "Rajesh Kumar", email: "rajesh@example.com", role: "Farmer", status: "Active" },
  { name: "Priya Singh", email: "priya@example.com", role: "Buyer", status: "Active" },
  { name: "Amit Patel", email: "amit@example.com", role: "Farmer", status: "Blocked" },
  { name: "Deepa Nair", email: "deepa@example.com", role: "Buyer", status: "Active" },
];

export default function AdminDashboard() {
  const [stats, setStats] = useState({
    users: 0,
    listings: 0,
    flagged: 0, // We don't have a flagged column yet
    revenue: 0
  });
  const [transactionData, setTransactionData] = useState<any[]>([]);
  const [userDistribution, setUserDistribution] = useState<any[]>([]);
  const [recentUsers, setRecentUsers] = useState<any[]>([]);
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    const fetchData = async () => {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) {
        window.location.href = "/auth";
        return;
      }
      if (authData.user.user_metadata?.role !== "admin") {
        toast.error("Only admins can access this page.");
        window.location.href = "/auth";
        return;
      }
      setUser(authData.user);

      // Fetch Real Orders, Crops, and Blocked Users
      const { data: orders } = await supabase.from('orders').select('*').order('created_at', { ascending: true });
      const { data: crops } = await supabase.from('crops').select('*').order('created_at', { ascending: false });
      const { data: blocked } = await supabase.from('blocked_users').select('user_id');

      const blockedSet = new Set(blocked?.map(b => b.user_id) || []);

      if (orders && crops) {
        // Calculate Revenue
        const totalRev = orders.reduce((sum, o) => sum + Number(o.amount), 0);

        const cropsById = new Map(crops.map((c) => [c.id, c]));
        
        // Extract Unique Users
        const uniqueFarmers = new Map<string, { id: string; name: string; role: string; email: string; status: string }>();
        const uniqueBuyers = new Map<string, { id: string; name: string; role: string; email: string; status: string }>();
        
        crops.forEach(c => {
          if (!c.farmer_id) return;
          if (!uniqueFarmers.has(c.farmer_id)) {
            uniqueFarmers.set(c.farmer_id, { id: c.farmer_id, name: c.farmer_name, role: 'Farmer', email: 'hidden@user.com', status: blockedSet.has(c.farmer_id) ? 'Blocked' : 'Active' });
          }
        });
        
        orders.forEach(o => {
          if (o.buyer_id && !uniqueBuyers.has(o.buyer_id)) {
            uniqueBuyers.set(o.buyer_id, { id: o.buyer_id, name: o.buyer_name, role: 'Buyer', email: 'hidden@user.com', status: blockedSet.has(o.buyer_id) ? 'Blocked' : 'Active' });
          }
          // Farmer on an order: prefer live crop row (name + id) when crop_id still exists;
          // otherwise use order.farmer_id — label "Unknown Farmer" only when we have a user id but no name source (e.g. listing deleted).
          const crop = o.crop_id ? cropsById.get(o.crop_id) : undefined;
          const farmerId = (crop?.farmer_id ?? o.farmer_id) ?? null;
          if (!farmerId) return;
          const snapshot = o.farmer_name?.trim();
          const farmerName = crop?.farmer_name ?? (snapshot || 'Unknown Farmer');
          if (!uniqueFarmers.has(farmerId)) {
            uniqueFarmers.set(farmerId, { id: farmerId, name: farmerName, role: 'Farmer', email: 'hidden@user.com', status: blockedSet.has(farmerId) ? 'Blocked' : 'Active' });
          }
        });

        const allActiveUsers = [...Array.from(uniqueFarmers.values()), ...Array.from(uniqueBuyers.values())];

        setStats({
          users: allActiveUsers.length,
          listings: crops.length,
          flagged: blockedSet.size, // repurpose flagged for blocked count
          revenue: totalRev
        });

        setUserDistribution([
          { name: "Farmers", value: uniqueFarmers.size, color: "hsl(149, 62%, 24%)" },
          { name: "Buyers", value: uniqueBuyers.size, color: "hsl(38, 92%, 50%)" },
        ]);

        // Prioritize showing blocked users at the top, then active
        allActiveUsers.sort((a, b) => a.status === 'Blocked' ? -1 : 1);
        setRecentUsers(allActiveUsers.slice(0, 10));

        // Group orders by month
        const monthlyData: Record<string, number> = {};
        orders.forEach(o => {
          const date = new Date(o.created_at);
          const month = date.toLocaleString('default', { month: 'short' });
          monthlyData[month] = (monthlyData[month] || 0) + Number(o.amount);
        });
        
        const chartData = Object.keys(monthlyData).map(m => ({
          month: m,
          value: monthlyData[m]
        }));
        
        setTransactionData(chartData.length > 0 ? chartData : [{ month: "No Data", value: 0 }]);
      }
    };

    fetchData();

    // Subscribe to changes
    const ordersSub = supabase.channel('admin-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => fetchData())
      .subscribe();
      
    const cropsSub = supabase.channel('admin-crops')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crops' }, () => fetchData())
      .subscribe();
      
    const blockedSub = supabase.channel('admin-blocked')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'blocked_users' }, () => fetchData())
      .subscribe();

    return () => {
      supabase.removeChannel(ordersSub);
      supabase.removeChannel(cropsSub);
      supabase.removeChannel(blockedSub);
    };
  }, []);

  const toggleBlockStatus = async (userId: string, currentStatus: string) => {
    if (user?.user_metadata?.role !== "admin") {
      toast.error("Only admins can block users.");
      return;
    }

    if (currentStatus === "Active") {
      const { error } = await supabase.from('blocked_users').insert({ user_id: userId });
      if (error) {
        toast.error("Failed to block user.");
        return;
      }
      toast.success("User blocked.");
    } else {
      const { error } = await supabase.from('blocked_users').delete().eq('user_id', userId);
      if (error) {
        toast.error("Failed to unblock user.");
        return;
      }
      toast.success("User unblocked.");
    }
  };

  const removeUser = async (userId: string, name: string) => {
    if (user?.user_metadata?.role !== "admin") {
      toast.error("Only admins can remove users.");
      return;
    }
    if (userId === user?.id) {
      toast.error("You cannot remove your own account.");
      return;
    }

    const confirmed = window.confirm(`Remove ${name} from the platform data? This cannot be undone.`);
    if (!confirmed) return;

    const { error: messagesError } = await supabase
      .from('messages')
      .delete()
      .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`);

    const { error: ordersError } = await supabase
      .from('orders')
      .delete()
      .or(`buyer_id.eq.${userId},farmer_id.eq.${userId}`);

    const { error: cropsError } = await supabase
      .from('crops')
      .delete()
      .eq('farmer_id', userId);

    const { error: blockedError } = await supabase
      .from('blocked_users')
      .delete()
      .eq('user_id', userId);

    if (messagesError || ordersError || cropsError || blockedError) {
      toast.error("Failed to remove user completely. Please try again.");
      return;
    }

    setRecentUsers((prev) => prev.filter((u) => u.id !== userId));
    toast.success(`${name} removed from platform records.`);
  };

  return (
    <DashboardLayout role="admin">
      <div className="mb-8">
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
          Admin Dashboard
          <span className="flex h-3 w-3 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span>
          </span>
        </h1>
        <p className="text-muted-foreground">Welcome back, {user?.user_metadata?.name || 'Admin'}! Platform overview and live management.</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="bg-card rounded-xl border border-border p-5 card-hover transition-all duration-300">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-muted-foreground">Total Users</span>
            <Users className="h-5 w-5 text-primary" />
          </div>
          <p className="text-2xl font-display font-bold text-card-foreground">{stats.users}</p>
        </div>

        <div className="bg-card rounded-xl border border-border p-5 card-hover transition-all duration-300">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-muted-foreground">Active Listings</span>
            <ShoppingCart className="h-5 w-5 text-primary" />
          </div>
          <p className="text-2xl font-display font-bold text-card-foreground">{stats.listings}</p>
        </div>

        <div className="bg-card rounded-xl border border-border p-5 card-hover transition-all duration-300">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-muted-foreground">Flagged Listings</span>
            <AlertTriangle className="h-5 w-5 text-primary" />
          </div>
          <p className="text-2xl font-display font-bold text-card-foreground">{stats.flagged}</p>
        </div>

        <div className="bg-card rounded-xl border border-border p-5 card-hover transition-all duration-300">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-muted-foreground">Revenue</span>
            <TrendingUp className="h-5 w-5 text-primary" />
          </div>
          <p className="text-2xl font-display font-bold text-card-foreground">₹{stats.revenue.toLocaleString()}</p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-6 mb-8">
        <div className="bg-card rounded-xl border border-border p-6 transition-all duration-300">
          <h3 className="font-display font-semibold text-card-foreground mb-4 flex items-center gap-2">
            Live Transaction Volume
            <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse"></span>
          </h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={transactionData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <Tooltip />
              <Bar dataKey="value" fill="hsl(149, 62%, 24%)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-card rounded-xl border border-border p-6 transition-all duration-300">
          <h3 className="font-display font-semibold text-card-foreground mb-4 flex items-center gap-2">
            Live User Distribution
            <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse"></span>
          </h3>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie data={userDistribution} cx="50%" cy="50%" innerRadius={60} outerRadius={100} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} isAnimationActive={false}>
                {userDistribution.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-card rounded-xl border border-border p-6">
        <h3 className="font-display font-semibold text-card-foreground mb-4">Live Recent Users Stream</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="text-left py-3 px-2 text-muted-foreground font-medium">Name</th>
              <th className="text-left py-3 px-2 text-muted-foreground font-medium">Email</th>
              <th className="text-left py-3 px-2 text-muted-foreground font-medium">Role</th>
              <th className="text-left py-3 px-2 text-muted-foreground font-medium">Status</th>
              <th className="text-left py-3 px-2 text-muted-foreground font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {recentUsers.map((user, i) => (
              <tr key={user.id} className={`border-b border-border/50 transition-colors ${i === 0 ? 'bg-primary/5' : ''}`}>
                <td className="py-3 px-2 font-medium text-card-foreground">{user.name}</td>
                <td className="py-3 px-2 text-card-foreground">{user.email}</td>
                <td className="py-3 px-2">
                  <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">{user.role}</span>
                </td>
                <td className="py-3 px-2">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    user.status === "Active" ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"
                  }`}>{user.status}</span>
                </td>
                <td className="py-3 px-2">
                  <div className="flex items-center gap-3">
                    <button onClick={() => toggleBlockStatus(user.id, user.status)} className="text-xs text-muted-foreground hover:text-foreground underline">
                      {user.status === "Active" ? "Block" : "Unblock"}
                    </button>
                    <button
                      onClick={() => removeUser(user.id, user.name)}
                      className="text-xs text-destructive hover:opacity-80 underline inline-flex items-center gap-1"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DashboardLayout>
  );
}
