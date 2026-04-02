import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { GraduationCap } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const { toast } = useToast();
  const [, navigate] = useLocation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await login({ username, password });
      navigate("/");
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Đăng nhập thất bại",
        description: "Sai tên đăng nhập hoặc mật khẩu!",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#E4E4E4] p-4">
      <div className="bg-white rounded-3xl shadow-2xl flex overflow-hidden max-w-4xl w-full h-[550px]">
        <div className="w-1/2 bg-primary text-white p-10 flex flex-col justify-center hidden md:flex relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-br from-primary to-[#5b4eb8] opacity-90 z-0"></div>
          <div className="relative z-10">
            <div className="mb-6"><GraduationCap className="w-16 h-16" /></div>
            <h1 className="text-4xl font-bold mb-4">Arcaea</h1>
            <p className="opacity-90 mb-6">Nền tảng học tập & Tương tác trực tuyến.</p>
            <div className="bg-white/10 p-4 rounded-xl text-sm backdrop-blur-sm">
              <p className="font-bold mb-2">🔑 Tài khoản Demo:</p>
              <div className="flex justify-between mb-1"><span>Giáo viên (Admin):</span> <span className="font-mono">admin / 123</span></div>
              <div className="flex justify-between mb-1"><span>Giáo viên:</span> <span className="font-mono">gv1 / 123</span></div>
              <div className="flex justify-between"><span>Học sinh:</span> <span className="font-mono">hs1 / 123</span></div>
            </div>
          </div>
        </div>
        <div className="w-full md:w-1/2 p-10 flex flex-col justify-center bg-white">
          <h2 className="text-3xl font-bold mb-2 text-gray-900">Đăng nhập</h2>
          <p className="text-gray-500 mb-8">Chào mừng trở lại!</p>
          <form onSubmit={handleSubmit}>
            <div className="mb-4">
              <label className="block text-sm font-semibold mb-2 text-gray-700">Tên đăng nhập</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border bg-gray-50 focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
                required
                data-testid="input-username"
              />
            </div>
            <div className="mb-6">
              <label className="block text-sm font-semibold mb-2 text-gray-700">Mật khẩu</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border bg-gray-50 focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
                required
                data-testid="input-password"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-primary hover:bg-[#5b4eb8] text-white font-bold py-3 rounded-xl transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed"
              data-testid="btn-login"
            >
              {isLoading ? "Đang đăng nhập..." : "Đăng nhập"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
