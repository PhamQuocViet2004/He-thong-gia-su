import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { User, Mail, Phone, Calendar, Briefcase, MapPin, BookOpen, Star } from "lucide-react";
import { useState } from "react";

export function UserProfileModal({ user, children }: { user: any, children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <div className="cursor-pointer hover:opacity-80 transition-opacity">
          {children}
        </div>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="text-center">Thông tin người dùng</DialogTitle>
        </DialogHeader>
        
        <div className="mt-4 flex flex-col items-center">
          <img 
            src={user.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullName)}&background=6C5DD3&color=fff`} 
            className="w-24 h-24 rounded-full border-4 border-gray-50 shadow-sm"
            alt={user.fullName}
          />
          <h2 className="text-xl font-bold mt-3 text-gray-800 flex items-center gap-2">
            {user.fullName}
            {user.isVerified && <span className="text-blue-500 text-sm" title="Đã xác thực">✓</span>}
          </h2>
          <p className="text-sm font-medium text-primary mt-1 uppercase tracking-wider">{user.role}</p>

          {user.rating > 0 && (
            <div className="flex items-center gap-1 mt-2 bg-yellow-50 text-yellow-700 px-2 py-1 rounded-full text-sm font-bold">
              <Star className="w-4 h-4 fill-current" />
              {user.rating} ({user.reviewCount || 0} đánh giá)
            </div>
          )}

          <div className="w-full mt-6 space-y-3 bg-gray-50 p-4 rounded-xl border border-gray-100">
            <div className="flex items-start gap-3 text-sm text-gray-700">
              <User className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-xs text-gray-500">Tên người dùng</p>
                <p>@{user.username}</p>
              </div>
            </div>

            {user.email && (
              <div className="flex items-start gap-3 text-sm text-gray-700">
                <Mail className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-xs text-gray-500">Email</p>
                  <p>{user.email}</p>
                </div>
              </div>
            )}

            {user.phone && (
              <div className="flex items-start gap-3 text-sm text-gray-700">
                <Phone className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-xs text-gray-500">Số điện thoại</p>
                  <p>{user.phone}</p>
                </div>
              </div>
            )}

            {user.dob && (
              <div className="flex items-start gap-3 text-sm text-gray-700">
                <Calendar className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-xs text-gray-500">Ngày sinh</p>
                  <p>{new Date(user.dob).toLocaleDateString('vi-VN')}</p>
                </div>
              </div>
            )}

            {user.occupation && (
              <div className="flex items-start gap-3 text-sm text-gray-700">
                <Briefcase className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-xs text-gray-500">Nghề nghiệp</p>
                  <p>{user.occupation}</p>
                </div>
              </div>
            )}

            {user.address && (
              <div className="flex items-start gap-3 text-sm text-gray-700">
                <MapPin className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-xs text-gray-500">Nơi ở</p>
                  <p>{user.address}</p>
                </div>
              </div>
            )}

            {user.specialization && (
              <div className="flex items-start gap-3 text-sm text-gray-700">
                <BookOpen className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-xs text-gray-500">Môn giảng dạy / Chuyên môn</p>
                  <p>{user.specialization}</p>
                </div>
              </div>
            )}
          </div>
          
          {user.bio && (
            <div className="w-full mt-4 text-sm text-gray-600 bg-white p-4 rounded-xl border border-gray-200">
              <p className="font-bold text-gray-800 mb-1">Giới thiệu:</p>
              <p className="italic">"{user.bio}"</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
