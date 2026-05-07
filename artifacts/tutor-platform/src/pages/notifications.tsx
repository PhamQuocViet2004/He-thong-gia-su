import { Layout } from "@/components/layout";
import { useEffect, useState } from "react";
import { useListNotifications, useMarkNotificationRead, getListNotificationsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Bell, Check, Info, AlertCircle, X, UserCheck } from "lucide-react";
import { format } from "date-fns";

export default function Notifications() {
  const { data: notifications, isLoading } = useListNotifications();
  const markRead = useMarkNotificationRead();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [processingId, setProcessingId] = useState<number | null>(null);

  const formatVNTime = (timestamp: any) => {
    if (!timestamp) return "";
    const date = typeof timestamp === 'number' ? new Date(timestamp) : new Date(timestamp);
    
    const options: Intl.DateTimeFormatOptions = {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    };
    const timeFormatter = new Intl.DateTimeFormat('vi-VN', options);
    const timePart = timeFormatter.format(date);

    const now = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
    const msgDate = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
    
    if (now === msgDate) {
      return timePart;
    }
    
    const datePart = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).format(date);
    
    return `${timePart} - ${datePart}`;
  };

  useEffect(() => {
    const markRead = async () => {
      try {
        await fetch("/api/notifications/mark-read", {
          method: "PATCH",
          headers: { "Authorization": `Bearer ${sessionStorage.getItem("token")}` }
        });
        queryClient.invalidateQueries({ queryKey: getListNotificationsQueryKey() });
      } catch (e) {}
    };
    markRead();
  }, [queryClient]);

  const hasUnread = notifications?.some(n => !n.isRead);

  const handleMarkRead = async (id: number) => {
    try {
      await markRead.mutateAsync({ id });
      queryClient.invalidateQueries({ queryKey: getListNotificationsQueryKey() });
    } catch (e) {
      console.error(e);
      toast({
        title: "Lỗi",
        description: "Đã xảy ra lỗi khi đánh dấu thông báo. Vui lòng thử lại.",
        variant: "destructive"
      });
    }
  };

  const handleActionRequest = async (requestId: number, action: "accept" | "decline", notificationId: number) => {
    setProcessingId(requestId);
    try {
      const res = await fetch(`/api/users/connection-requests/${requestId}/${action}`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${sessionStorage.getItem("token")}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Thao tác thất bại");

      toast({ title: "Thành công", description: data.message });
      
      // Mark notification as read after action
      await markRead.mutateAsync({ id: notificationId });
      
      queryClient.invalidateQueries({ queryKey: getListNotificationsQueryKey() });
      
      if (action === "accept") {
        setTimeout(() => window.location.href = "/dashboard", 1500);
      }
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi", description: error.message });
    } finally {
      setProcessingId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (!notifications) return;
    const unreadIds = notifications.filter(n => !n.isRead).map(n => n.id);
    if (unreadIds.length === 0) return;
    
    try {
      await Promise.all(unreadIds.map(id => markRead.mutateAsync({ id })));
      queryClient.invalidateQueries({ queryKey: getListNotificationsQueryKey() });
      toast({
        title: "Thành công",
        description: "Đã đánh dấu tất cả là đã đọc."
      });
    } catch (e) {
      console.error(e);
      toast({
        title: "Lỗi",
        description: "Đã xảy ra lỗi khi cập nhật thông báo. Vui lòng thử lại.",
        variant: "destructive"
      });
    }
  };

  return (
    <Layout title="Thông báo" subtitle="Cập nhật mới nhất">
      <div className="absolute inset-0 p-8 overflow-y-auto">
        <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {isLoading ? (
            <div className="p-4 space-y-4">
              {[1,2,3,4].map(i => <div key={i} className="h-20 bg-gray-50 rounded-xl animate-pulse" />)}
            </div>
          ) : notifications?.length ? (
            <div className="divide-y divide-gray-50">
              {hasUnread && (
                <div className="flex justify-end p-4 border-b border-gray-100 bg-gray-50/50">
                  <button 
                    onClick={handleMarkAllRead}
                    className="text-sm font-medium text-primary hover:text-primary/80 transition-colors flex items-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    Đánh dấu tất cả đã đọc
                  </button>
                </div>
              )}
              {notifications.map(notif => (
                <div 
                  key={notif.id} 
                  className={`p-6 flex gap-4 transition-colors ${notif.isRead ? 'opacity-70' : 'bg-primary/5 hover:bg-primary/10'}`}
                >
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                    notif.refType === 'connection_request' ? 'bg-amber-100 text-amber-600' :
                    notif.type === 'system' ? 'bg-gray-100 text-gray-600' :
                    notif.type.includes('match') ? 'bg-green-100 text-green-600' :
                    'bg-primary/20 text-primary'
                  }`}>
                    {notif.refType === 'connection_request' ? <UserCheck className="w-5 h-5" /> :
                     notif.type === 'system' ? <Info className="w-5 h-5" /> : 
                     notif.type.includes('match') ? <Check className="w-5 h-5" /> : 
                     <Bell className="w-5 h-5" />}
                  </div>
                  <div className="flex-1">
                    <h4 className={`text-base ${!notif.isRead ? 'font-bold text-gray-900' : 'font-medium text-gray-800'}`}>
                      {notif.title}
                    </h4>
                    <p className="text-sm text-gray-600 mt-1">{notif.message}</p>
                    
                    {/* Action buttons for connection requests */}
                    {notif.refType === 'connection_request' && !notif.isRead && (
                      <div className="mt-4 flex gap-3">
                        <button 
                          onClick={() => handleActionRequest(notif.refId!, "accept", notif.id)}
                          disabled={processingId === notif.refId}
                          className="px-4 py-2 bg-amber-500 text-white text-xs font-bold rounded-lg hover:bg-amber-600 transition-all flex items-center gap-2 shadow-md shadow-amber-100 disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" /> Chấp nhận
                        </button>
                        <button 
                          onClick={() => handleActionRequest(notif.refId!, "decline", notif.id)}
                          disabled={processingId === notif.refId}
                          className="px-4 py-2 bg-white border border-gray-200 text-gray-500 text-xs font-bold rounded-lg hover:bg-gray-50 transition-all flex items-center gap-2 disabled:opacity-50"
                        >
                          <X className="w-3.5 h-3.5" /> Từ chối
                        </button>
                      </div>
                    )}
                    
                    <p className="text-xs text-gray-400 mt-2">{formatVNTime(notif.createdAt)}</p>
                  </div>
                  {!notif.isRead && notif.refType !== 'connection_request' && (
                    <button 
                      onClick={() => handleMarkRead(notif.id)}
                      className="text-xs font-bold text-primary hover:underline self-center shrink-0"
                    >
                      Đánh dấu đã đọc
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-20">
              <Bell className="w-16 h-16 text-gray-200 mx-auto mb-4" />
              <h3 className="text-lg font-bold text-gray-800 mb-2">Không có thông báo</h3>
              <p className="text-gray-500">Bạn đã xem hết tất cả thông báo.</p>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
