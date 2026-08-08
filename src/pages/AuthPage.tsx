import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Sprout, Mail, Lock, Eye, EyeOff, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

type Role = "farmer" | "buyer" | "admin";

export default function AuthPage() {
  const navigate = useNavigate();
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<Role>("farmer");
  const [isLoading, setIsLoading] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      if (isLogin) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: form.email,
          password: form.password,
        });

        if (error) {
          toast({ title: "Login Failed", description: error.message, variant: "destructive" });
        } else {
          const userRole = data.user?.user_metadata?.role || "farmer";
          localStorage.setItem("userRole", userRole);
          toast({ title: "Welcome back!", description: "Logging you in..." });
          navigate(`/${userRole}`);
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
          options: {
            data: { name: form.name, role: role }
          }
        });

        if (error) {
          toast({ title: "Signup Failed", description: error.message, variant: "destructive" });
        } else {
          localStorage.setItem("userRole", role);
          toast({ title: "Account Created!", description: "Check your email for confirmation or login now." });
          if (data.session) navigate(`/${role}`);
          else setIsLogin(true);
        }
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center p-6">
      <div className="w-full max-w-5xl bg-white rounded-3xl shadow-xl overflow-hidden flex flex-col md:flex-row border border-slate-200">
        
        {/* Left Side: Brand & Visual */}
        <div className="w-full md:w-1/2 bg-[#1a4d2e] p-12 text-white flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-12">
              <Sprout className="h-8 w-8 text-[#4ade80]" />
              <span className="text-2xl font-bold tracking-tight">CropConnect AI</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-bold mb-6 leading-tight">
              {isLogin ? "Welcome back to your smart farm." : "Start your journey with smart agriculture."}
            </h1>
            <p className="text-emerald-100/80 text-lg max-w-md leading-relaxed">
              Empowering farmers with AI-driven insights and direct buyer connections for a sustainable future.
            </p>
          </div>
          
          <div className="hidden md:block">
            {/* Visual spacer or additional context can go here */}
          </div>
        </div>

        {/* Right Side: Form */}
        <div className="w-full md:w-1/2 p-8 md:p-16 bg-white">
          <div className="max-w-sm mx-auto">
            <h2 className="text-3xl font-bold text-slate-900 mb-2">
              {isLogin ? "Sign In" : "Sign Up"}
            </h2>
            <p className="text-slate-500 mb-10">
              {isLogin ? "Enter your email and password to continue" : "Create an account to start trading today"}
            </p>

            <form onSubmit={handleSubmit} className="space-y-6">
              {!isLogin && (
                <div className="space-y-6">
                  <div className="space-y-2">
                    <Label className="text-sm font-semibold text-slate-700">I am a</Label>
                    <div className="flex gap-2 p-1 bg-slate-100 rounded-xl">
                      {(["farmer", "buyer", "admin"] as Role[]).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setRole(r)}
                          className={`flex-1 py-2 text-sm font-bold rounded-lg transition-all ${
                            role === r 
                              ? "bg-white text-[#1a4d2e] shadow-sm" 
                              : "text-slate-500 hover:text-slate-700"
                          }`}
                        >
                          {r.charAt(0).toUpperCase() + r.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="name">Full Name</Label>
                    <Input
                      id="name"
                      placeholder="John Doe"
                      className="rounded-xl h-12 border-slate-200 focus:ring-[#1a4d2e]"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      required
                    />
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="email">Email Address</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="name@company.com"
                    className="pl-10 rounded-xl h-12 border-slate-200 focus:ring-[#1a4d2e]"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    className="pl-10 rounded-xl h-12 border-slate-200 focus:ring-[#1a4d2e]"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <Button 
                type="submit" 
                className="w-full h-12 rounded-xl bg-[#1a4d2e] hover:bg-[#143d24] text-white font-bold text-lg shadow-lg shadow-emerald-900/20"
                disabled={isLoading}
              >
                {isLoading ? "Please wait..." : isLogin ? "Sign In" : "Sign Up"}
              </Button>
            </form>

            <div className="mt-8 text-center">
              <p className="text-slate-500">
                {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
                <button
                  type="button"
                  onClick={() => setIsLogin(!isLogin)}
                  className="text-[#1a4d2e] font-bold hover:underline"
                >
                  {isLogin ? "Create Account" : "Sign In"}
                </button>
              </p>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
