import { Link, useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { useState, useEffect } from "react";
import { 
  Home, 
  Store, 
  MessageSquare, 
  BookOpen, 
  Calendar, 
  Users, 
  Bell, 
  ShieldCheck, 
  LogOut,
  GraduationCap
} from "lucide-react";
import { cn } from "@/lib/utils";

interface BadgeCounts {
  messages: number;
  matches: number;
  notifications: number;
}

export function Sidebar() {
  const [location] = useLocation();
  const { user, logout } = useAuth();
  const [badges, setBadges] = useState<BadgeCounts>({ messages: 0, matches: 0, notifications: 0 });

  useEffect(() => {
    if (!user) return;
    const fetchBadges = async () => {
      try {
        const token = sessionStorage.getItem("token");
        const headers = { "Authorization": `Bearer ${token}` };

        const [matchRes, notifRes] = await Promise.all([
          fetch("/api/matches?status=pending", { headers }).then(r => r.ok ? r.json() : []),
          fetch("/api/notifications?unread=true", { headers }).then(r => r.ok ? r.json() : []),
        ]);

        setBadges({
          messages: 0,
          matches: location === "/matches" ? 0 : Array.isArray(matchRes) ? matchRes.filter((m: any) => m.status === "pending" && !m.isSeen).length : 0,
          notifications: location === "/notifications" ? 0 : Array.isArray(notifRes) ? notifRes.filter((n: any) => !n.isRead).length : 0,
        });
      } catch {}
    };
    fetchBadges();
    const interval = setInterval(fetchBadges, 30000);
    return () => clearInterval(interval);
  }, [user, location]);

  const navItems = [
    { href: "/", icon: Home, label: "Trang chủ", badge: 0 },
    { href: "/marketplace", icon: Store, label: "Thị trường", badge: 0 },
    { href: "/chat", icon: MessageSquare, label: "Tin nhắn", badge: badges.messages },
    { href: "/classes", icon: BookOpen, label: "Lớp học", badge: 0 },
    { href: "/schedule", icon: Calendar, label: "Lịch học", badge: 0 },
    { href: "/matches", icon: Users, label: "Kết nối", badge: badges.matches },
    { href: "/notifications", icon: Bell, label: "Thông báo", badge: badges.notifications },
    { href: "/teachers", icon: GraduationCap, label: "Đội ngũ GV", badge: 0 },
  ];

  if ((user?.role as any) === "admin") {
    navItems.push({ href: "/admin", icon: ShieldCheck, label: "Quản trị", badge: 0 });
  }

  const getRoleLabel = (role: string | undefined) => {
    switch (role) {
      case "admin": return "Quản trị viên";
      case "teacher": return "Giáo viên";
      case "tutor": return "Sinh viên";
      case "parent": return "Phụ huynh";
      default: return "Học sinh";
    }
  };

  return (
    <div className="w-64 bg-white border-r border-gray-100 flex flex-col shrink-0 transition-all h-full">
      <div className="h-20 flex items-center px-6 border-b border-gray-50 shrink-0">
        <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center text-white mr-3">
          <GraduationCap className="w-5 h-5" />
        </div>
        <h1 className="font-bold text-xl text-gray-800 tracking-tight">Arcaea</h1>
      </div>
      
      <nav className="flex-1 px-4 py-6 space-y-2 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
          return (
            <Link key={item.href} href={item.href} data-testid={`nav-${item.href.replace("/", "") || "home"}`}>
              <div
                className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-xl font-medium cursor-pointer transition-all relative",
                  isActive 
                    ? "bg-primary text-white shadow-sm" 
                    : "text-gray-500 hover:bg-gray-50 hover:text-primary"
                )}
              >
                <item.icon className="w-5 h-5" />
                {item.label}
                {item.badge > 0 && (
                  <span className={cn(
                    "ml-auto min-w-[20px] h-5 flex items-center justify-center rounded-full text-[10px] font-bold px-1.5",
                    isActive ? "bg-white/25 text-white" : "bg-red-500 text-white"
                  )}>
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                )}
              </div>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-gray-100 shrink-0">
        <Link href="/profile" data-testid="nav-profile">
          <div className="flex items-center gap-3 px-4 py-2 hover:bg-gray-50 rounded-xl cursor-pointer transition-colors mb-2">
            <img 
              src={user?.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.fullName || "User")}&background=6C5DD3&color=fff`} 
              className="w-8 h-8 rounded-full"
              alt="Avatar"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-gray-800 truncate">{user?.fullName}</p>
              <p className="text-xs text-gray-500 truncate">{getRoleLabel(user?.role as any)}</p>
            </div>
          </div>
        </Link>
        <button 
          onClick={() => logout()} 
          data-testid="btn-logout"
          className="flex items-center gap-3 text-red-500 font-medium px-4 py-2 hover:bg-red-50 rounded-xl w-full transition-colors"
        >
          <LogOut className="w-5 h-5" />
          Đăng xuất
        </button>
      </div>
    </div>
  );
}
