import { useState, useEffect, useRef } from "react";
import { Layout } from "@/components/layout";
import { useListChannels, useListMessages, useSendMessage, getListMessagesQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { useQueryClient } from "@tanstack/react-query";
import { Search, Send, Paperclip, Image as ImageIcon } from "lucide-react";
import { format } from "date-fns";

export default function Chat() {
  const [activeChannelId, setActiveChannelId] = useState<number | null>(null);
  const [content, setContent] = useState("");
  
  const { data: channels, isLoading: channelsLoading } = useListChannels();
  const { data: messages, isLoading: messagesLoading } = useListMessages(activeChannelId || 0, { query: { enabled: !!activeChannelId } });
  const { user } = useAuth();
  
  const sendMessage = useSendMessage();
  const queryClient = useQueryClient();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (channels?.length && !activeChannelId) {
      setActiveChannelId(channels[0].id);
    }
  }, [channels, activeChannelId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const activeChannel = channels?.find(c => c.id === activeChannelId);
  const otherParticipant = activeChannel?.participants?.find(p => p.id !== user?.id);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || !activeChannelId) return;

    try {
      await sendMessage.mutateAsync({
        id: activeChannelId,
        data: { content, type: "text" }
      });
      setContent("");
      queryClient.invalidateQueries({ queryKey: getListMessagesQueryKey(activeChannelId) });
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <Layout title="Tin nhắn" subtitle="Trao đổi với giáo viên và học sinh">
      <div className="absolute inset-0 flex">
        {/* Left Panel - Channels */}
        <div className="w-80 bg-white border-r border-gray-100 flex flex-col shrink-0">
          <div className="p-4 border-b border-gray-100">
            <div className="relative">
              <input 
                type="text" 
                placeholder="Tìm kiếm..." 
                className="w-full pl-10 pr-4 py-2 bg-gray-50 border-none rounded-xl text-sm focus:ring-1 focus:ring-primary outline-none"
              />
              <Search className="w-4 h-4 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {channelsLoading ? (
              [1,2,3].map(i => <div key={i} className="h-16 bg-gray-50 rounded-xl animate-pulse mb-2" />)
            ) : channels?.map(channel => {
              const other = channel.participants?.find(p => p.id !== user?.id);
              const name = channel.name || other?.fullName || "Không xác định";
              const isActive = channel.id === activeChannelId;
              
              return (
                <div 
                  key={channel.id}
                  onClick={() => setActiveChannelId(channel.id)}
                  className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-colors ${isActive ? 'bg-primary/5' : 'hover:bg-gray-50'}`}
                >
                  <img 
                    src={other?.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`} 
                    className="w-12 h-12 rounded-full" 
                    alt="" 
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-baseline mb-1">
                      <h4 className={`text-sm truncate ${isActive ? 'font-bold text-primary' : 'font-medium text-gray-800'}`}>
                        {name}
                      </h4>
                      {channel.lastMessage && (
                        <span className="text-xs text-gray-400 shrink-0">
                          {format(new Date(channel.lastMessage.createdAt), "HH:mm")}
                        </span>
                      )}
                    </div>
                    <p className={`text-xs truncate ${channel.unreadCount ? 'font-bold text-gray-800' : 'text-gray-500'}`}>
                      {channel.lastMessage?.content || "Chưa có tin nhắn"}
                    </p>
                  </div>
                  {!!channel.unreadCount && channel.unreadCount > 0 && (
                    <div className="w-5 h-5 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      {channel.unreadCount}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Panel - Chat Area */}
        {activeChannelId ? (
          <div className="flex-1 flex flex-col bg-[#F7F7FA]">
            {/* Chat Header */}
            <div className="h-16 bg-white border-b border-gray-100 flex items-center px-6 shrink-0 justify-between">
              <div className="flex items-center gap-3">
                <img 
                  src={otherParticipant?.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(activeChannel?.name || otherParticipant?.fullName || "U")}&background=random`} 
                  className="w-10 h-10 rounded-full" 
                  alt="" 
                />
                <div>
                  <h3 className="font-bold text-gray-800 text-sm">
                    {activeChannel?.name || otherParticipant?.fullName}
                  </h3>
                  <p className="text-xs text-green-500 font-medium">Đang hoạt động</p>
                </div>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {messagesLoading ? (
                <div className="flex justify-center"><div className="animate-pulse w-8 h-8 rounded-full bg-gray-200" /></div>
              ) : messages?.map((msg, index) => {
                const isMe = msg.senderId === user?.id;
                const showAvatar = !isMe && (index === 0 || messages[index-1].senderId !== msg.senderId);
                
                return (
                  <div key={msg.id} className={`flex gap-3 ${isMe ? 'justify-end' : ''}`}>
                    {!isMe && (
                      <div className="w-8 shrink-0">
                        {showAvatar && (
                          <img 
                            src={msg.sender?.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(msg.sender?.fullName || "U")}&background=random`} 
                            className="w-8 h-8 rounded-full mt-1" 
                            alt="" 
                          />
                        )}
                      </div>
                    )}
                    <div className={`max-w-[70%] ${isMe ? 'items-end flex flex-col' : 'items-start flex flex-col'}`}>
                      {showAvatar && <span className="text-xs text-gray-500 mb-1 ml-1">{msg.sender?.fullName}</span>}
                      <div 
                        className={`p-3 rounded-2xl text-sm ${
                          isMe 
                            ? 'bg-primary text-white rounded-tr-sm shadow-md shadow-primary/20' 
                            : 'bg-white text-gray-800 rounded-tl-sm shadow-sm border border-gray-100'
                        }`}
                      >
                        {msg.content}
                      </div>
                      <span className="text-[10px] text-gray-400 mt-1 mx-1">
                        {format(new Date(msg.createdAt), "HH:mm")}
                      </span>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* Input Area */}
            <div className="p-4 bg-white border-t border-gray-100 shrink-0">
              <form onSubmit={handleSend} className="flex items-center gap-2">
                <button type="button" className="p-2 text-gray-400 hover:text-primary transition-colors rounded-full hover:bg-gray-50">
                  <Paperclip className="w-5 h-5" />
                </button>
                <button type="button" className="p-2 text-gray-400 hover:text-primary transition-colors rounded-full hover:bg-gray-50">
                  <ImageIcon className="w-5 h-5" />
                </button>
                <div className="flex-1 relative">
                  <input 
                    type="text" 
                    value={content}
                    onChange={e => setContent(e.target.value)}
                    placeholder="Nhập tin nhắn..." 
                    className="w-full py-3 px-4 bg-gray-50 border border-gray-100 rounded-2xl text-sm focus:ring-1 focus:ring-primary focus:bg-white outline-none transition-all"
                  />
                </div>
                <button 
                  type="submit" 
                  disabled={!content.trim()}
                  className="w-12 h-12 bg-primary text-white rounded-full flex items-center justify-center hover:bg-[#5b4eb8] transition-colors disabled:opacity-50 shadow-md shadow-primary/20"
                >
                  <Send className="w-5 h-5 ml-1" />
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center bg-[#F7F7FA] text-gray-400">
            <MessageSquare className="w-16 h-16 mb-4 opacity-20" />
            <p>Chọn một cuộc trò chuyện để bắt đầu</p>
          </div>
        )}
      </div>
    </Layout>
  );
}
