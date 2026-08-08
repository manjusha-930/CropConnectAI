import { Link, useLocation, useNavigate } from "react-router-dom";
import { Sprout, LayoutDashboard, Wheat, ShoppingCart, Brain, MessageSquare, BarChart3, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import LanguageSelector from "./LanguageSelector";
import { supabase } from "@/integrations/supabase/client";
interface SidebarItem {
  icon: React.ElementType;
  label: string;
  href: string;
}

const farmerLinks: SidebarItem[] = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/farmer" },
  { icon: Wheat, label: "My Crops", href: "/farmer/crops" },
  { icon: ShoppingCart, label: "Orders", href: "/farmer/orders" },
  { icon: Brain, label: "AI Predictions", href: "/ai-predict" },
  { icon: MessageSquare, label: "Messages", href: "/farmer/messages" },
];

const buyerLinks: SidebarItem[] = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/buyer" },
  { icon: Wheat, label: "Marketplace", href: "/buyer/marketplace" },
  { icon: ShoppingCart, label: "My Orders", href: "/buyer/orders" },
  { icon: Brain, label: "AI Predictions", href: "/ai-predict" },
  { icon: MessageSquare, label: "Messages", href: "/buyer/messages" },
];

const adminLinks: SidebarItem[] = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/admin" },
  { icon: Wheat, label: "Listings", href: "/admin/listings" },
  { icon: ShoppingCart, label: "Transactions", href: "/admin/transactions" },
  { icon: BarChart3, label: "Analytics", href: "/admin/analytics" },
  { icon: Brain, label: "AI Predictions", href: "/ai-predict" },
];

export default function DashboardSidebar({ role }: { role: "farmer" | "buyer" | "admin" }) {
  const location = useLocation();
  const navigate = useNavigate();
  const links = role === "farmer" ? farmerLinks : role === "buyer" ? buyerLinks : adminLinks;

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    localStorage.removeItem("userRole");
    navigate("/auth", { replace: true });
  };

  return (
    <aside className="fixed left-0 top-0 h-screen w-64 bg-sidebar text-sidebar-foreground flex flex-col z-40">
      <div className="p-6 border-b border-sidebar-border">
        <Link to="/" className="flex items-center gap-2">
          <Sprout className="h-7 w-7 text-sidebar-primary" />
          <span className="text-lg font-display font-bold">CropConnect</span>
        </Link>
        <span className="text-xs text-sidebar-foreground/60 capitalize mt-1 block">{role} Portal</span>
      </div>

      <nav className="flex-1 p-4 space-y-1">
        {links.map((link) => {
          const isActive = location.pathname === link.href;
          return (
            <Link
              key={link.href}
              to={link.href}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
              )}
            >
              <link.icon className="h-5 w-5" />
              {link.label}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-sidebar-border">
        <button
          onClick={handleSignOut}
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground transition-colors"
        >
          <LogOut className="h-5 w-5" />
          Sign Out
        </button>
      </div>
    </aside>
  );
}
