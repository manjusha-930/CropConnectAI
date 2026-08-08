import { useState, useEffect } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { supabase } from "@/integrations/supabase/client";

export default function AdminTransactions() {
  const [txs, setTxs] = useState<any[]>([]);

  useEffect(() => {
    const fetchTxs = async () => {
      const { data } = await supabase.from('orders').select('*').order('created_at', { ascending: false });
      if (data) setTxs(data);
    };
    fetchTxs();

    const channel = supabase.channel('admin-orders-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
        if (payload.eventType === 'INSERT') {
          setTxs(prev => [payload.new, ...prev]);
        } else if (payload.eventType === 'UPDATE') {
          setTxs(prev => prev.map(o => o.id === payload.new.id ? payload.new : o));
        } else if (payload.eventType === 'DELETE') {
          setTxs(prev => prev.filter(o => o.id !== payload.old.id));
        }
      })
      .subscribe();
      
    return () => { supabase.removeChannel(channel); };
  }, []);

  return (
    <DashboardLayout role="admin">
      <h1 className="text-2xl font-bold mb-4 flex items-center gap-2">
        Live Transactions Feed 
        <span className="flex h-3 w-3 relative">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
        </span>
      </h1>
      <p className="text-muted-foreground mb-6">Real-time view of all financial transactions occurring on the platform.</p>
      
      <div className="bg-card p-6 rounded-xl border">
        {txs.length === 0 ? (
          <p className="text-center text-muted-foreground">No transactions have occurred yet.</p>
        ) : (
          <div className="space-y-4">
            {txs.map((tx, i) => (
              <div key={tx.id} className={`flex justify-between items-center p-4 border rounded-lg ${i===0?'bg-primary/5':''}`}>
                <div>
                  <h3 className="font-semibold">{tx.id.split('-')[0]} - {tx.crop_name}</h3>
                  <p className="text-sm text-muted-foreground">Buyer: {tx.buyer_name} | Qty: {tx.qty}kg</p>
                  <p className="text-xs text-muted-foreground">{new Date(tx.created_at).toLocaleString()}</p>
                </div>
                <div className="text-right">
                  <span className="font-bold text-lg text-primary">₹{tx.amount}</span>
                  <p className={`text-xs font-medium px-2 py-0.5 rounded-full inline-block ml-2 ${
                    tx.status === "Delivered" ? "bg-primary/10 text-primary" : 
                    tx.status === "In Transit" ? "bg-secondary/20 text-secondary" : 
                    "bg-muted text-muted-foreground"
                  }`}>
                    {tx.status}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
