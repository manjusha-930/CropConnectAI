import { ReactNode, useEffect } from "react";
import DashboardSidebar from "./DashboardSidebar";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

import LanguageSelector from "./LanguageSelector";

export default function DashboardLayout({
  children,
  role,
}: {
  children: ReactNode;
  role: "farmer" | "buyer" | "admin";
}) {
  useEffect(() => {
    // Save the user's current role so shared pages (like AI Predict) know which sidebar to show
    localStorage.setItem("userRole", role);

    const checkBlockStatus = async () => {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) return;
      
      const { data } = await supabase.from('blocked_users').select('*').eq('user_id', authData.user.id).single();
      if (data) {
        await supabase.auth.signOut();
        toast({ title: "Account Suspended", description: "You have been blocked by an administrator.", variant: "destructive" });
        window.location.href = "/auth";
      }
    };
    checkBlockStatus();
  }, [role]);

  return (
    <div className="min-h-screen bg-background relative">
      <div className="fixed top-4 right-8 z-50">
        <LanguageSelector className="shadow-md" />
      </div>
      <DashboardSidebar role={role} />
      <main className="ml-64 p-8 pt-16">{children}</main>
    </div>
  );
}
