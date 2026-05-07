import { useState, useEffect, useRef } from "react";
import { Layout } from "@/components/layout";
import { useListChannels, useListMessages, useSendMessage, getListMessagesQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Search, Send, Paperclip, Image as ImageIcon, MessageSquare, Trash2, X, FileText, Download } from "lucide-react";

export default function Chat() {
  const [activeChannelId, setActiveChannelId] = useState<number | null>(null);
  const [content, setContent] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  
  // File upload states
  const [selectedFile, setSelectedFile] = useState<{ name: string, data: string, type: "file" | "image" } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const formatVNTime = (timestamp: any) => {
    if (!timestamp) return "";
    
    // If it's a string from legacy data, try to convert it
    const date = typeof timestamp === 'number' ? new Date(timestamp) : new Date(timestamp);
    
    // Ép múi giờ Việt Nam
    const options: Intl.DateTimeFormatOptions = {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    };
    const timeFormatter = new Intl.DateTimeFormat('vi-VN', options);
    const timePart = timeFormatter.format(date);

    // Get today's date in VN
    const vnNow = new Intl.DateTimeFormat('vi-VN', { 
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).format(new Date());

    const msgDate = new Intl.DateTimeFormat('vi-VN', { 
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).format(date);
    
    if (vnNow === msgDate) {
      return timePart;
    }
    
    return `${timePart} - ${msgDate}`;
  };
  
  const { data: channels, isLoading: channelsLoading } = useListChannels();
  const { data: messages, isLoading: messagesLoading } = useListMessages(activeChannelId || 0, { enabled: !!activeChannelId } as any);
  const { user } = useAuth();
  const { toast } = useToast();
  
  const sendMessage = useSendMessage();
  const queryClient = useQueryClient();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const channelIdParam = params.get("channelId");
    if (channelIdParam) {
      setActiveChannelId(Number(channelIdParam));
    } else if (channels?.length && !activeChannelId) {
      setActiveChannelId(channels[0].id);
    }
  }, [channels, activeChannelId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const activeChannel = channels?.find(c => c.id === activeChannelId);
  const otherParticipant = activeChannel?.participants?.find(p => p.id !== user?.id);

  const filteredChannels = channels?.filter(channel => {
    const other = channel.participants?.find(p => p.id !== user?.id);
    const name = channel.name || other?.fullName || "Không xác định";
    return name.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, type: "file" | "image") => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      toast({ title: "Lỗi", description: "Dung lượng file không được vượt quá 10MB", variant: "destructive" });
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setSelectedFile({
        name: file.name,
        data: reader.result as string,
        type
      });
    };
    reader.readAsDataURL(file);
  };

  const apiCall = async (url: string, method: string, body?: any) => {
    const res = await fetch(url, {
      method,
      headers: { 
        "Content-Type": "application/json",
        "Authorization": `Bearer ${sessionStorage.getItem("token")}`
      },
      body: body ? JSON.stringify(body) : undefined
    });
    if (!res.ok) throw new Error("Thao tác thất bại");
    return res.json().catch(() => ({}));
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!content.trim() && !selectedFile) || !activeChannelId) return;

    try {
      await sendMessage.mutateAsync({
        id: activeChannelId,
        data: { 
          content: content.trim() || (selectedFile?.type === "image" ? "Đã gửi một hình ảnh" : `Đã gửi tệp: ${selectedFile?.name}`), 
          type: selectedFile?.type || "text",
          fileUrl: selectedFile?.data,
          fileName: selectedFile?.name
        }
      });
      setContent("");
      setSelectedFile(null);
      queryClient.invalidateQueries({ queryKey: getListMessagesQueryKey(activeChannelId) });
    } catch (e) {
      console.error(e);
      toast({
        title: "Lỗi",
        description: "Đã xảy ra lỗi khi gửi tin nhắn. Vui lòng thử lại!",
        variant: "destructive"
      });
    }
  };

  const handleDeleteMessage = async (msgId: number) => {
    if (!confirm("Bạn có chắc muốn xóa tin nhắn này?")) return;
    try {
      await apiCall(`/api/messages/${msgId}`, "DELETE");
      queryClient.invalidateQueries({ queryKey: getListMessagesQueryKey(activeChannelId!) });
    } catch (err: any) {
      toast({ variant: "destructive", title: "Lỗi", description: err.message });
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
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm..." 
                className="w-full pl-10 pr-4 py-2 bg-gray-50 border-none rounded-xl text-sm focus:ring-1 focus:ring-primary outline-none"
              />
              <Search className="w-4 h-4 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {channelsLoading ? (
              [1,2,3].map(i => <div key={i} className="h-16 bg-gray-50 rounded-xl animate-pulse mb-2" />)
            ) : filteredChannels?.length === 0 ? (
              <div className="text-center py-4 text-sm text-gray-500">Không tìm thấy kết quả</div>
            ) : filteredChannels?.map(channel => {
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
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`;
                    }}
                    className="w-12 h-12 rounded-full object-cover" 
                    alt="" 
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-baseline mb-1">
                      <h4 className={`text-sm truncate ${isActive ? 'font-bold text-primary' : 'font-medium text-gray-800'}`}>
                        {name}
                      </h4>
                      {channel.lastMessage && (
                        <span className="text-xs text-gray-400 shrink-0">
                          {formatVNTime(channel.lastMessage.createdAt)}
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
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(activeChannel?.name || otherParticipant?.fullName || "U")}&background=random`;
                  }}
                  className="w-10 h-10 rounded-full object-cover" 
                  alt="" 
                />
                <div>
                  <h3 className="font-bold text-gray-800 text-sm">
                    {activeChannel?.name || otherParticipant?.fullName}
                  </h3>
                  {otherParticipant?.isOnline ? (
                    <p className="text-xs text-green-500 font-medium">Đang hoạt động</p>
                  ) : (
                    <p className="text-xs text-gray-400 font-medium">Ngoại tuyến</p>
                  )}
                </div>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {messagesLoading ? (
                <div className="flex justify-center py-10">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
                </div>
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
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(msg.sender?.fullName || "U")}&background=random`;
                            }}
                            className="w-8 h-8 rounded-full mt-1 object-cover" 
                            alt="" 
                          />
                        )}
                      </div>
                    )}
                    <div className={`max-w-[70%] ${isMe ? 'items-end flex flex-col' : 'items-start flex flex-col'}`}>
                      {showAvatar && <span className="text-xs text-gray-500 mb-1 ml-1">{msg.sender?.fullName}</span>}
                      <div className="flex items-center gap-2 group/msg">
                        {isMe && (
                          <button 
                            onClick={() => handleDeleteMessage(msg.id)}
                            className="opacity-0 group-hover/msg:opacity-100 p-1 text-gray-400 hover:text-red-500 transition-all"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <div 
                          className={`p-3 rounded-2xl text-sm ${
                            isMe 
                              ? 'bg-primary text-white rounded-tr-sm shadow-md shadow-primary/20' 
                              : 'bg-white text-gray-800 rounded-tl-sm shadow-sm border border-gray-100'
                          }`}
                        >
                          {msg.type === "image" ? (
                            <div className="space-y-2">
                              <img src={msg.fileUrl} alt="Sent image" className="max-w-full rounded-lg cursor-pointer hover:opacity-90 transition-opacity" onClick={() => window.open(msg.fileUrl, '_blank')} />
                              {msg.content && msg.content !== "Đã gửi một hình ảnh" && <p>{msg.content}</p>}
                            </div>
                          ) : msg.type === "file" ? (
                            <div className="flex items-center gap-3 bg-black/5 p-3 rounded-xl min-w-[200px]">
                              <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
                                <FileText className="w-6 h-6" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-bold truncate">{msg.fileName}</p>
                                <p className="text-[10px] opacity-60 uppercase">Tài liệu</p>
                              </div>
                              <a href={msg.fileUrl} download={msg.fileName} className="p-2 hover:bg-white/10 rounded-full transition-colors">
                                <Download className="w-4 h-4" />
                              </a>
                            </div>
                          ) : (
                            msg.content
                          )}
                        </div>
                      </div>
                      <span className="text-[10px] text-gray-400 mt-1 mx-1">
                        {formatVNTime(msg.createdAt)}
                      </span>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* Selected File Preview */}
            {selectedFile && (
              <div className="px-6 py-3 bg-white border-t border-gray-100 flex items-center gap-4 animate-in slide-in-from-bottom-2">
                {selectedFile.type === "image" ? (
                  <div className="relative w-16 h-16 rounded-lg overflow-hidden border border-gray-200">
                    <img src={selectedFile.data} className="w-full h-full object-cover" alt="" />
                    <button onClick={() => setSelectedFile(null)} className="absolute top-1 right-1 bg-black/50 text-white p-0.5 rounded-full hover:bg-black">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 bg-gray-50 p-3 rounded-xl flex-1 border border-gray-100">
                    <FileText className="w-6 h-6 text-primary" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold truncate">{selectedFile.name}</p>
                      <p className="text-[10px] text-gray-400 uppercase">Sẵn sàng để gửi</p>
                    </div>
                    <button onClick={() => setSelectedFile(null)} className="p-1 hover:bg-gray-200 rounded-full transition-colors">
                      <X className="w-4 h-4 text-gray-500" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Input Area */}
            <div className="p-4 bg-white border-t border-gray-100 shrink-0">
              <form onSubmit={handleSend} className="flex items-center gap-2">
                <input 
                  type="file" 
                  ref={fileInputRef}
                  className="hidden" 
                  onChange={(e) => handleFileChange(e, "file")}
                />
                <input 
                  type="file" 
                  ref={imageInputRef}
                  accept="image/*"
                  className="hidden" 
                  onChange={(e) => handleFileChange(e, "image")}
                />
                
                <button 
                  type="button" 
                  onClick={() => fileInputRef.current?.click()} 
                  className="p-2 text-gray-400 hover:text-primary transition-colors rounded-full hover:bg-gray-50"
                  title="Gửi tệp"
                >
                  <Paperclip className="w-5 h-5" />
                </button>
                <button 
                  type="button" 
                  onClick={() => imageInputRef.current?.click()} 
                  className="p-2 text-gray-400 hover:text-primary transition-colors rounded-full hover:bg-gray-50"
                  title="Gửi ảnh"
                >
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
                  disabled={!content.trim() && !selectedFile}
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
