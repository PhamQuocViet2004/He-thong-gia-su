import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { GraduationCap, ArrowRight, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Login() {
  const [isRegister, setIsRegister] = useState(false);

  // Login fields
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  // Register fields
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [titleRole, setTitleRole] = useState("student");

  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const { toast } = useToast();
  const [, navigate] = useLocation();

  const handleLogin = async (e: React.FormEvent) => {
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

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    let role = "student";
    let title = "";

    switch (titleRole) {
      case "student": role = "student"; title = "Học sinh"; break;
      case "tutor": role = "tutor"; title = "Sinh viên"; break;
      case "bachelor": role = "teacher"; title = "Cử nhân"; break;
      case "master": role = "teacher"; title = "Thạc sĩ"; break;
      case "phd": role = "teacher"; title = "Tiến sĩ"; break;
      case "professor": role = "teacher"; title = "Giáo sư"; break;
      case "teacher": role = "teacher"; title = "Giáo viên"; break;
      case "parent": role = "parent"; title = "Phụ huynh"; break;
      case "other": role = "student"; title = "Khác"; break;
    }

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          password,
          fullName,
          email,
          role,
          title,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Đăng ký thất bại");

      // Auto login
      await login({ username, password });
      navigate("/");
      toast({ title: "Đăng ký thành công", description: "Chào mừng bạn đến với hệ thống!" });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Đăng ký thất bại",
        description: error.message,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#E4E4E4] p-4">
      <div className="bg-white rounded-3xl shadow-2xl flex overflow-hidden max-w-4xl w-full h-[650px]">
        <div className="w-1/2 bg-primary text-white p-10 flex flex-col justify-center hidden md:flex relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-br from-primary to-[#5b4eb8] opacity-90 z-0"></div>
          <div className="relative z-10">
            <div className="mb-6"><GraduationCap className="w-16 h-16" /></div>
            <h1 className="text-4xl font-bold mb-4">Arcaea</h1>
            <p className="opacity-90 mb-6">Nền tảng học tập & Tương tác trực tuyến.</p>
          </div>
        </div>

        <div className="w-full md:w-1/2 p-8 flex flex-col justify-center bg-white overflow-y-auto">
          {!isRegister ? (
            <>
              <h2 className="text-3xl font-bold mb-2 text-gray-900">Đăng nhập</h2>
              <p className="text-gray-500 mb-8">Chào mừng trở lại!</p>
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold mb-2 text-gray-700">Tên đăng nhập</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border bg-gray-50 focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-2 text-gray-700">Mật khẩu</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border bg-gray-50 focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full mt-4 bg-primary hover:bg-[#5b4eb8] text-white font-bold py-3 rounded-xl transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {isLoading ? "Đang đăng nhập..." : "Đăng nhập"}
                </button>
              </form>
              <div className="mt-6 text-center text-sm text-gray-500">
                Chưa có tài khoản?{" "}
                <button onClick={() => setIsRegister(true)} className="text-primary font-bold hover:underline">
                  Đăng ký ngay
                </button>
              </div>
            </>
          ) : (
            <>
              <button onClick={() => setIsRegister(false)} className="flex items-center text-sm text-gray-500 hover:text-gray-800 mb-4 font-medium transition-colors">
                <ArrowLeft className="w-4 h-4 mr-1" /> Quay lại
              </button>
              <h2 className="text-2xl font-bold mb-2 text-gray-900">Tạo tài khoản mới</h2>
              <p className="text-gray-500 mb-6 text-sm">Tham gia cộng đồng học tập của chúng tôi</p>

              <form onSubmit={handleRegister} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-gray-700">Họ và tên *</label>
                    <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 rounded-xl border bg-gray-50 focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm" required />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-gray-700">Tên đăng nhập *</label>
                    <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} className="w-full px-3 py-2 rounded-xl border bg-gray-50 focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm" required minLength={3} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-gray-700">Email *</label>
                    <input type="text" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 rounded-xl border bg-gray-50 focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm" placeholder="example@gmail.com" required />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-gray-700">Mật khẩu *</label>
                    <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2 rounded-xl border bg-gray-50 focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm" required minLength={6} />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1 text-gray-700">Vai trò / Chức danh của bạn *</label>
                  <select value={titleRole} onChange={(e) => setTitleRole(e.target.value)} className="w-full px-3 py-2 rounded-xl border bg-gray-50 focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm">
                    <option value="student">🎓 Học sinh</option>
                    <option value="tutor">📚 Sinh viên</option>
                    <option value="bachelor">🎓 Cử nhân</option>
                    <option value="master">🎓 Thạc sĩ</option>
                    <option value="phd">🎓 Tiến sĩ</option>
                    <option value="professor">👨‍🏫 Giáo sư</option>
                    <option value="teacher">👨‍🏫 Giáo viên</option>
                    <option value="parent">👨‍👩‍👧‍👦 Phụ huynh</option>
                    <option value="other">✨ Khác</option>
                  </select>
                  <p className="text-[10px] text-gray-400 mt-1">Hệ thống sẽ tự động thiết lập quyền dựa trên lựa chọn này để làm nổi bật hồ sơ của bạn.</p>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full mt-2 bg-primary hover:bg-[#5b4eb8] text-white font-bold py-3 rounded-xl transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5 disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {isLoading ? "Đang xử lý..." : "Đăng ký tài khoản"}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
