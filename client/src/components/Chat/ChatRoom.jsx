import { useState, useEffect, useRef, useCallback } from 'react';
import { useSocket } from '../../contexts/SocketContext';
import { useUser } from '../../contexts/UserContext';
import Sidebar from '../Layout/Sidebar';
import MessageBubble from './MessageBubble';
import MessageInput from './MessageInput';
import { getFlag } from '../../utils/languages';
import { encryptMessage, decryptMessage } from '../../utils/crypto';
import { parseNameAndAvatar } from '../../utils/avatar';

export default function ChatRoom() {
  const { socket, isConnected } = useSocket();
  const { user, roomCode, encryptionKey, leaveRoom } = useUser();
  const [messages, setMessages] = useState([]);
  const [users, setUsers] = useState([]);
  const [translating, setTranslating] = useState(null);
  const [activePanel, setActivePanel] = useState('chat'); // 'sidebar' | 'chat'
  const [editingMessage, setEditingMessage] = useState(null); // null | { id, text }
  const [copied, setCopied] = useState(false);
  const messagesEndRef = useRef(null);
  const chatContainerRef = useRef(null);

  const handleCopyShareLink = useCallback(() => {
    const link = `${window.location.origin}/?room=${roomCode}`;
    navigator.clipboard.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [roomCode]);

  // Auto-scroll to bottom
  const scrollToBottom = useCallback(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // Auto-join room on socket connection/reconnection or page refresh
  useEffect(() => {
    if (!socket || !isConnected || !user || !roomCode) return;

    socket.emit('join-room', { roomCode, userId: user.id, userName: user.name, userLang: user.lang }, (res) => {
      if (res.error) {
        console.error('[ChatRoom] Auto-join failed:', res.error);
        // If join failed (e.g. room deleted or name taken), leave the room in UI
        leaveRoom();
      } else {
        console.log('[ChatRoom] Auto-joined room:', res.roomCode);
        setUsers(res.users);
        if (res.messages && messages.length === 0) {
          setMessages(res.messages.map(msg => ({
            ...msg,
            translatedText: decryptMessage(msg.translatedText, encryptionKey || roomCode),
            originalText: decryptMessage(msg.originalText, encryptionKey || roomCode),
          })));
        }
      }
    });
  }, [socket, isConnected, user, roomCode, leaveRoom]);

  // Socket event listeners
  useEffect(() => {
    if (!socket) return;

    const handleReceiveMessage = (message) => {
      const decrypted = {
        ...message,
        translatedText: decryptMessage(message.translatedText, encryptionKey || roomCode),
        originalText: decryptMessage(message.originalText, encryptionKey || roomCode),
      };
      setMessages((prev) => [...prev, decrypted]);
      setTranslating(null);
    };

    const handleRoomUsers = ({ users: roomUsers }) => {
      setUsers(roomUsers);
    };

    const handleUserJoined = (joinedUser) => {
      // Add a system message
      const { name: cName, avatar: pAvatar } = parseNameAndAvatar(joinedUser.name);
      const avatarContent = joinedUser.avatar || pAvatar;
      const isEmoji = avatarContent && (avatarContent.length > 1 || avatarContent.charCodeAt(0) > 127);
      const displayName = isEmoji ? `${avatarContent} ${cName}` : cName;

      setMessages((prev) => [
        ...prev,
        {
          id: `system-${Date.now()}`,
          type: 'system',
          text: `${displayName} joined the room`,
          timestamp: Date.now(),
        },
      ]);
    };

    const handleUserLeft = ({ name, avatar }) => {
      const { name: cName, avatar: pAvatar } = parseNameAndAvatar(name);
      const avatarContent = avatar || pAvatar;
      const isEmoji = avatarContent && (avatarContent.length > 1 || avatarContent.charCodeAt(0) > 127);
      const displayName = isEmoji ? `${avatarContent} ${cName}` : cName;

      setMessages((prev) => [
        ...prev,
        {
          id: `system-${Date.now()}`,
          type: 'system',
          text: `${displayName} left the room`,
          timestamp: Date.now(),
        },
      ]);
    };

    const handleTranslating = ({ senderName }) => {
      setTranslating(parseNameAndAvatar(senderName).name);
      // Auto-clear after 5 seconds (safety net)
      setTimeout(() => setTranslating(null), 5000);
    };

    const handleMessageEdited = ({ id, translatedText, originalText }) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === id
            ? {
                ...msg,
                translatedText: decryptMessage(translatedText, encryptionKey || roomCode),
                originalText: decryptMessage(originalText, encryptionKey || roomCode),
                isEdited: true,
              }
            : msg
        )
      );
    };

    const handleMessageUnsent = ({ id }) => {
      setMessages((prev) => prev.filter((msg) => msg.id !== id));
    };

    const handleError = ({ message }) => {
      console.error('[Chat] Error:', message);
    };

    socket.on('receive-message', handleReceiveMessage);
    socket.on('room-users', handleRoomUsers);
    socket.on('user-joined', handleUserJoined);
    socket.on('user-left', handleUserLeft);
    socket.on('translating', handleTranslating);
    socket.on('message-edited', handleMessageEdited);
    socket.on('message-unsent', handleMessageUnsent);
    socket.on('error', handleError);

    return () => {
      socket.off('receive-message', handleReceiveMessage);
      socket.off('room-users', handleRoomUsers);
      socket.off('user-joined', handleUserJoined);
      socket.off('user-left', handleUserLeft);
      socket.off('translating', handleTranslating);
      socket.off('message-edited', handleMessageEdited);
      socket.off('message-unsent', handleMessageUnsent);
      socket.off('error', handleError);
    };
  }, [socket, roomCode]);

  const handleSendMessage = (text, file) => {
    if (!socket || !roomCode) return;

    if (file) {
      const encryptedData = encryptMessage(file.data, encryptionKey || roomCode);
      socket.emit('send-message', {
        text: encryptedData,
        messageType: file.type,
        fileName: file.name,
        roomCode
      });
    }

    if (text && text.trim()) {
      if (editingMessage) {
        const encryptedText = encryptMessage(text, encryptionKey || roomCode);
        socket.emit('edit-message', { messageId: editingMessage.id, text: encryptedText, roomCode });
        setEditingMessage(null);
      } else {
        const encryptedText = encryptMessage(text, encryptionKey || roomCode);
        socket.emit('send-message', { text: encryptedText, roomCode });
      }
    }
  };

  const handleUnsend = (messageId) => {
    if (!socket || !roomCode) return;
    socket.emit('unsend-message', { messageId, roomCode });
  };

  const handleLeave = () => {
    if (socket) {
      socket.disconnect();
      socket.connect();
    }
    leaveRoom();
  };

  const { name: cleanName, avatar: parsedAvatar } = parseNameAndAvatar(user?.name);
  const isEmojiAvatar = parsedAvatar.length > 1 || parsedAvatar.charCodeAt(0) > 127;

  // Calculate header participants list
  const otherUsers = users.filter((u) => {
    const cleanU = parseNameAndAvatar(u.name).name;
    const cleanMe = parseNameAndAvatar(user?.name).name;
    return cleanU !== cleanMe;
  });
  const otherUsersNames = otherUsers.map((u) => {
    const { name: cName, avatar: pAvatar } = parseNameAndAvatar(u.name);
    const avatarContent = u.avatar || pAvatar;
    const isEmoji = avatarContent && (avatarContent.length > 1 || avatarContent.charCodeAt(0) > 127);
    return isEmoji ? `${avatarContent} ${cName}` : cName;
  });

  let participantsText = '';
  if (otherUsersNames.length === 0) {
    participantsText = 'Waiting for others...';
  } else if (otherUsersNames.length <= 3) {
    participantsText = `with ${otherUsersNames.join(', ')}`;
  } else {
    participantsText = `with ${otherUsersNames.slice(0, 3).join(', ')} and ${otherUsersNames.length - 3} more`;
  }

  return (
    <div className="h-[100dvh] w-full flex items-center justify-center bg-theme-outer p-0 md:p-6 overflow-hidden">
      {/* Outer Floating Container */}
      <div className="w-full h-full max-w-6xl md:h-[90vh] bg-theme-outer rounded-none md:rounded-2xl shadow-[0_0_50px_rgba(0,0,0,0.65)] border border-theme-divider flex overflow-hidden relative">
        
        {/* Left Sidebar Panel */}
        <div className={`${
          activePanel === 'sidebar' ? 'flex w-full' : 'hidden'
        } md:flex md:w-[280px] flex-shrink-0 border-r border-theme-divider`}>
          <Sidebar 
            users={users} 
            roomCode={roomCode} 
            onLeave={handleLeave} 
            onClose={() => setActivePanel('chat')} 
          />
        </div>

        {/* Right Chat Panel */}
        <div className={`${
          activePanel === 'chat' ? 'flex' : 'hidden'
        } md:flex flex-1 flex-col min-w-0 bg-theme-panel`}>
          
          {/* Top Bar */}
          <div className="h-14 px-4 flex items-center justify-between border-b border-theme-divider bg-theme-panel select-none">
            <div className="flex items-center gap-3 min-w-0">
              {/* Sidebar toggle menu button (Mobile only) */}
              <button
                onClick={() => setActivePanel('sidebar')}
                className="md:hidden p-2 rounded-xl bg-theme-sidebar border border-theme-divider text-gray-400 hover:text-white transition-all active:scale-95 flex items-center justify-center relative flex-shrink-0"
                title="Show participants and settings"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.109A11.386 11.386 0 0 1 10.089 18a11.374 11.374 0 0 1-5.003-1.05v-.109c0-1.113.285-2.16.786-3.07M19.5 7.572A3 3 0 1 1 19.5 1.5a3 3 0 0 1 0 6.072ZM10.5 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z" />
                </svg>
                {users.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-theme-accent text-white text-[9px] font-bold flex items-center justify-center border border-theme-panel shadow-sm">
                    {users.length}
                  </span>
                )}
              </button>
              
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-theme-primary leading-tight">To: Everyone</span>
                  <span className="text-gray-600 text-xs flex-shrink-0">·</span>
                  <span className="text-[11px] text-theme-accent bg-theme-accent-light px-2 py-0.5 rounded-full border border-theme-accent-border font-medium flex items-center gap-1 animate-fade-in flex-shrink-0">
                    <span className="leading-none">{getFlag(user.lang)}</span>
                    <span>{isEmojiAvatar ? parsedAvatar + ' ' : ''}{cleanName}</span>
                  </span>
                </div>
                <span className="text-[10px] text-theme-secondary truncate max-w-[180px] sm:max-w-xs leading-normal">
                  Room: {roomCode} • {participantsText}
                </span>
              </div>
            </div>
          </div>

          {/* Chat Messages Area */}
          <div
            ref={chatContainerRef}
            className="flex-1 overflow-y-auto px-4 py-3 space-y-4 scroll-smooth bg-transparent"
          >
            {/* Date separator pill TODAY in center */}
            {messages.length > 0 && (
              <div className="flex justify-center my-3">
                <span className="text-[10px] font-bold text-theme-secondary bg-theme-sidebar border border-theme-divider px-3 py-1 rounded-full uppercase tracking-wider">
                  Today
                </span>
              </div>
            )}

            {/* Welcome message */}
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center py-12 animate-fade-in select-none">
                <div className="w-16 h-16 rounded-2xl bg-theme-sidebar border border-theme-divider flex items-center justify-center mb-4 shadow-lg">
                  <span className="text-3xl">🌍</span>
                </div>
                <h3 className="text-base font-bold text-theme-primary mb-1">Room is ready!</h3>
                <p className="text-theme-secondary text-xs max-w-xs leading-relaxed mb-4">
                  Share the room code <span className="font-mono text-[#f0c040] font-bold">{roomCode}</span> with
                  others to start chatting across languages.
                </p>
                
                {/* Share Link Option */}
                <div className="w-full max-w-xs p-1 bg-theme-sidebar border border-theme-divider rounded-xl flex items-center gap-2 pointer-events-auto select-text shadow-md">
                  <input
                    type="text"
                    readOnly
                    value={`${window.location.origin}/?room=${roomCode}`}
                    className="flex-1 bg-transparent border-none text-[11px] font-mono text-theme-secondary px-2 focus:outline-none truncate"
                  />
                  <button
                    onClick={handleCopyShareLink}
                    className="flex-shrink-0 px-3.5 py-1.5 rounded-lg bg-theme-accent hover:bg-theme-accent-hover text-white text-[11px] font-semibold transition-all active:scale-95 shadow-sm cursor-pointer"
                  >
                    {copied ? 'Copied! 📋' : 'Copy Link 🔗'}
                  </button>
                </div>
              </div>
            )}

            {/* Message list */}
            {messages.map((msg) => {
              if (msg.type === 'system') {
                return (
                  <div key={msg.id} className="flex justify-center animate-fade-in">
                    <span className="text-[10px] text-theme-secondary bg-theme-sidebar border border-theme-divider px-3.5 py-1 rounded-full tracking-wider font-semibold">
                      {msg.text}
                    </span>
                  </div>
                );
              }
              return (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  currentUserId={socket?.id}
                  onEdit={(id, text) => setEditingMessage({ id, text })}
                  onUnsend={handleUnsend}
                />
              );
            })}

            {/* Translating indicator */}
            {translating && (
              <div className="flex items-center gap-1.5 text-xs text-theme-secondary pl-1.5 py-1 italic animate-pulse select-none">
                <span className="flex gap-0.5">
                  <span className="w-1.5 h-1.5 bg-theme-accent rounded-full animate-bounce" />
                  <span className="w-1.5 h-1.5 bg-theme-accent rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
                  <span className="w-1.5 h-1.5 bg-theme-accent rounded-full animate-bounce" style={{ animationDelay: '0.4s' }} />
                </span>
                <span>{translating} is translating...</span>
              </div>
            )}

            {/* Scroll anchor */}
            <div ref={messagesEndRef} />
          </div>

          {/* Message Input */}
          <MessageInput 
            onSend={handleSendMessage} 
            disabled={!isConnected}
            editingMessage={editingMessage}
            onCancelEdit={() => setEditingMessage(null)}
          />
        </div>
      </div>
    </div>
  );
}
