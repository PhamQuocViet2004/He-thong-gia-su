import { Layout } from "@/components/layout";
import { useEffect } from "react";
import { useListMatches, useUpdateMatch, getListMatchesQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Check, X, Users, MessageCircle } from "lucide-react";
import { format } from "date-fns";
import { useLocation } from "wouter";

export default function Matches() {
  const { data: matches, isLoading } = useListMatches();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const updateMatch = useUpdateMatch();
  const [, setLocation] = useLocation();

  useEffect(() => {
    const markSeen = async () => {
      try {
        await fetch("/api/matches/mark-seen", {
          method: "PATCH",
          headers: { "Authorization": `Bearer ${sessionStorage.getItem("token")}` }
        });
      } catch (e) {}
    };
    markSeen();
  }, []);

  const pendingMatches = matches?.filter(m => m.status === "pending") || [];

  // markSeen already handles isSeen updates when the component mounts.
 
  const handleChat = (channelId: number) => {
    setLocation(`/chat?channelId=${channelId}`);
  };

  const handleUpdate = async (id: number, status: "accepted" | "declined") => {
    try {
      await updateMatch.mutateAsync({ id, data: { status } });
      toast({ title: "Thành công", description: `Đã ${status === 'accepted' ? 'chấp nhận' : 'từ chối'} kết nối` });
      queryClient.invalidateQueries({ queryKey: getListMatchesQueryKey() });
    } catch (e) {
      toast({ variant: "destructive", title: "Lỗi", description: "Có lỗi xảy ra" });
    }
  };

  return (
    <Layout title="Kết nối" subtitle="Quản lý yêu cầu kết nối học tập">
      <div className="absolute inset-0 p-8 overflow-y-auto">
        <div className="max-w-4xl mx-auto space-y-4">
          {isLoading ? (
            [1,2,3].map(i => <div key={i} className="bg-white h-32 rounded-2xl animate-pulse border border-gray-100" />)
          ) : matches?.length ? (
            matches.map(match => {
              const isTeacher = user?.id === match.teacherId;
              const otherUser = isTeacher ? match.student : match.teacher;
              
              return (
                <div key={match.id} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                  <div className="flex items-start gap-4">
                    <img 
                      src={otherUser?.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(otherUser?.fullName || "U")}&background=random`} 
                      className="w-14 h-14 rounded-full border-2 border-gray-50"
                      alt=""
                    />
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className="font-bold text-lg text-gray-800">{otherUser?.fullName}</h4>
                        <span className={`px-2 py-0.5 text-[10px] font-bold rounded uppercase ${
                          match.status === 'pending' ? 'bg-orange-100 text-orange-600' :
                          match.status === 'accepted' ? 'bg-green-100 text-green-600' :
                          'bg-red-100 text-red-600'
                        }`}>
                          {match.status === 'pending' ? 'Chờ xác nhận' : match.status === 'accepted' ? 'Đã kết nối' : 'Đã từ chối'}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-primary mb-1">Môn: {match.subject?.name}</p>
                      {match.message && <p className="text-sm text-gray-500 italic bg-gray-50 p-2 rounded-lg">"{match.message}"</p>}
                      <p className="text-xs text-gray-400 mt-2">{format(new Date(match.createdAt), "dd/MM/yyyy HH:mm")}</p>
                    </div>
                  </div>

                  {match.status === 'pending' && user?.id !== match.studentId && (
                    <div className="flex gap-2 w-full md:w-auto">
                      <button 
                        onClick={() => handleUpdate(match.id, 'accepted')}
                        className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-green-50 text-green-600 hover:bg-green-500 hover:text-white px-4 py-2 rounded-xl font-bold transition-colors"
                      >
                        <Check className="w-4 h-4" /> Chấp nhận
                      </button>
                      <button 
                        onClick={() => handleUpdate(match.id, 'declined')}
                        className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-red-50 text-red-600 hover:bg-red-500 hover:text-white px-4 py-2 rounded-xl font-bold transition-colors"
                      >
                        <X className="w-4 h-4" /> Từ chối
                      </button>
                    </div>
                  )}
                  {match.status === 'accepted' && (
                    <button 
                      onClick={() => handleChat((match as any).channelId)}
                      className="w-full md:w-auto bg-primary/10 text-primary px-4 py-2 rounded-xl font-bold hover:bg-primary hover:text-white transition-all flex items-center justify-center gap-2"
                    >
                      <MessageCircle className="w-4 h-4" /> Nhắn tin
                    </button>
                  )}
                </div>
              );
            })
          ) : (
            <div className="text-center py-20 bg-white rounded-2xl border border-gray-100">
              <Users className="w-16 h-16 text-gray-200 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-gray-800 mb-2">Chưa có kết nối nào</h3>
              <p className="text-gray-500">Các yêu cầu kết nối sẽ hiển thị tại đây.</p>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
