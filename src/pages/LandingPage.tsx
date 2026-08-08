import { Link } from "react-router-dom";
import { Sprout, TrendingUp, Shield, Zap, ChevronRight, Leaf, BarChart3, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import heroImage from "@/assets/hero-farm.jpg";

const features = [
  {
    icon: TrendingUp,
    title: "AI Price Prediction",
    description: "Get accurate crop price forecasts powered by machine learning to maximize your profits.",
  },
  {
    icon: Leaf,
    title: "Direct Farm-to-Buyer",
    description: "Eliminate middlemen and connect directly with buyers for fair, transparent pricing.",
  },
  {
    icon: BarChart3,
    title: "Smart Analytics",
    description: "Real-time dashboards with sales trends, market insights, and performance metrics.",
  },
  {
    icon: Shield,
    title: "Quality Assurance",
    description: "AI-powered crop quality detection ensures trust and transparency in every transaction.",
  },
];

// Dynamic stats fetched from Supabase
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

const initialStats = [
  { value: "0", label: "Active Farmers" },
  { value: "₹0", label: "Transactions" },
  { value: "0%", label: "Accuracy" },
  { value: "0", label: "Crop Types" },
];


import LanguageSelector from "@/components/LanguageSelector";

export default function LandingPage() {
  const [stats, setStats] = useState(initialStats);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [userRole, setUserRole] = useState<string | null>(null);

  useEffect(() => {
    const checkUser = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      setCurrentUser(session?.user ?? null);
      setUserRole(session?.user?.user_metadata?.role || localStorage.getItem("userRole"));
    };
    checkUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setCurrentUser(session?.user ?? null);
      setUserRole(session?.user?.user_metadata?.role || localStorage.getItem("userRole"));
    });
    const fetchStats = async () => {
      // Active Farmers count
      const { count: farmerCount } = await supabase.from('users').select('*', { count: 'exact', head: true }).eq('role', 'farmer');
      // Total transaction amount
      const { data: orders } = await supabase.from('orders').select('amount');
      const totalAmount = orders?.reduce((sum, o) => sum + Number(o.amount), 0) || 0;
      // Accuracy placeholder
      const { data: accuracyData } = await supabase.from('ai_metrics').select('accuracy').limit(1).single();
      const accuracy = accuracyData?.accuracy ?? 0;
      // Crop Types distinct count
      const { count: cropTypesCount } = await supabase.from('crops').select('crop_name', { count: 'exact', head: true }).distinct();

      setStats([
        { value: `${farmerCount ?? 0}+`, label: "Active Farmers" },
        { value: `₹${(totalAmount / 1e7).toFixed(2)}Cr+`, label: "Transactions" },
        { value: `${accuracy}%`, label: "Accuracy" },
        { value: `${cropTypesCount}+`, label: "Crop Types" },
      ]);
    };

    fetchStats();

    const farmerChannel = supabase.channel('dashboard-farmers')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, fetchStats)
      .subscribe();
    const ordersChannel = supabase.channel('dashboard-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, fetchStats)
      .subscribe();
    const cropsChannel = supabase.channel('dashboard-crops')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'crops' }, fetchStats)
      .subscribe();
    const metricsChannel = supabase.channel('dashboard-metrics')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ai_metrics' }, fetchStats)
      .subscribe();

    return () => {
      supabase.removeChannel(farmerChannel);
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(cropsChannel);
      supabase.removeChannel(metricsChannel);
      subscription.unsubscribe();
    };
  }, []);

  return (
    <div className="min-h-screen bg-background">
      {/* Navbar */}
      <nav className="fixed top-0 w-full z-50 glass-panel">
        <div className="container mx-auto flex items-center justify-between h-16 px-4">
          <Link to="/" className="flex items-center gap-2">
            <Sprout className="h-7 w-7 text-primary" />
            <span className="text-xl font-display font-bold text-foreground">CropConnect</span>
          </Link>
          <div className="hidden md:flex items-center gap-6">
            <div className="w-40 mr-4">
              <LanguageSelector className="bg-background/50 border-border/50 backdrop-blur-md mb-0 py-1.5" />
            </div>
            <a href="#features" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Features</a>
            <a href="#how-it-works" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">How it Works</a>
            
            {currentUser ? (
              <Link to={`/${userRole || 'farmer'}`}>
                <Button size="sm">Go to Dashboard</Button>
              </Link>
            ) : (
              <>
                <Link to="/auth">
                  <Button variant="ghost" size="sm">Log in</Button>
                </Link>
                <Link to="/auth?tab=register">
                  <Button size="sm">Get Started</Button>
                </Link>
              </>
            )}
          </div>
          <div className="md:hidden flex items-center gap-2">
            <div className="w-24">
              <LanguageSelector className="bg-background/50 border-border/50 backdrop-blur-md mb-0 py-1 px-2" />
            </div>
            <Link to={currentUser ? `/${userRole || 'farmer'}` : "/auth"}>
              <Button size="sm">{currentUser ? "Dashboard" : "Get Started"}</Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative pt-16 overflow-hidden">
        <div className="absolute inset-0">
          <img src={heroImage} alt="Smart farming landscape" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-r from-foreground/80 via-foreground/60 to-transparent" />
        </div>
        <div className="relative container mx-auto px-4 py-24 md:py-40">
          <div className="max-w-2xl animate-fade-in">
            <div className="inline-flex items-center gap-2 bg-accent/20 backdrop-blur-sm border border-accent/30 rounded-full px-4 py-1.5 mb-6">
              <Zap className="h-4 w-4 text-accent" />
              <span className="text-sm font-medium text-accent">AI-Powered Agriculture</span>
            </div>
            <h1 className="text-4xl md:text-6xl font-display font-bold text-background leading-tight mb-6">
              Sell Smarter,<br />
              <span className="text-secondary">Earn More.</span>
            </h1>
            <p className="text-lg text-background/80 mb-8 max-w-lg">
              Connect directly with buyers. Let AI predict the best prices and timing for your crops. No middlemen, maximum profit.
            </p>
            <div className="flex flex-wrap gap-4">
              <Link to="/auth?tab=register&role=farmer">
                <Button variant="hero" size="lg">
                  Start as Farmer <ChevronRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/auth?tab=register&role=buyer">
                <Button variant="heroOutline" size="lg">
                  Browse as Buyer
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="relative -mt-12 z-10">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {stats.map((stat) => (
              <div key={stat.label} className="glass-panel rounded-xl p-6 text-center animate-count-up">
                <p className="text-3xl font-display font-bold text-primary">{stat.value}</p>
                <p className="text-sm text-muted-foreground mt-1">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-24">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-display font-bold text-foreground mb-4">
              Powered by Intelligence
            </h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              Our platform combines cutting-edge AI with agricultural expertise to give you an unfair advantage.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, i) => (
              <div
                key={feature.title}
                className="bg-card rounded-xl p-6 card-hover border border-border"
                style={{ animationDelay: `${i * 100}ms` }}
              >
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                  <feature.icon className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-lg font-display font-semibold text-card-foreground mb-2">{feature.title}</h3>
                <p className="text-sm text-muted-foreground">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-24 bg-primary/5">
        <div className="container mx-auto px-4">
          <h2 className="text-3xl md:text-4xl font-display font-bold text-foreground mb-16 text-center">
            How It Works
          </h2>
          <div className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto">
            {[
              { step: "1", title: "List Your Crops", desc: "Add your harvest with photos, quantity, and location." },
              { step: "2", title: "AI Optimizes Price", desc: "Get real-time price predictions and best selling windows." },
              { step: "3", title: "Connect & Sell", desc: "Buyers find you directly. No middlemen, instant orders." },
            ].map((item) => (
              <div key={item.step} className="text-center">
                <div className="w-14 h-14 rounded-full bg-secondary flex items-center justify-center mx-auto mb-4">
                  <span className="text-xl font-display font-bold text-secondary-foreground">{item.step}</span>
                </div>
                <h3 className="text-lg font-display font-semibold text-foreground mb-2">{item.title}</h3>
                <p className="text-sm text-muted-foreground">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24">
        <div className="container mx-auto px-4">
          <div className="gradient-primary rounded-2xl p-12 md:p-16 text-center">
            <Users className="h-12 w-12 text-primary-foreground/60 mx-auto mb-6" />
            <h2 className="text-3xl md:text-4xl font-display font-bold text-primary-foreground mb-4">
              Join Thousands of Smart Farmers
            </h2>
            <p className="text-primary-foreground/80 max-w-lg mx-auto mb-8">
              Start selling your crops at the best price today. It's free to get started.
            </p>
            <Link to={currentUser ? `/${userRole || 'farmer'}` : "/auth?tab=register"}>
              <Button variant="hero" size="lg">
                {currentUser ? "Go to My Dashboard" : "Create Free Account"} <ChevronRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-12">
        <div className="container mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Sprout className="h-5 w-5 text-primary" />
            <span className="font-display font-semibold text-foreground">CropConnect</span>
          </div>
          <p className="text-sm text-muted-foreground">© 2026 CropConnect. AI-Enabled Direct Crop Marketing Platform.</p>
        </div>
      </footer>
    </div>
  );
}
