import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useEffect, useState } from "react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { supabase } from "@/integrations/supabase/client";
import LandingPage from "./pages/LandingPage";
import AuthPage from "./pages/AuthPage";
import FarmerDashboard from "./pages/FarmerDashboard";
import BuyerDashboard from "./pages/BuyerDashboard";
import BuyerMarketplace from "./pages/BuyerMarketplace";
import AdminDashboard from "./pages/AdminDashboard";
import AIPredictPage from "./pages/AIPredictPage";
import FarmerCrops from "./pages/FarmerCrops";
import FarmerOrders from "./pages/FarmerOrders";
import FarmerMessages from "./pages/FarmerMessages";
import BuyerOrders from "./pages/BuyerOrders";
import BuyerMessages from "./pages/BuyerMessages";
import AdminListings from "./pages/AdminListings";
import AdminTransactions from "./pages/AdminTransactions";
import AdminAnalytics from "./pages/AdminAnalytics";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

type Role = "farmer" | "buyer" | "admin";

function ProtectedRoute({
  children,
  allowedRoles,
}: {
  children: JSX.Element;
  allowedRoles: Role[];
}) {
  const [isChecking, setIsChecking] = useState(true);
  const [isAllowed, setIsAllowed] = useState(false);
  const [redirectPath, setRedirectPath] = useState("/auth");

  useEffect(() => {
    const checkAccess = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user) {
        setIsAllowed(false);
        setRedirectPath("/auth");
        setIsChecking(false);
        return;
      }

      const userRole = (session.user.user_metadata?.role || "farmer") as Role;
      if (!allowedRoles.includes(userRole)) {
        setIsAllowed(false);
        setRedirectPath(`/${userRole}`);
        setIsChecking(false);
        return;
      }

      setIsAllowed(true);
      setIsChecking(false);
    };

    checkAccess();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        setIsAllowed(false);
        setRedirectPath("/auth");
        setIsChecking(false);
        return;
      }

      const userRole = (session.user.user_metadata?.role || "farmer") as Role;
      if (!allowedRoles.includes(userRole)) {
        setIsAllowed(false);
        setRedirectPath(`/${userRole}`);
        setIsChecking(false);
        return;
      }

      setIsAllowed(true);
      setIsChecking(false);
    });

    return () => subscription.unsubscribe();
  }, [allowedRoles]);

  if (isChecking) return null;
  if (!isAllowed) return <Navigate to={redirectPath} replace />;
  return children;
}

function AuthRoute({ children }: { children: JSX.Element }) {
  const [isChecking, setIsChecking] = useState(true);
  const [redirectPath, setRedirectPath] = useState<string | null>(null);

  useEffect(() => {
    const checkSession = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.user) {
        const userRole = (session.user.user_metadata?.role || "farmer") as Role;
        setRedirectPath(`/${userRole}`);
      } else {
        setRedirectPath(null);
      }
      setIsChecking(false);
    };

    checkSession();
  }, []);

  if (isChecking) return null;
  if (redirectPath) return <Navigate to={redirectPath} replace />;
  return children;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route
            path="/auth"
            element={
              <AuthRoute>
                <AuthPage />
              </AuthRoute>
            }
          />
          <Route
            path="/farmer"
            element={
              <ProtectedRoute allowedRoles={["farmer"]}>
                <FarmerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/farmer/crops"
            element={
              <ProtectedRoute allowedRoles={["farmer"]}>
                <FarmerCrops />
              </ProtectedRoute>
            }
          />
          <Route
            path="/farmer/orders"
            element={
              <ProtectedRoute allowedRoles={["farmer"]}>
                <FarmerOrders />
              </ProtectedRoute>
            }
          />
          <Route
            path="/farmer/messages"
            element={
              <ProtectedRoute allowedRoles={["farmer"]}>
                <FarmerMessages />
              </ProtectedRoute>
            }
          />
          <Route
            path="/buyer"
            element={
              <ProtectedRoute allowedRoles={["buyer"]}>
                <BuyerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/buyer/marketplace"
            element={
              <ProtectedRoute allowedRoles={["buyer"]}>
                <BuyerMarketplace />
              </ProtectedRoute>
            }
          />
          <Route
            path="/buyer/orders"
            element={
              <ProtectedRoute allowedRoles={["buyer"]}>
                <BuyerOrders />
              </ProtectedRoute>
            }
          />
          <Route
            path="/buyer/messages"
            element={
              <ProtectedRoute allowedRoles={["buyer"]}>
                <BuyerMessages />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/listings"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminListings />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/transactions"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminTransactions />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/analytics"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminAnalytics />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ai-predict"
            element={
              <ProtectedRoute allowedRoles={["farmer", "buyer", "admin"]}>
                <AIPredictPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
