import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquare, Send } from "lucide-react";
import { format } from "date-fns";
import { AvatarImage } from "@/components/avatar-image";

interface DiscussionTabProps {
  channelId: number | null;
  user: any;
}

export function DiscussionTab({ channelId, user }: DiscussionTabProps) {
  const queryClient = useQueryClient();
  const [messageContent, setMessageContent] = useState("");

  const apiCall = async (url: string) => {
    const res = await fetch(url, {
      headers: { "Authorization": `Bearer ${sessionStorage.getItem("token")}` }
    });
    if (!res.ok) throw new Error("Fetch failed");
    return res.json();
  };

  const { data: channelMessages } = useQuery({
    queryKey: ["/api/channels", channelId, "messages"],
    queryFn: () => apiCall(`/api/channels/${channelId}/messages`),
    enabled: !!channelId
  });

  const handleSendMessage = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!messageContent.trim() || !channelId) return;
    try {
      await fetch(`/api/channels/${channelId}/messages`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json", 
          "Authorization": `Bearer ${sessionStorage.getItem("token")}` 
        },
        body: JSON.stringify({ content: messageContent, type: "text" })
      });
      setMessageContent("");
      queryClient.invalidateQueries({ queryKey: ["/api/channels", channelId, "messages"] });
    } catch (error) {
      console.error("Failed to send message", error);
    }
  };

  if (!channelId) {
    return <div className="text-center py-10 text-gray-500">Chưa có kênh thảo luận.</div>;
  }

  return (
    <div className="flex flex-col h-full bg-[#F7F7FA] overflow-hidden rounded-xl border border-gray-100">
      <div className="flex-1 overflow-y-auto p-6 space-y-4 max-h-[500px]">
        {!channelMessages?.length && (
          <div className="text-center py-12">
            <MessageSquare className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-400 text-sm">Chưa có tin nhắn. Hãy bắt đầu cuộc trò chuyện!</p>
          </div>
        )}
        {channelMessages?.map((msg: any) => {
          const isMe = msg.senderId === user?.id;
          return (
            <div key={msg.id} className={`flex gap-3 ${isMe ? 'justify-end' : ''}`}>
              {!isMe && (
                <AvatarImage src={msg.sender?.avatarUrl} name={msg.sender?.fullName || "User"} className="w-8 h-8 rounded-full mt-1" />
              )}
              <div className={`max-w-[70%] flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                {!isMe && <span className="text-[10px] text-gray-500 mb-1 ml-1">{msg.sender?.fullName}</span>}
                <div className={`p-3 rounded-2xl text-sm ${isMe ? 'bg-primary text-white rounded-tr-sm' : 'bg-white text-gray-800 border border-gray-100 rounded-tl-sm shadow-sm'}`}>
                  {msg.content}
                </div>
                <span className="text-[10px] text-gray-400 mt-1">{format(new Date(msg.createdAt), "HH:mm")}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="p-4 bg-white border-t border-gray-100">
        <form onSubmit={handleSendMessage} className="flex gap-2">
          <input 
            className="flex-1 bg-gray-50 border border-gray-100 rounded-xl px-4 py-2 text-sm outline-none focus:ring-1 focus:ring-primary"
            placeholder="Nhập tin nhắn..."
            value={messageContent}
            onChange={e => setMessageContent(e.target.value)}
          />
          <button type="submit" className="p-2 bg-primary text-white rounded-xl hover:bg-[#5b4eb8] transition-colors">
            <Send className="w-5 h-5" />
          </button>
        </form>
        <p className="text-[10px] text-gray-400 mt-2 text-center">
          💡 Để hỏi đáp bài tập riêng, hãy nhắn tin trực tiếp cho giáo viên qua mục <a href="/chat" className="text-primary font-bold hover:underline">Tin nhắn</a>
        </p>
      </div>
    </div>
  );
}
