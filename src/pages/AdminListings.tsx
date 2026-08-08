import { useState, useEffect } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { supabase } from "@/integrations/supabase/client";
import { Trash2, CheckCircle, Clock, Filter, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export default function AdminListings() {
  const [listings, setListings] = useState<any[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>("All");

  useEffect(() => {
    const fetchListings = async () => {
      const { data } = await supabase.from('crops').select('*').order('created_at', { ascending: false });
      if (data) setListings(data);
    };
    fetchListings();

    const channel = supabase.channel('admin-crops-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crops' }, (payload) => {
        if (payload.eventType === 'INSERT') {
          setListings(prev => [payload.new, ...prev]);
        } else if (payload.eventType === 'UPDATE') {
          setListings(prev => prev.map(c => c.id === payload.new.id ? payload.new : c));
        } else if (payload.eventType === 'DELETE') {
          setListings(prev => prev.filter(c => c.id !== payload.old.id));
        }
      })
      .subscribe();
      
    return () => { supabase.removeChannel(channel); };
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this listing permanently?")) return;
    const { error } = await supabase.from('crops').delete().eq('id', id);
    if (!error) {
      toast.success("Listing deleted successfully by Admin.");
    } else {
      toast.error("Failed to delete listing.");
    }
  };

  const handleApprove = async (id: string) => {
    const { error } = await supabase
      .from('crops')
      .update({ status: 'Approved' })
      .eq('id', id);
      
    if (!error) {
      toast.success("Crop listing approved and verified!");
    } else {
      toast.error("Failed to approve listing.");
    }
  };

  const handleReject = async (id: string) => {
    const { error } = await supabase
      .from('crops')
      .update({ status: 'Rejected' })
      .eq('id', id);
      
    if (!error) {
      toast.success("Listing rejected.");
    } else {
      toast.error("Failed to reject listing.");
    }
  };

  const filteredListings = listings.filter(l => 
    filterStatus === "All" || (l.status || "Pending") === filterStatus
  );

  return (
    <DashboardLayout role="admin">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            Platform Listings 
            <span className="flex h-3 w-3 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span>
            </span>
          </h1>
          <p className="text-muted-foreground">Manage and verify crops listed by farmers.</p>
        </div>

        <div className="flex items-center gap-2 bg-card p-1 rounded-lg border">
          <Button 
            variant={filterStatus === "All" ? "default" : "ghost"} 
            size="sm" 
            onClick={() => setFilterStatus("All")}
            className="text-xs h-8"
          >
            All
          </Button>
          <Button 
            variant={filterStatus === "Pending" ? "default" : "ghost"} 
            size="sm" 
            onClick={() => setFilterStatus("Pending")}
            className="text-xs h-8"
          >
            Pending
          </Button>
          <Button 
            variant={filterStatus === "Approved" ? "default" : "ghost"} 
            size="sm" 
            onClick={() => setFilterStatus("Approved")}
            className="text-xs h-8"
          >
            Approved
          </Button>
        </div>
      </div>
      
      <div className="bg-card p-6 rounded-xl border ai-glow">
        {filteredListings.length === 0 ? (
          <div className="text-center py-12">
            <Filter className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-20" />
            <p className="text-muted-foreground">No {filterStatus !== "All" ? filterStatus.toLowerCase() : ""} listings found.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredListings.map((l) => (
              <div key={l.id} className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 border rounded-lg hover:bg-muted/50 transition-colors gap-4">
                <div className="flex items-center gap-4">
                  <div className="bg-primary/10 rounded-lg text-2xl h-14 w-14 flex items-center justify-center overflow-hidden shrink-0 border border-primary/20">
                    {l.image?.startsWith('http') ? (
                      <img src={l.image} alt={l.name} className="h-full w-full object-cover" />
                    ) : (
                      l.image || '🌾'
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-foreground">{l.name}</h3>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                        l.status === "Approved" ? "bg-green-500/10 text-green-500 border border-green-500/20" : 
                        l.status === "Rejected" ? "bg-red-500/10 text-red-500 border border-red-500/20" : 
                        "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                      }`}>
                        {l.status || "Pending"}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground">By: {l.farmer_name} | Location: {l.location}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Stock: {l.stock} {l.unit} | Price: ₹{l.price}/{l.unit}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end border-t sm:border-0 pt-3 sm:pt-0">
                  {l.status !== 'Approved' && (
                    <Button 
                      size="sm" 
                      variant="outline"
                      onClick={() => handleApprove(l.id)} 
                      className="text-green-600 border-green-600/20 hover:bg-green-600/10 hover:text-green-600 h-9"
                    >
                      <CheckCircle className="h-4 w-4 mr-2" />
                      Approve
                    </Button>
                  )}
                  {l.status === 'Pending' && (
                    <Button 
                      size="sm" 
                      variant="outline"
                      onClick={() => handleReject(l.id)} 
                      className="text-amber-600 border-amber-600/20 hover:bg-amber-600/10 h-9"
                    >
                      <Clock className="h-4 w-4 mr-2" />
                      Reject
                    </Button>
                  )}
                  <Button 
                    size="sm" 
                    variant="ghost"
                    onClick={() => handleDelete(l.id)} 
                    className="text-red-500 hover:bg-red-500/10 hover:text-red-500 h-9"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
