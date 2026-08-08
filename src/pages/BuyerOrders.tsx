import { useState, useEffect } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { Package, Truck, CheckCircle, Clock, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export default function BuyerOrders() {
  const [orders, setOrders] = useState<any[]>([]);
  const [user, setUser] = useState<any>(null);
  const [ratingOrder, setRatingOrder] = useState<any | null>(null);
  const [currentRating, setCurrentRating] = useState(5);
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);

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
        .eq('buyer_id', authData.user.id)
        .order('created_at', { ascending: false });
      if (data && !error) setOrders(data);
    };
    initData();

    const channel = supabase.channel('buyer-orders-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
        const getBuyerId = async () => {
          const { data: u } = await supabase.auth.getUser();
          if (!u.user) return;
          
          if (payload.eventType === 'INSERT' && payload.new.buyer_id === u.user.id) {
            setOrders(prev => [payload.new, ...prev]);
          } else if (payload.eventType === 'UPDATE' && payload.new.buyer_id === u.user.id) {
            setOrders(prev => prev.map(o => o.id === payload.new.id ? payload.new : o));
          } else if (payload.eventType === 'DELETE') {
            setOrders(prev => prev.filter(o => o.id !== payload.old.id));
          }
        };
        getBuyerId();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  const markDelivered = async (id: string) => {
    await supabase.from('orders').update({ status: 'Delivered' }).eq('id', id);
  };

  const handleRateCrop = async () => {
    if (!ratingOrder || !ratingOrder.crop_id) return;
    setIsSubmittingRating(true);

    // Fetch current crop rating to simulate an average (since we don't have rating_count)
    const { data: cropData } = await supabase
      .from('crops')
      .select('rating')
      .eq('id', ratingOrder.crop_id)
      .single();

    if (cropData) {
      // For demonstration, we'll just average the existing rating with the new one
      const newRating = Number(((cropData.rating + currentRating) / 2).toFixed(1));
      
      const { error } = await supabase
        .from('crops')
        .update({ rating: newRating })
        .eq('id', ratingOrder.crop_id);

      if (!error) {
        toast.success("Thank you for your rating!");
        setRatingOrder(null);
      } else {
        toast.error("Failed to submit rating.");
      }
    }
    setIsSubmittingRating(false);
  };

  return (
    <DashboardLayout role="buyer">
      <div className="mb-8">
        <h1 className="text-2xl font-display font-bold flex items-center gap-2">My Orders</h1>
        <p className="text-muted-foreground">Track your purchased crops in real-time. (Real Database active)</p>
      </div>
      <div className="bg-card rounded-xl border p-6">
        {orders.length === 0 ? (
          <div className="text-center text-muted-foreground py-8">You haven't bought anything yet! Head to the Marketplace to buy crops.</div>
        ) : (
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b">
                <th className="py-3 px-2">Order ID</th>
                <th className="py-3 px-2">Crop</th>
                <th className="py-3 px-2">Qty</th>
                <th className="py-3 px-2">Amount</th>
                <th className="py-3 px-2">Status</th>
                <th className="py-3 px-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-b hover:bg-muted/20">
                  <td className="py-3 px-2 font-medium" title={o.id}>{o.id.split('-')[0]}...</td>
                  <td className="py-3 px-2">{o.crop_name}</td>
                  <td className="py-3 px-2">{o.qty} kg</td>
                  <td className="py-3 px-2">₹{o.amount}</td>
                  <td className="py-3 px-2">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      o.status === 'Delivered' ? 'bg-green-100 text-green-700' : 
                      o.status === 'Paid' ? 'bg-blue-100 text-blue-700' :
                      o.status === 'In Transit' ? 'bg-orange-100 text-orange-700' :
                      'bg-yellow-100 text-yellow-700'
                    }`}>{o.status}</span>
                  </td>
                  <td className="py-3 px-2">
                    {o.status === 'In Transit' && (
                      <button onClick={() => markDelivered(o.id)} className="text-xs text-green-600 hover:underline">
                        Confirm Received
                      </button>
                    )}
                    {o.status === 'Delivered' && (
                      <button onClick={() => setRatingOrder(o)} className="text-xs text-primary hover:underline flex items-center gap-1">
                        <Star className="h-3 w-3" /> Rate Product
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Rating Dialog */}
      <Dialog open={!!ratingOrder} onOpenChange={(open) => !open && setRatingOrder(null)}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Rate {ratingOrder?.crop_name}</DialogTitle>
          </DialogHeader>
          <div className="py-6 flex flex-col items-center gap-4">
            <p className="text-sm text-muted-foreground">How was the quality of this crop?</p>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  onClick={() => setCurrentRating(star)}
                  className="transition-transform active:scale-90"
                >
                  <Star
                    className={`h-8 w-8 ${
                      star <= currentRating ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground opacity-30"
                    }`}
                  />
                </button>
              ))}
            </div>
            <p className="text-lg font-bold">{currentRating} Stars</p>
            <Button 
              onClick={handleRateCrop} 
              className="w-full mt-4" 
              disabled={isSubmittingRating}
            >
              {isSubmittingRating ? "Submitting..." : "Submit Rating"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
