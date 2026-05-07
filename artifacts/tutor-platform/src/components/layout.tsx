import { ReactNode } from "react";
import { Sidebar } from "./sidebar";
import { useAuth } from "@/lib/auth";

interface LayoutProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
  extra?: ReactNode;
}

export function Layout({ children, title, subtitle, extra }: LayoutProps) {
  const { user } = useAuth();

  return (
    <div className="flex h-screen overflow-hidden bg-[#F7F7FA] text-gray-800">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0 relative">
        <div className="h-20 bg-white border-b border-gray-100 px-8 flex items-center justify-between shrink-0 z-10">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">{title}</h2>
            {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-4">
            {extra && <div className="hidden md:block">{extra}</div>}
            <div className="text-right hidden sm:block">
              <div className="font-bold text-sm text-gray-800">{user?.fullName}</div>
              <div className="text-xs font-bold px-2 py-0.5 rounded-full inline-block bg-purple-100 text-purple-700 mt-1 uppercase">
                {(user?.role as any) === "admin" ? "Quản trị viên" : 
                 (user?.role as any) === "teacher" ? "Giáo viên" : 
                 (user?.role as any) === "tutor" ? "Sinh viên" :
                 (user?.role as any) === "parent" ? "Phụ huynh" : "Học sinh"}
              </div>
            </div>
            <img 
              src={user?.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.fullName || "User")}&background=6C5DD3&color=fff`} 
              className="w-10 h-10 rounded-full border-2 border-white shadow-md"
              alt="Avatar"
            />
          </div>
        </div>
        <div className="flex-1 overflow-auto relative">
          {children}
        </div>
      </div>
    </div>
  );
}
