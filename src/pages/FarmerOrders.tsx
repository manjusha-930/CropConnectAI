import { useState, useEffect } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { Package, Clock, CheckCircle, Truck, IndianRupee } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export default function FarmerOrders() {
  const [orders, setOrders] = useState<any[]>([]);
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    const initData = async () => {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) {
        window.location.href = "/auth";
        return;
      }
      setUser(authData.user);

      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('farmer_id', authData.user.id)
        .order('created_at', { ascending: false });
      if (data && !error) setOrders(data);
    };
    initData();

    const channel = supabase.channel('orders-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
        const getFarmerId = async () => {
          const { data: u } = await supabase.auth.getUser();
          if (!u.user) return;
          
          if (payload.eventType === 'INSERT' && payload.new.farmer_id === u.user.id) {
            setOrders(prev => [payload.new, ...prev]);
          } else if (payload.eventType === 'UPDATE' && payload.new.farmer_id === u.user.id) {
            setOrders(prev => prev.map(o => o.id === payload.new.id ? payload.new : o));
          } else if (payload.eventType === 'DELETE') {
            setOrders(prev => prev.filter(o => o.id !== payload.old.id));
          }
        };
        getFarmerId();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  const getStatusIcon = (status: string) => {
    switch(status) {
      case "Delivered": return <CheckCircle className="h-5 w-5 text-primary" />;
      case "In Transit": return <Truck className="h-5 w-5 text-secondary" />;
      case "Paid": return <IndianRupee className="h-5 w-5 text-green-500" />;
      default: return <Clock className="h-5 w-5 text-muted-foreground" />;
    }
  };

  const markInTransit = async (id: string) => {
    await supabase.from('orders').update({ status: 'In Transit' }).eq('id', id);
  };

  return (
    <DashboardLayout role="farmer">
      <div className="mb-8">
        <h1 className="text-2xl font-display font-bold text-foreground">Orders</h1>
        <p className="text-muted-foreground">Manage your incoming and past orders. (Real Database active)</p>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
        <div className="p-6 border-b border-border flex items-center justify-between">
          <h2 className="font-semibold text-lg flex items-center gap-2">
            <Package className="h-5 w-5" /> Recent Transactions
          </h2>
        </div>
        <div className="overflow-x-auto">
          {orders.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">No orders yet. They will appear here when a buyer purchases your crops.</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left py-4 px-6 text-muted-foreground font-medium">Order ID</th>
                  <th className="text-left py-4 px-6 text-muted-foreground font-medium">Crop</th>
                  <th className="text-left py-4 px-6 text-muted-foreground font-medium">Buyer</th>
                  <th className="text-left py-4 px-6 text-muted-foreground font-medium">Qty</th>
                  <th className="text-left py-4 px-6 text-muted-foreground font-medium">Amount</th>
                  <th className="text-left py-4 px-6 text-muted-foreground font-medium">Status</th>
                  <th className="text-left py-4 px-6 text-muted-foreground font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order, i) => (
                  <tr key={order.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                    <td className="py-4 px-6 font-medium text-card-foreground">
                      <span className="truncate w-24 block" title={order.id}>{order.id.split('-')[0]}...</span>
                    </td>
                    <td className="py-4 px-6 text-card-foreground">{order.crop_name}</td>
                    <td className="py-4 px-6 text-card-foreground">{order.buyer_name}</td>
                    <td className="py-4 px-6 text-card-foreground">{order.qty} kg</td>
                    <td className="py-4 px-6 font-medium text-card-foreground">₹{order.amount}</td>
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-2">
                        {getStatusIcon(order.status)}
                        <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${
                          order.status === "Delivered" ? "bg-primary/10 text-primary" : 
                          order.status === "In Transit" ? "bg-secondary/20 text-secondary" : 
                          order.status === "Paid" ? "bg-green-500/10 text-green-500" :
                          "bg-muted text-muted-foreground"
                        }`}>
                          {order.status}
                        </span>
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex flex-col gap-2">
                        {(order.status === 'Pending' || order.status === 'Paid') && (
                          <button onClick={() => markInTransit(order.id)} className="text-xs bg-blue-500/10 text-blue-500 px-2 py-1 rounded hover:bg-blue-500/20 transition">
                            Mark Shipped
                          </button>
                        )}
                        {order.status === 'In Transit' && (
                          <button onClick={async () => await supabase.from('orders').update({ status: 'Delivered' }).eq('id', order.id)} className="text-xs bg-primary/10 text-primary px-2 py-1 rounded hover:bg-primary/20 transition">
                            Mark Delivered
                          </button>
                        )}
                      </div>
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
