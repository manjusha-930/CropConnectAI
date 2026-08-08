import { useState, useEffect } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { Plus, Leaf, Edit2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export default function FarmerCrops() {
  const [crops, setCrops] = useState<any[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  
  // Form state
  const [formData, setFormData] = useState({
    name: "",
    price: "",
    stock: "",
    quality: "Premium",
    unit: "kg",
    location: "Farm Valley"
  });

  useEffect(() => {
    const initData = async () => {
      // 1. Get User
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) {
        window.location.href = "/auth";
        return;
      }
      setUser(authData.user);

      // 2. Fetch Crops only for this user
      const { data, error } = await supabase
        .from('crops')
        .select('*')
        .eq('farmer_id', authData.user.id)
        .order('created_at', { ascending: false });
      
      if (data && !error) setCrops(data);
    };
    initData();

    // 3. Subscribe to real-time changes
    const channel = supabase.channel('crops-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crops' }, (payload) => {
        // Only react if we have a user and the payload relates to them
        const getFarmerId = async () => {
           const { data: u } = await supabase.auth.getUser();
           if (!u.user) return;
           
           if (payload.eventType === 'INSERT' && payload.new.farmer_id === u.user.id) {
             setCrops(prev => [payload.new, ...prev]);
           } else if (payload.eventType === 'UPDATE' && payload.new.farmer_id === u.user.id) {
             setCrops(prev => prev.map(c => c.id === payload.new.id ? payload.new : c));
           } else if (payload.eventType === 'DELETE') {
             // DELETE payload only has old.id, so we just filter it out blindly
             setCrops(prev => prev.filter(c => c.id !== payload.old.id));
           }
        };
        getFarmerId();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  const openAddDialog = () => {
    setEditingId(null);
    setFormData({ name: "", price: "", stock: "", quality: "Premium", unit: "kg", location: "Farm Valley" });
    setOpen(true);
  };

  const openEditDialog = (crop: any) => {
    setEditingId(crop.id);
    setFormData({
      name: crop.name,
      price: crop.price.toString(),
      stock: crop.stock.toString(),
      quality: crop.quality,
      unit: crop.unit,
      location: crop.location
    });
    setOpen(true);
  };

    const [imageFile, setImageFile] = useState<File | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setIsAdding(true);
    
    // Simple icon matching based on name keywords
    const lowerName = formData.name.toLowerCase();
    let iconOrUrl = "🌾";
    if (lowerName.includes("rice")) iconOrUrl = "🍚";
    else if (lowerName.includes("corn")) iconOrUrl = "🌽";
    else if (lowerName.includes("tomato")) iconOrUrl = "🍅";
    else if (lowerName.includes("potato")) iconOrUrl = "🥔";
    else if (lowerName.includes("chilli") || lowerName.includes("pepper")) iconOrUrl = "🌶️";

    // Handle Image Upload
    if (imageFile) {
      const fileExt = imageFile.name.split('.').pop();
      const fileName = `${Math.random()}.${fileExt}`;
      const filePath = `${user.id}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('crop-images')
        .upload(filePath, imageFile);

      if (uploadError) {
        toast.error("Error uploading image");
        console.error(uploadError);
      } else {
        const { data: { publicUrl } } = supabase.storage
          .from('crop-images')
          .getPublicUrl(filePath);
        iconOrUrl = publicUrl;
      }
    }
    
    if (editingId) {
      // UPDATE existing crop
      const updateData: any = {
        name: formData.name,
        location: formData.location,
        price: Number(formData.price),
        unit: formData.unit,
        quality: formData.quality,
        stock: Number(formData.stock),
      };
      if (imageFile) updateData.image = iconOrUrl; // only update image if a new one was uploaded

      const { error } = await supabase.from('crops').update(updateData).eq('id', editingId);

      setIsAdding(false);
      setImageFile(null);
      if (error) {
        toast.error("Failed to update crop");
        console.error(error);
      } else {
        toast.success(`${formData.name} updated successfully!`);
        setOpen(false);
      }
    } else {
      // INSERT new crop
      const { error } = await supabase.from('crops').insert({
        name: formData.name,
        farmer_id: user.id,
        farmer_name: user.user_metadata?.name || "Unknown Farmer",
        location: formData.location,
        price: Number(formData.price),
        unit: formData.unit,
        quality: formData.quality,
        stock: Number(formData.stock),
        image: iconOrUrl
      });

      setIsAdding(false);
      setImageFile(null);
      if (error) {
        toast.error("Failed to add crop");
        console.error(error);
      } else {
        toast.success(`${formData.name} listed successfully!`);
        setOpen(false);
      }
    }
  };

  const handleDelete = async (id: string) => {
    await supabase.from('crops').delete().eq('id', id);
    toast.success("Crop deleted");
  };

  return (
    <DashboardLayout role="farmer">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground">My Crops</h1>
          <p className="text-muted-foreground">Manage your current plantings and track yields (Real Database).</p>
        </div>
        
        <Dialog open={open} onOpenChange={setOpen}>
          <Button onClick={openAddDialog} className="bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-2">
            <Plus className="h-4 w-4" />
            Add Crop Listing
          </Button>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>{editingId ? "Edit Crop" : "Add a New Crop"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="image">Crop Image (Optional)</Label>
                <Input id="image" type="file" accept="image/*" onChange={e => e.target.files && setImageFile(e.target.files[0])} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="name">Crop Name</Label>
                <Input id="name" required placeholder="e.g. Organic Wheat" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="price">Price (₹)</Label>
                  <Input id="price" type="number" required placeholder="e.g. 250" value={formData.price} onChange={e => setFormData({...formData, price: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="stock">Available Stock</Label>
                  <Input id="stock" type="number" required placeholder="e.g. 500" value={formData.stock} onChange={e => setFormData({...formData, stock: e.target.value})} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="unit">Unit</Label>
                  <select id="unit" className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm" value={formData.unit} onChange={e => setFormData({...formData, unit: e.target.value})}>
                    <option value="kg">kg</option>
                    <option value="quintal">quintal</option>
                    <option value="ton">ton</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="quality">Quality</Label>
                  <select id="quality" className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm" value={formData.quality} onChange={e => setFormData({...formData, quality: e.target.value})}>
                    <option value="Premium">Premium</option>
                    <option value="Good">Good</option>
                    <option value="Average">Average</option>
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="location">Location</Label>
                <Input id="location" required placeholder="e.g. Nashik, Maharashtra" value={formData.location} onChange={e => setFormData({...formData, location: e.target.value})} />
              </div>
              <Button type="submit" className="w-full mt-4" disabled={isAdding}>
                {isAdding ? "Saving..." : editingId ? "Save Changes" : "List Crop"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {crops.length === 0 ? (
        <div className="text-center p-12 bg-card rounded-xl border border-border">
          <p className="text-muted-foreground">You have no crops listed. Click "Add Crop Listing" to start selling!</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {crops.map(crop => (
            <div key={crop.id} className="bg-card border border-border rounded-xl p-5 card-hover relative overflow-hidden">
              <div className="flex justify-between items-start mb-4">
                <div className="flex items-center gap-3">
                  <div className="bg-primary/10 p-2 rounded-lg text-2xl h-12 w-12 flex items-center justify-center overflow-hidden">
                    {crop.image?.startsWith('http') ? (
                      <img src={crop.image} alt={crop.name} className="h-full w-full object-cover" />
                    ) : (
                      crop.image || <Leaf className="h-6 w-6 text-primary" />
                    )}
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-lg">{crop.name}</h3>
                    <p className="text-xs text-muted-foreground truncate w-32">ID: {crop.id.split('-')[0]}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <div className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider h-fit mt-1 ${
                    crop.status === "Approved" ? "bg-green-500/10 text-green-500 border border-green-500/20" : 
                    crop.status === "Rejected" ? "bg-red-500/10 text-red-500 border border-red-500/20" : 
                    "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                  }`}>
                    {crop.status || "Pending"}
                  </div>
                  <button onClick={() => openEditDialog(crop)} className="text-muted-foreground hover:text-primary transition-colors p-1"><Edit2 className="h-4 w-4" /></button>
                  <button onClick={() => handleDelete(crop.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>

              <div className="space-y-3 mt-4">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Stock Available</span>
                  <span className="font-bold text-primary">{crop.stock} {crop.unit}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Price</span>
                  <span className="font-medium">₹{crop.price} / {crop.unit}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Quality</span>
                  <span className="font-medium">{crop.quality}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Location</span>
                  <span className="font-medium">{crop.location}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
