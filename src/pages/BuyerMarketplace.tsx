import { useState, useEffect } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { Search, MapPin, Filter, ShoppingCart, Star, BadgeCheck, ShoppingBag, Trash2, Plus, Minus, CheckCircle2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

declare global {
  interface Window {
    Razorpay: any;
  }
}

const RAZORPAY_KEY = import.meta.env.VITE_RAZORPAY_KEY_ID as string;

const locations = ["All", "Punjab", "Haryana", "Maharashtra", "Rajasthan", "Karnataka", "UP"];
const cropTypes = ["All", "Grains", "Vegetables", "Fruits", "Cash Crops"];

export default function BuyerMarketplace() {
  const [search, setSearch] = useState("");
  const [selectedLocation, setSelectedLocation] = useState("All");
  const [crops, setCrops] = useState<any[]>([]);
  
  // Buy Dialog State
  const [selectedCrop, setSelectedCrop] = useState<any | null>(null);
  const [buyQuantity, setBuyQuantity] = useState<string>("10");
  const [isBuying, setIsBuying] = useState(false);

  // Cart State
  const [cart, setCart] = useState<any[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);

  const [user, setUser] = useState<any>(null);

  // Payment State
  const [showPayment, setShowPayment] = useState(false);
  const [paymentStep, setPaymentStep] = useState<'method' | 'processing' | 'success'>('method');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card'>('upi');
  const [pendingPurchaseData, setPendingPurchaseData] = useState<any>(null);

  useEffect(() => {
    // 1. Fetch initial data and user
    const initData = async () => {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) {
        window.location.href = "/auth";
        return;
      }
      setUser(authData.user);

      const { data, error } = await supabase.from('crops').select('*').order('created_at', { ascending: false });
      if (data && !error) {
        setCrops(data);
      }
    };
    initData();

    // 2. Subscribe to realtime changes on 'crops' table
    const channel = supabase
      .channel('schema-db-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'crops' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setCrops((prev) => [payload.new, ...prev]);
          } else if (payload.eventType === 'UPDATE') {
            setCrops((prev) => prev.map(c => c.id === payload.new.id ? payload.new : c));
          } else if (payload.eventType === 'DELETE') {
            setCrops((prev) => prev.filter(c => c.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const handleBuySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCrop || !user) return;
    
    const qty = Number(buyQuantity);
    if (qty <= 0) {
      toast.error("Quantity must be greater than zero.");
      return;
    }
    if (qty > selectedCrop.stock) {
      toast.error(`Only ${selectedCrop.stock} ${selectedCrop.unit} available.`);
      return;
    }

    // Calculate total amount
    let totalAmount = selectedCrop.price * qty;
    if (selectedCrop.unit === 'quintal') {
      totalAmount = selectedCrop.price * (qty / 100);
    }

    // Set pending data
    const purchaseData = {
      items: [{
        crop_id: selectedCrop.id,
        crop_name: selectedCrop.name,
        farmer_id: selectedCrop.farmer_id,
        farmer_name: selectedCrop.farmer_name,
        qty: qty,
        amount: totalAmount,
        unit: selectedCrop.unit,
        current_stock: selectedCrop.stock
      }],
      total: totalAmount
    };
    
    setPendingPurchaseData(purchaseData);
    setSelectedCrop(null);
    
    // Trigger Razorpay directly
    initiateRazorpay(purchaseData);
  };

  const initiateRazorpay = async (data: any) => {
    if (!data || !user) return;
    
    if (!window.Razorpay) {
      toast.error("Razorpay SDK failed to load. Please check your internet connection.");
      return;
    }

    const options = {
      key: RAZORPAY_KEY || "rzp_test_SoNELT366JGBw9",
      amount: Math.round(data.total * 100),
      currency: "INR",
      name: "Crop Connect AI",
      description: `Payment for ${data.items.length} items`,
      image: "/logo.png",
      handler: async function (response: any) {
        setShowPayment(true);
        setPaymentStep('processing');
        
        let hasError = false;
        for (const item of data.items) {
          const { error: stockError } = await supabase.from('crops')
            .update({ stock: item.current_stock - item.qty })
            .eq('id', item.crop_id);
            
          if (stockError) {
            toast.error(`Stock update failed for ${item.crop_name}`);
            hasError = true;
            continue;
          }

          const { error: orderError } = await supabase.from('orders').insert({
            crop_id: item.crop_id,
            crop_name: item.crop_name,
            buyer_id: user.id,
            buyer_name: user.user_metadata?.name || "Unknown Buyer",
            farmer_id: item.farmer_id,
            farmer_name: item.farmer_name ?? null,
            qty: item.qty,
            amount: item.amount,
            status: "Paid",
          });

          if (orderError) {
            toast.error(`Order creation failed for ${item.crop_name}`);
            hasError = true;
          }
        }

        if (!hasError) {
          setPaymentStep('success');
          if (cart.length > 0 && data.items.length > 1) {
            setCart([]);
          }
        } else {
          setShowPayment(false);
          toast.error("Order creation failed after payment. Please contact support.");
        }
      },
      prefill: {
        name: user.user_metadata?.name || "",
        email: user.email || "",
      },
      theme: {
        color: "#166534",
      },
      modal: {
        ondismiss: function() {
          setShowPayment(false);
        }
      }
    };

    const rzp = new window.Razorpay(options);
    rzp.open();
  };

  const handleCartCheckoutClick = () => {
    if (!user || cart.length === 0) return;
    
    const items = cart.map(item => {
      let totalAmount = item.crop.price * item.qty;
      if (item.crop.unit === 'quintal') {
        totalAmount = item.crop.price * (item.qty / 100);
      }
      return {
        crop_id: item.crop.id,
        crop_name: item.crop.name,
        farmer_id: item.crop.farmer_id,
        farmer_name: item.crop.farmer_name,
        qty: item.qty,
        amount: totalAmount,
        unit: item.crop.unit,
        current_stock: item.crop.stock
      };
    });

    const total = items.reduce((sum, item) => sum + item.amount, 0);
    const purchaseData = { items, total };

    setPendingPurchaseData(purchaseData);
    setIsCartOpen(false);
    initiateRazorpay(purchaseData);
  };

  const addToCart = (crop: any) => {
    setCart(prev => {
      const existing = prev.find(item => item.crop.id === crop.id);
      if (existing) {
        return prev.map(item => item.crop.id === crop.id ? { ...item, qty: item.qty + 10 } : item);
      } else {
        return [...prev, { crop, qty: 10 }];
      }
    });
    toast.success(`Added ${crop.name} to cart!`);
  };

  const removeFromCart = (cropId: string) => {
    setCart(prev => prev.filter(item => item.crop.id !== cropId));
  };

  const updateCartQty = (cropId: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.crop.id === cropId) {
        const newQty = Math.max(1, item.qty + delta);
        return { ...item, qty: Math.min(newQty, item.crop.stock) };
      }
      return item;
    }));
  };

  // Checkout handled via handleCartCheckoutClick

  const filtered = crops.filter((c) => {
    const matchSearch = c.name.toLowerCase().includes(search.toLowerCase());
    const matchLocation = selectedLocation === "All" || c.location === selectedLocation;
    const isNotRejected = c.status !== "Rejected";
    return matchSearch && matchLocation && isNotRejected;
  });

  return (
    <DashboardLayout role="buyer">
      <div className="mb-8 flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
            Live Marketplace
            <span className="flex h-3 w-3 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span>
            </span>
          </h1>
          <p className="text-muted-foreground mt-1">Welcome back, {user?.user_metadata?.name || 'Buyer'}! Browse fresh crops. Stocks update in real-time as others purchase.</p>
        </div>
        <Button onClick={() => setIsCartOpen(true)} className="relative" variant="outline">
          <ShoppingBag className="h-5 w-5 mr-2" />
          My Cart
          {cart.length > 0 && (
            <span className="absolute -top-2 -right-2 bg-primary text-primary-foreground text-xs font-bold rounded-full h-6 w-6 flex items-center justify-center animate-in zoom-in">
              {cart.length}
            </span>
          )}
        </Button>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-card rounded-xl border border-border p-4 mb-6 flex flex-wrap gap-4 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search crops..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-muted-foreground" />
          <select
            value={selectedLocation}
            onChange={(e) => setSelectedLocation(e.target.value)}
            className="border border-input rounded-lg px-3 py-2 text-sm bg-background text-foreground"
          >
            {locations.map((loc) => (
              <option key={loc} value={loc}>{loc}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <select className="border border-input rounded-lg px-3 py-2 text-sm bg-background text-foreground">
            {cropTypes.map((type) => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Buy Dialog */}
      <Dialog open={!!selectedCrop} onOpenChange={(open) => !open && setSelectedCrop(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Purchase {selectedCrop?.name}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleBuySubmit} className="space-y-4 mt-4">
            <div className="flex justify-between text-sm p-3 bg-muted rounded-lg mb-4">
              <div>
                <p className="text-muted-foreground">Price</p>
                <p className="font-semibold text-foreground">₹{selectedCrop?.price} / {selectedCrop?.unit}</p>
              </div>
              <div className="text-right">
                <p className="text-muted-foreground">Available</p>
                <p className="font-semibold text-primary">{selectedCrop?.stock} {selectedCrop?.unit}</p>
              </div>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="qty">Quantity to Buy ({selectedCrop?.unit})</Label>
              <Input 
                id="qty" 
                type="number" 
                required 
                min="1" 
                max={selectedCrop?.stock}
                value={buyQuantity} 
                onChange={e => setBuyQuantity(e.target.value)} 
              />
            </div>
            
            <div className="pt-4 border-t border-border flex justify-between items-center">
              <span className="font-medium text-foreground">Total Amount:</span>
              <span className="text-xl font-bold text-primary">
                ₹{selectedCrop && (selectedCrop.unit === 'quintal' 
                  ? (selectedCrop.price * (Number(buyQuantity) / 100)).toFixed(2)
                  : (selectedCrop.price * Number(buyQuantity)).toFixed(2)
                )}
              </span>
            </div>

            <Button type="submit" className="w-full mt-2">
              Proceed to Payment
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Cart Dialog */}
      <Dialog open={isCartOpen} onOpenChange={setIsCartOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-primary" /> 
              Your Shopping Cart
            </DialogTitle>
          </DialogHeader>
          <div className="mt-4 max-h-[60vh] overflow-y-auto space-y-4 pr-2">
            {cart.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <ShoppingBag className="h-12 w-12 mx-auto mb-3 opacity-20" />
                <p>Your cart is empty</p>
              </div>
            ) : (
              cart.map((item, idx) => (
                <div key={idx} className="flex gap-4 p-3 bg-muted/50 rounded-lg border border-border items-center">
                  <div className="h-16 w-16 bg-primary/10 rounded-md overflow-hidden flex-shrink-0 flex items-center justify-center text-2xl">
                    {item.crop.image?.startsWith('http') ? (
                      <img src={item.crop.image} alt={item.crop.name} className="h-full w-full object-cover" />
                    ) : (
                      item.crop.image || '🌾'
                    )}
                  </div>
                  <div className="flex-1">
                    <h4 className="font-semibold text-foreground">{item.crop.name}</h4>
                    <p className="text-xs text-muted-foreground">₹{item.crop.price} / {item.crop.unit}</p>
                    <div className="flex items-center gap-2 mt-2">
                      <Button size="icon" variant="outline" className="h-6 w-6 rounded-full" onClick={() => updateCartQty(item.crop.id, -1)}>
                        <Minus className="h-3 w-3" />
                      </Button>
                      <span className="text-sm font-medium w-8 text-center">{item.qty}</span>
                      <Button size="icon" variant="outline" className="h-6 w-6 rounded-full" onClick={() => updateCartQty(item.crop.id, 1)}>
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  <div className="text-right flex flex-col justify-between h-full items-end gap-3">
                    <p className="font-bold text-primary">
                      ₹{item.crop.unit === 'quintal' ? (item.crop.price * (item.qty / 100)).toFixed(2) : (item.crop.price * item.qty).toFixed(2)}
                    </p>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => removeFromCart(item.crop.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
          {cart.length > 0 && (
            <div className="pt-4 border-t border-border mt-4">
              <div className="flex justify-between items-center mb-4">
                <span className="font-medium text-foreground">Total Cart Value:</span>
                <span className="text-xl font-bold text-primary">
                  ₹{cart.reduce((total, item) => {
                    if (item.crop.unit === 'quintal') {
                      return total + (item.crop.price * (item.qty / 100));
                    }
                    return total + (item.crop.price * item.qty);
                  }, 0).toFixed(2)}
                </span>
              </div>
              <Button onClick={handleCartCheckoutClick} className="w-full">
                Proceed to Checkout ({cart.length} items)
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Secure Payment Gateway Simulation */}
      <Dialog open={showPayment} onOpenChange={(open) => {
        if (!open && paymentStep !== 'processing') setShowPayment(false);
      }}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BadgeCheck className="h-5 w-5 text-primary" />
              Secure Checkout
            </DialogTitle>
          </DialogHeader>

          {paymentStep === 'processing' && (
            <div className="py-12 flex flex-col items-center justify-center space-y-6">
              <div className="relative">
                <div className="h-20 w-20 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
                <CheckCircle2 className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-8 w-8 text-primary animate-pulse" />
              </div>
              <div className="text-center space-y-2">
                <h3 className="text-xl font-display font-bold">Verifying Transaction</h3>
                <p className="text-sm text-muted-foreground">Finalizing your order in our database...</p>
              </div>
            </div>
          )}

          {paymentStep === 'success' && (
            <div className="py-8 flex flex-col items-center justify-center space-y-6">
              <div className="h-20 w-20 rounded-full bg-green-500/10 flex items-center justify-center scale-in">
                <CheckCircle2 className="h-12 w-12 text-green-500" />
              </div>
              <div className="text-center space-y-2">
                <h3 className="text-2xl font-display font-bold text-foreground">Payment Successful!</h3>
                <p className="text-sm text-muted-foreground">Your order has been confirmed and the farmer has been notified.</p>
              </div>
              <div className="w-full p-4 bg-muted rounded-lg border border-border space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Transaction ID</span>
                  <span className="font-mono">TXN_{Math.random().toString(36).substr(2, 9).toUpperCase()}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Status</span>
                  <span className="text-green-600 font-bold">PAID</span>
                </div>
              </div>
              <Button onClick={() => setShowPayment(false)} className="w-full">
                Back to Marketplace
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Crop Grid */}
      {crops.length === 0 ? (
        <div className="text-center p-12 bg-card rounded-xl border border-border">
          <p className="text-muted-foreground">No crops available yet. Add some to the database!</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((crop) => (
            <div key={crop.id} className="bg-card rounded-xl border border-border overflow-hidden card-hover group transition-all duration-300">
              <div className="h-40 bg-primary/5 flex items-center justify-center text-6xl group-hover:scale-105 transition-transform duration-200 overflow-hidden">
                {crop.image?.startsWith('http') ? (
                  <img src={crop.image} alt={crop.name} className="h-full w-full object-cover" />
                ) : (
                  crop.image || '🌾'
                )}
              </div>
              <div className="p-5">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-display font-semibold text-card-foreground">{crop.name}</h3>
                  <div className="flex items-center gap-1">
                    {crop.status === "Approved" ? (
                      <>
                        <BadgeCheck className="h-4 w-4 text-primary" />
                        <span className="text-xs text-primary font-medium">Verified</span>
                      </>
                    ) : (
                      <>
                        <Clock className="h-4 w-4 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground font-medium">Unverified</span>
                      </>
                    )}
                  </div>
                </div>
                <p className="text-sm text-muted-foreground mb-1">by {crop.farmer_name}</p>
                <div className="flex items-center gap-2 text-sm text-muted-foreground mb-3">
                  <MapPin className="h-3.5 w-3.5" /> {crop.location}
                  <span className="text-border">•</span>
                  <Star className="h-3.5 w-3.5 text-secondary" /> {crop.rating}
                </div>
                <div className="flex items-center gap-2 mb-4">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    crop.quality === "Premium" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                  }`}>
                    {crop.quality} Quality
                  </span>
                  <span className={`text-xs font-bold ${crop.stock < 100 ? 'text-red-500 animate-pulse' : 'text-muted-foreground'}`}>
                    {crop.stock} {crop.unit} left
                  </span>
                </div>
                <div className="mt-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <p className="text-lg font-display font-bold text-primary">
                      ₹{crop.price}<span className="text-sm font-normal text-muted-foreground">/{crop.unit}</span>
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => addToCart(crop)}>
                      <ShoppingBag className="h-4 w-4 mr-1" /> Add to Cart
                    </Button>
                    <Button size="sm" className="flex-1" onClick={() => setSelectedCrop(crop)}>
                      <ShoppingCart className="h-4 w-4 mr-1" /> Buy Now
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
