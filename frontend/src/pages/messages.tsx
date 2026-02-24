import { useEffect, useState, useRef } from 'react';
import { MessageCircle, Send, Plus, Users, ArrowLeft, MapPin, Clock, AtSign, Play, Video, Film, X, Edit2, UserPlus, Check } from 'lucide-react';
import { chatAPI, matchesAPI, playersAPI, Conversation, ConversationDetail, ParticipantInfo, Match, Player } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

function getAuthHeaders(): HeadersInit {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  return {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
  };
}

interface Event {
  id: number;
  match_id: number;  // snake_case: fetched from FastAPI
  team: string;
  player: string;
  event_type: string;  // snake_case: fetched from FastAPI
  mins: number;
  secs: number;
  x: number;
  y: number;
}

interface EventClip {
  event: Event;
  match: Match | null;
}

export default function MessagesPage() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<ConversationDetail | null>(null);
  const [chatUsers, setChatUsers] = useState<ParticipantInfo[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showEventPicker, setShowEventPicker] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<string | null>(null);
  const [selectedClip, setSelectedClip] = useState<EventClip | null>(null);

  // Player tagging state
  const [showMentions, setShowMentions] = useState(false);
  const [mentionFilter, setMentionFilter] = useState('');
  const [mentionIndex, setMentionIndex] = useState(0);
  const [cursorPosition, setCursorPosition] = useState(0);

  // Conversation edit state
  const [editingTitle, setEditingTitle] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [showAddParticipants, setShowAddParticipants] = useState(false);
  const [selectedNewParticipants, setSelectedNewParticipants] = useState<string[]>([]);

  // New group chat state
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [selectedGroupMembers, setSelectedGroupMembers] = useState<string[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchData();
    // Poll for new messages every 10 seconds
    const interval = setInterval(fetchConversations, 10000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [selectedConversation?.messages]);

  async function fetchData() {
    if (!user) return;
    try {
      const [convos, users, matchData, playerData] = await Promise.all([
        chatAPI.getConversations(user.id),
        chatAPI.getChatUsers(),
        matchesAPI.getAll(),
        playersAPI.getAll(),
      ]);
      setConversations(convos);
      setChatUsers(users);
      setMatches(matchData);
      setPlayers(playerData);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }

  async function fetchConversations() {
    if (!user) return;
    try {
      const convos = await chatAPI.getConversations(user.id);
      setConversations(convos);
      // Refresh selected conversation if open
      if (selectedConversation) {
        const updated = await chatAPI.getConversation(selectedConversation.id);
        setSelectedConversation(updated);
      }
    } catch (error) {
      console.error('Failed to fetch conversations:', error);
    }
  }

  async function fetchEvents(matchId: string) {
    try {
      const res = await fetch(`${API_BASE}/api/events?match_id=${matchId}`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      setEvents(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Failed to fetch events:', error);
    }
  }

  async function openConversation(convId: string) {
    try {
      const conv = await chatAPI.getConversation(convId);
      setSelectedConversation(conv);
      setShowNewChat(false);
    } catch (error) {
      console.error('Failed to open conversation:', error);
    }
  }

  async function startNewConversation(targetUserId: string) {
    if (!user) return;
    try {
      const conv = await chatAPI.createConversation(
        { participantIds: [targetUserId] },
        user.id,
        user.name,
      );
      setSelectedConversation({
        ...conv,
        messages: [],
        participants: [],
      });
      setShowNewChat(false);
      fetchConversations();
    } catch (error) {
      console.error('Failed to create conversation:', error);
    }
  }

  async function createGroupChat() {
    if (selectedGroupMembers.length < 1 || !user) return;
    try {
      const trimmedName = groupName.trim();
      const conv = await chatAPI.createConversation(
        {
          participantIds: selectedGroupMembers,
          title: trimmedName.length > 0 ? trimmedName : undefined,
        },
        user.id,
        user.name,
      );
      // Set selected conversation with the returned data including title
      const fullConv = await chatAPI.getConversation(conv.id);
      setSelectedConversation(fullConv);
      setShowNewChat(false);
      setCreatingGroup(false);
      setGroupName('');
      setSelectedGroupMembers([]);
      fetchConversations();
    } catch (error) {
      console.error('Failed to create group:', error);
    }
  }

  function toggleGroupMember(userId: string) {
    if (selectedGroupMembers.includes(userId)) {
      setSelectedGroupMembers(selectedGroupMembers.filter(id => id !== userId));
    } else {
      setSelectedGroupMembers([...selectedGroupMembers, userId]);
    }
  }

  async function sendMessage() {
    if (!selectedConversation || !message.trim() || !user) return;

    try {
      const newMessage = await chatAPI.sendMessage(
        selectedConversation.id,
        {
          content: message,
          eventRef: selectedEvent ? String(selectedEvent.id) : undefined,
          eventType: selectedEvent?.event_type,
          eventPlayer: selectedEvent?.player,
          eventMinute: selectedEvent?.mins,
          matchId: selectedEvent?.match_id ? String(selectedEvent.match_id) : (selectedMatch ? String(selectedMatch) : undefined),
        },
        user.id,
        user.name,
      );

      setSelectedConversation({
        ...selectedConversation,
        messages: [...selectedConversation.messages, newMessage],
      });
      setMessage('');
      setSelectedEvent(null);
      setSelectedMatch(null);
      fetchConversations();
    } catch (error) {
      console.error('Failed to send message:', error);
    }
  }

  function scrollToBottom() {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }

  async function updateConversationTitle() {
    if (!selectedConversation || !newTitle.trim()) {
      setEditingTitle(false);
      return;
    }
    try {
      await chatAPI.updateConversation(selectedConversation.id, { title: newTitle.trim() });
      setSelectedConversation({ ...selectedConversation, title: newTitle.trim() });
      setEditingTitle(false);
      fetchConversations();
    } catch (error) {
      console.error('Failed to update title:', error);
    }
  }

  async function addParticipantsToConversation() {
    if (!selectedConversation || selectedNewParticipants.length === 0) {
      setShowAddParticipants(false);
      return;
    }
    try {
      await chatAPI.addParticipants(selectedConversation.id, selectedNewParticipants);
      // Refresh the conversation to get updated participants
      const refreshed = await chatAPI.getConversation(selectedConversation.id);
      setSelectedConversation(refreshed);
      setShowAddParticipants(false);
      setSelectedNewParticipants([]);
      fetchConversations();
    } catch (error) {
      console.error('Failed to add participants:', error);
    }
  }

  function toggleNewParticipant(userId: string) {
    if (selectedNewParticipants.includes(userId)) {
      setSelectedNewParticipants(selectedNewParticipants.filter(id => id !== userId));
    } else {
      setSelectedNewParticipants([...selectedNewParticipants, userId]);
    }
  }

  // Get users not already in the conversation
  const availableUsersToAdd = chatUsers.filter(u =>
    !selectedConversation?.participants.some(p => p.userId === u.userId)
  );

  function formatTime(dateStr: string) {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (diffDays === 1) {
      return 'Yesterday';
    } else if (diffDays < 7) {
      return date.toLocaleDateString([], { weekday: 'short' });
    } else {
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
  }

  function getRoleBadgeColor(role: string) {
    switch (role) {
      case 'admin': return 'bg-purple-100 text-purple-700';
      case 'coach': return 'bg-blaze-blue/20 text-blaze-blue';
      case 'player': return 'bg-blaze-green/20 text-blaze-green';
      default: return 'bg-blaze-surface-light text-blaze-text-secondary';
    }
  }

  function getEventColor(eventType: string) {
    const colors: Record<string, string> = {
      'Shot': 'bg-red-500/20 text-red-400 border-red-200',
      'Goal': 'bg-blaze-green/20 text-blaze-green border-green-200',
      'Pass': 'bg-blaze-blue/20 text-blaze-blue border-blaze-blue/30',
      'Tackle': 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
      'Foul': 'bg-orange-100 text-orange-700 border-orange-200',
      'Cross': 'bg-purple-100 text-purple-700 border-purple-200',
      'Interception': 'bg-teal-100 text-teal-700 border-teal-200',
      'Dribble': 'bg-indigo-100 text-indigo-700 border-indigo-200',
    };
    return colors[eventType] || 'bg-blaze-surface-light text-blaze-text-secondary border-blaze-border';
  }

  // Get filtered players/users for mention dropdown
  const mentionSuggestions = [
    ...players.map(p => ({ id: p.id, name: p.name, type: 'player' as const })),
    ...chatUsers.map(u => ({ id: u.userId, name: u.name, type: u.role as 'player' | 'coach' | 'admin' })),
  ].filter((item, index, self) =>
    // Remove duplicates by name
    self.findIndex(t => t.name.toLowerCase() === item.name.toLowerCase()) === index
  ).filter(item =>
    item.name.toLowerCase().includes(mentionFilter.toLowerCase())
  ).slice(0, 8);

  // Handle message input changes for @mentions
  function handleMessageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const value = e.target.value;
    const position = e.target.selectionStart || 0;
    setMessage(value);
    setCursorPosition(position);

    // Check if we're typing a mention
    const textBeforeCursor = value.slice(0, position);
    const mentionMatch = textBeforeCursor.match(/@(\w*)$/);

    if (mentionMatch) {
      setMentionFilter(mentionMatch[1]);
      setShowMentions(true);
      setMentionIndex(0);
    } else {
      setShowMentions(false);
      setMentionFilter('');
    }
  }

  // Insert selected mention into message
  function insertMention(name: string) {
    const textBeforeCursor = message.slice(0, cursorPosition);
    const textAfterCursor = message.slice(cursorPosition);
    const mentionMatch = textBeforeCursor.match(/@(\w*)$/);

    if (mentionMatch) {
      const beforeMention = textBeforeCursor.slice(0, -mentionMatch[0].length);
      const newMessage = `${beforeMention}@${name} ${textAfterCursor}`;
      setMessage(newMessage);
      setShowMentions(false);
      setMentionFilter('');

      // Focus back on input
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          const newPosition = beforeMention.length + name.length + 2;
          inputRef.current.setSelectionRange(newPosition, newPosition);
        }
      }, 0);
    }
  }

  // Handle keyboard navigation in mention dropdown
  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showMentions) {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendMessage();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setMentionIndex((prev) => (prev + 1) % mentionSuggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setMentionIndex((prev) => (prev - 1 + mentionSuggestions.length) % mentionSuggestions.length);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      if (mentionSuggestions.length > 0) {
        insertMention(mentionSuggestions[mentionIndex].name);
      }
    } else if (e.key === 'Escape') {
      setShowMentions(false);
    }
  }

  // Parse message content to highlight @mentions
  function renderMessageContent(content: string, isOwnMessage: boolean) {
    const parts = content.split(/(@\w+)/g);
    return parts.map((part, i) => {
      if (part.startsWith('@')) {
        return (
          <span
            key={i}
            className={`font-semibold ${isOwnMessage ? 'text-green-200' : 'text-blaze-green'}`}
          >
            {part}
          </span>
        );
      }
      return part;
    });
  }

  // Attach event clip
  function attachEventClip(event: Event) {
    const match = matches.find(m => m.id === String(event.match_id)) || null;
    setSelectedClip({ event, match });
    setSelectedEvent(event);
    setShowEventPicker(false);
    setSelectedMatch(null);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blaze-blue"></div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-blaze-text">Messages</h1>
        <p className="text-blaze-text-secondary">Chat with teammates and discuss game events</p>
      </div>

      <div className="bg-blaze-surface rounded-xl shadow-sm overflow-hidden" style={{ height: 'calc(100vh - 220px)' }}>
        <div className="flex h-full">
          {/* Conversation List */}
          <div className={`w-80 border-r flex flex-col ${selectedConversation ? 'hidden md:flex' : 'flex'}`}>
            <div className="p-4 border-b flex justify-between items-center">
              <h2 className="font-semibold text-blaze-text">Conversations</h2>
              <button
                onClick={() => setShowNewChat(true)}
                className="p-2 text-blaze-green hover:bg-blaze-green/10 rounded-lg"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>

            {showNewChat ? (
              <div className="flex-1 overflow-y-auto">
                <div className="p-4 border-b bg-blaze-surface-light">
                  <button
                    onClick={() => {
                      if (creatingGroup) {
                        setCreatingGroup(false);
                        setGroupName('');
                        setSelectedGroupMembers([]);
                      } else {
                        setShowNewChat(false);
                      }
                    }}
                    className="flex items-center text-sm text-blaze-text-secondary hover:text-blaze-text mb-2"
                  >
                    <ArrowLeft className="w-4 h-4 mr-1" />
                    Back
                  </button>
                  <h3 className="font-medium text-blaze-text">
                    {creatingGroup ? 'Create Group Chat' : 'Start New Chat'}
                  </h3>
                </div>

                {creatingGroup ? (
                  <div className="p-4">
                    {/* Group Name Input */}
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                        Group Name (optional)
                      </label>
                      <input
                        type="text"
                        value={groupName}
                        onChange={(e) => setGroupName(e.target.value)}
                        placeholder="e.g., Team Discussion, Coaches Only..."
                        className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:outline-none focus:border-blaze-green"
                      />
                    </div>

                    {/* Member Selection */}
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-blaze-text-secondary mb-2">
                        Select Members ({selectedGroupMembers.length} selected)
                      </label>
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {chatUsers.map((chatUser) => (
                          <button
                            key={chatUser.userId}
                            onClick={() => toggleGroupMember(chatUser.userId)}
                            className={`w-full p-3 flex items-center gap-3 rounded-lg transition-colors text-left ${
                              selectedGroupMembers.includes(chatUser.userId)
                                ? 'bg-blaze-green/10 border border-blaze-green/30'
                                : 'bg-blaze-surface-light hover:bg-blaze-surface border border-transparent'
                            }`}
                          >
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                              selectedGroupMembers.includes(chatUser.userId)
                                ? 'bg-blaze-green text-white'
                                : 'bg-blaze-surface text-blaze-text-secondary'
                            }`}>
                              {selectedGroupMembers.includes(chatUser.userId) ? (
                                <Check className="w-4 h-4" />
                              ) : (
                                <span className="font-medium text-sm">
                                  {chatUser.name.charAt(0).toUpperCase()}
                                </span>
                              )}
                            </div>
                            <div>
                              <p className="font-medium text-blaze-text">{chatUser.name}</p>
                              <span className={`text-xs px-1.5 py-0.5 rounded ${getRoleBadgeColor(chatUser.role)}`}>
                                {chatUser.role}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Create Button */}
                    <button
                      onClick={createGroupChat}
                      disabled={selectedGroupMembers.length < 1}
                      className="w-full py-2 bg-blaze-green text-white rounded-lg hover:bg-blaze-green/90 font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Create Group
                    </button>
                  </div>
                ) : chatUsers.length === 0 ? (
                  <div className="p-4 text-center text-blaze-text-secondary">
                    <Users className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">No team members found</p>
                    <p className="text-xs mt-1">Join a team to chat with others</p>
                  </div>
                ) : (
                  <>
                    {/* Create Group Button */}
                    <button
                      onClick={() => setCreatingGroup(true)}
                      className="w-full p-4 flex items-center hover:bg-blaze-green/10 transition-colors text-left border-b border-blaze-border"
                    >
                      <div className="w-10 h-10 rounded-full bg-blaze-green/20 flex items-center justify-center mr-3">
                        <Users className="w-5 h-5 text-blaze-green" />
                      </div>
                      <div>
                        <p className="font-medium text-blaze-green">Create Group Chat</p>
                        <p className="text-xs text-blaze-text-secondary">Add multiple members and name your group</p>
                      </div>
                    </button>

                    {/* Direct Messages */}
                    <div className="px-4 py-2 bg-blaze-surface-light border-b border-blaze-border">
                      <p className="text-xs font-medium text-blaze-text-muted uppercase tracking-wide">Direct Messages</p>
                    </div>
                    <div className="divide-y divide-blaze-border">
                      {chatUsers.map((chatUser) => (
                        <button
                          key={chatUser.userId}
                          onClick={() => startNewConversation(chatUser.userId)}
                          className="w-full p-4 flex items-center hover:bg-blaze-surface-light transition-colors text-left"
                        >
                          <div className="w-10 h-10 rounded-full bg-blaze-surface flex items-center justify-center mr-3">
                            <span className="text-blaze-text-secondary font-medium">
                              {chatUser.name.charAt(0).toUpperCase()}
                            </span>
                          </div>
                          <div>
                            <p className="font-medium text-blaze-text">{chatUser.name}</p>
                            <span className={`text-xs px-2 py-0.5 rounded-full ${getRoleBadgeColor(chatUser.role)}`}>
                              {chatUser.role}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto">
                {conversations.length === 0 ? (
                  <div className="p-8 text-center text-blaze-text-secondary">
                    <MessageCircle className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p>No conversations yet</p>
                    <button
                      onClick={() => setShowNewChat(true)}
                      className="mt-3 text-blaze-green hover:text-blaze-green text-sm font-medium"
                    >
                      Start a new chat
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-blaze-border">
                    {conversations.map((conv) => {
                      const isGroup = conv.participantIds.length > 2;
                      return (
                        <button
                          key={conv.id}
                          onClick={() => openConversation(conv.id)}
                          className={`w-full p-4 flex items-start hover:bg-blaze-surface-light transition-colors text-left ${
                            selectedConversation?.id === conv.id ? 'bg-blaze-green/10' : ''
                          }`}
                        >
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center mr-3 flex-shrink-0 ${
                            isGroup ? 'bg-blaze-blue/20' : 'bg-blaze-green/20'
                          }`}>
                            {isGroup ? (
                              <Users className={`w-5 h-5 text-blaze-blue`} />
                            ) : (
                              <span className="text-blaze-green font-medium">
                                {conv.title?.charAt(0).toUpperCase() || 'C'}
                              </span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-start">
                              <div className="flex items-center gap-2 min-w-0">
                                <p className="font-medium text-blaze-text truncate">{conv.title}</p>
                                {isGroup && (
                                  <span className="text-xs text-blaze-text-muted flex-shrink-0">
                                    ({conv.participantIds.length})
                                  </span>
                                )}
                              </div>
                              {conv.lastMessage && (
                                <span className="text-xs text-blaze-text-muted flex-shrink-0 ml-2">
                                  {formatTime(conv.lastMessage.createdAt)}
                                </span>
                              )}
                            </div>
                            {/* Show participant count for groups */}
                            {isGroup && (
                              <p className="text-xs text-blaze-text-muted truncate">
                                {conv.participantIds.length} members
                              </p>
                            )}
                            {conv.lastMessage && (
                              <p className="text-sm text-blaze-text-secondary truncate mt-0.5">
                                {conv.lastMessage.senderId === user?.id ? 'You: ' : ''}
                                {conv.lastMessage.content}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Chat Area */}
          <div className={`flex-1 flex flex-col ${selectedConversation ? 'flex' : 'hidden md:flex'}`}>
            {selectedConversation ? (
              <>
                {/* Chat Header */}
                <div className="p-4 border-b flex items-center justify-between">
                  <div className="flex items-center flex-1">
                    <button
                      onClick={() => setSelectedConversation(null)}
                      className="md:hidden mr-3 p-1 hover:bg-blaze-surface-light rounded"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    {(() => {
                      const isGroupChat = selectedConversation.participants.length > 2;
                      return (
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center mr-3 ${
                          isGroupChat ? 'bg-blaze-blue/20' : 'bg-blaze-green/20'
                        }`}>
                          {isGroupChat ? (
                            <Users className="w-5 h-5 text-blaze-blue" />
                          ) : (
                            <span className="text-blaze-green font-medium">
                              {selectedConversation.title?.charAt(0).toUpperCase() || 'C'}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                    <div className="flex-1">
                      {editingTitle ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={newTitle}
                            onChange={(e) => setNewTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') updateConversationTitle();
                              if (e.key === 'Escape') setEditingTitle(false);
                            }}
                            className="px-2 py-1 border border-blaze-border rounded bg-blaze-surface-light text-blaze-text font-semibold focus:outline-none focus:border-blaze-green"
                            placeholder="Enter chat name..."
                            autoFocus
                          />
                          <button
                            onClick={updateConversationTitle}
                            className="p-1 text-blaze-green hover:bg-blaze-green/10 rounded"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setEditingTitle(false)}
                            className="p-1 text-blaze-text-muted hover:text-blaze-text-secondary hover:bg-blaze-surface-light rounded"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-blaze-text">{selectedConversation.title}</h3>
                          <button
                            onClick={() => {
                              setNewTitle(selectedConversation.title || '');
                              setEditingTitle(true);
                            }}
                            className="p-1 text-blaze-text-muted hover:text-blaze-blue transition-colors"
                            title="Rename chat"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      <p className="text-xs text-blaze-text-secondary">
                        {selectedConversation.participants.length} members: {selectedConversation.participants.map(p => p.name).join(', ')}
                      </p>
                    </div>
                  </div>

                  {/* Add Participants Button */}
                  <div className="relative">
                    <button
                      onClick={() => setShowAddParticipants(!showAddParticipants)}
                      className={`p-2 rounded-lg transition-colors ${
                        showAddParticipants
                          ? 'bg-blaze-green/20 text-blaze-green'
                          : 'text-blaze-text-muted hover:text-blaze-green hover:bg-blaze-surface-light'
                      }`}
                      title="Add participants"
                    >
                      <UserPlus className="w-5 h-5" />
                    </button>

                    {/* Add Participants Dropdown */}
                    {showAddParticipants && (
                      <div className="absolute right-0 top-full mt-2 w-72 bg-blaze-surface rounded-xl shadow-lg border border-blaze-border z-50">
                        <div className="p-3 border-b border-blaze-border">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <UserPlus className="w-4 h-4 text-blaze-green" />
                              <h4 className="font-semibold text-blaze-text text-sm">Add Participants</h4>
                            </div>
                            <button
                              onClick={() => {
                                setShowAddParticipants(false);
                                setSelectedNewParticipants([]);
                              }}
                              className="text-blaze-text-muted hover:text-blaze-text-secondary"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        <div className="max-h-64 overflow-y-auto">
                          {availableUsersToAdd.length === 0 ? (
                            <div className="p-4 text-center text-blaze-text-secondary text-sm">
                              <Users className="w-8 h-8 mx-auto mb-2 opacity-50" />
                              <p>All team members are already in this chat</p>
                            </div>
                          ) : (
                            <div className="p-2">
                              {availableUsersToAdd.map((chatUser) => (
                                <button
                                  key={chatUser.userId}
                                  onClick={() => toggleNewParticipant(chatUser.userId)}
                                  className={`w-full p-2 flex items-center gap-3 rounded-lg transition-colors text-left ${
                                    selectedNewParticipants.includes(chatUser.userId)
                                      ? 'bg-blaze-green/10 border border-blaze-green/30'
                                      : 'hover:bg-blaze-surface-light'
                                  }`}
                                >
                                  <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                    selectedNewParticipants.includes(chatUser.userId)
                                      ? 'bg-blaze-green text-white'
                                      : 'bg-blaze-surface-light text-blaze-text-secondary'
                                  }`}>
                                    {selectedNewParticipants.includes(chatUser.userId) ? (
                                      <Check className="w-4 h-4" />
                                    ) : (
                                      <span className="font-medium text-sm">
                                        {chatUser.name.charAt(0).toUpperCase()}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex-1">
                                    <p className="font-medium text-blaze-text text-sm">{chatUser.name}</p>
                                    <span className={`text-xs px-1.5 py-0.5 rounded ${getRoleBadgeColor(chatUser.role)}`}>
                                      {chatUser.role}
                                    </span>
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        {selectedNewParticipants.length > 0 && (
                          <div className="p-3 border-t border-blaze-border">
                            <button
                              onClick={addParticipantsToConversation}
                              className="w-full py-2 bg-blaze-green text-white rounded-lg hover:bg-blaze-green/90 font-medium text-sm transition-colors"
                            >
                              Add {selectedNewParticipants.length} participant{selectedNewParticipants.length > 1 ? 's' : ''}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {selectedConversation.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${msg.senderId === user?.id ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[70%] rounded-2xl px-4 py-2 ${
                          msg.senderId === user?.id
                            ? 'bg-blaze-blue text-white'
                            : 'bg-blaze-surface-light text-blaze-text'
                        }`}
                      >
                        {msg.senderId !== user?.id && (
                          <p className="text-xs font-medium mb-1 opacity-70">{msg.senderName}</p>
                        )}

                        {/* Event Clip Reference */}
                        {msg.eventType && !msg.clipId && (
                          <div className={`mb-2 p-3 rounded-lg text-xs border ${
                            msg.senderId === user?.id
                              ? 'bg-green-700 border-blaze-blue'
                              : 'bg-blaze-surface-light border-blaze-border'
                          }`}>
                            <div className="flex items-center gap-2 mb-1">
                              <Video className="w-3 h-3" />
                              <span className="font-semibold uppercase tracking-wide">Event Clip</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                                msg.senderId === user?.id ? 'bg-blaze-blue' : getEventColor(msg.eventType)
                              }`}>
                                {msg.eventType}
                              </span>
                              {msg.eventMinute !== null && (
                                <span className="flex items-center opacity-80">
                                  <Play className="w-3 h-3 mr-1" />
                                  {msg.eventMinute}&apos;
                                </span>
                              )}
                            </div>
                            {msg.eventPlayer && (
                              <p className="mt-1 font-medium">{msg.eventPlayer}</p>
                            )}
                            {msg.matchInfo && (
                              <p className="opacity-70 mt-0.5">{msg.matchInfo}</p>
                            )}
                          </div>
                        )}

                        {/* Video Clip Card */}
                        {msg.clipId && (
                          <div className={`mb-2 p-3 rounded-lg text-xs border ${
                            msg.senderId === user?.id
                              ? 'bg-blue-800/60 border-blue-500/50'
                              : 'bg-blaze-surface-light border-blaze-border'
                          }`}>
                            <div className="flex items-center gap-2 mb-1">
                              <Film className="w-3 h-3" />
                              <span className="font-semibold uppercase tracking-wide">Video Clip</span>
                            </div>
                            <p className="font-medium mt-1">{msg.clipTitle || 'Untitled Clip'}</p>
                            {msg.eventType && (
                              <div className="flex items-center gap-2 mt-1">
                                <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                                  msg.senderId === user?.id ? 'bg-blaze-blue' : getEventColor(msg.eventType)
                                }`}>
                                  {msg.eventType}
                                </span>
                                {msg.eventPlayer && (
                                  <span className="opacity-80">{msg.eventPlayer}</span>
                                )}
                              </div>
                            )}
                            <button
                              onClick={() => window.open(`/clips`, '_blank')}
                              className={`mt-2 flex items-center gap-1 text-xs font-medium ${
                                msg.senderId === user?.id ? 'text-blue-200 hover:text-white' : 'text-blaze-blue hover:text-blaze-blue-light'
                              }`}
                            >
                              <Play className="w-3 h-3" />
                              View Clip
                            </button>
                          </div>
                        )}

                        <p>{renderMessageContent(msg.content, msg.senderId === user?.id)}</p>
                        <p className={`text-xs mt-1 ${
                          msg.senderId === user?.id ? 'text-green-200' : 'text-blaze-text-muted'
                        }`}>
                          {formatTime(msg.createdAt)}
                        </p>
                      </div>
                    </div>
                  ))}
                  <div ref={messagesEndRef} />
                </div>

                {/* Event Clip Picker */}
                {showEventPicker && (
                  <div className="border-t p-4 bg-blaze-surface-light max-h-64 overflow-y-auto">
                    <div className="flex justify-between items-center mb-3">
                      <div className="flex items-center gap-2">
                        <Video className="w-4 h-4 text-blaze-green" />
                        <h4 className="font-semibold text-sm">Attach Event Clip</h4>
                      </div>
                      <button
                        onClick={() => {
                          setShowEventPicker(false);
                          setSelectedMatch(null);
                        }}
                        className="text-blaze-text-muted hover:text-blaze-text-secondary"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    {!selectedMatch ? (
                      <div className="space-y-2">
                        <p className="text-xs text-blaze-text-secondary mb-2">Select a match to view events:</p>
                        {matches.slice(0, 10).map((match) => (
                          <button
                            key={match.id}
                            onClick={() => {
                              setSelectedMatch(match.id);
                              fetchEvents(match.id);
                            }}
                            className="w-full text-left px-4 py-3 rounded-lg border border-blaze-border hover:border-green-300 hover:bg-blaze-green/10 transition-colors"
                          >
                            <div className="flex justify-between items-center">
                              <span className="font-medium">vs {match.opponent}</span>
                              <span className="text-xs text-blaze-text-secondary">
                                {new Date(match.date).toLocaleDateString()}
                              </span>
                            </div>
                            <div className="text-xs text-blaze-text-secondary mt-1">
                              {match.homeScore} - {match.awayScore}
                            </div>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <button
                          onClick={() => setSelectedMatch(null)}
                          className="flex items-center text-xs text-blaze-green hover:text-blaze-green mb-3"
                        >
                          <ArrowLeft className="w-3 h-3 mr-1" />
                          Back to matches
                        </button>
                        {events.length === 0 ? (
                          <div className="text-center py-6 text-blaze-text-secondary">
                            <Video className="w-8 h-8 mx-auto mb-2 opacity-50" />
                            <p className="text-sm">No events tagged for this match</p>
                            <p className="text-xs mt-1">Import events from the Events page</p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 gap-2">
                            {events.map((event) => (
                              <button
                                key={event.id}
                                onClick={() => attachEventClip(event)}
                                className="w-full text-left px-4 py-3 rounded-lg border border-blaze-border hover:border-green-300 hover:bg-blaze-green/10 transition-colors"
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${getEventColor(event.event_type)}`}>
                                      {event.event_type}
                                    </span>
                                    <span className="font-medium text-blaze-text">{event.player}</span>
                                  </div>
                                  <div className="flex items-center gap-1 text-blaze-text-secondary">
                                    <Play className="w-3 h-3" />
                                    <span className="font-mono text-xs">{event.mins}&apos;</span>
                                  </div>
                                </div>
                                <p className="text-xs text-blaze-text-secondary mt-1">
                                  {event.team} • Position ({Math.round(event.x)}, {Math.round(event.y)})
                                </p>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Selected Event Clip Preview */}
                {selectedClip && (
                  <div className="px-4 pb-2">
                    <div className="flex items-center gap-3 bg-blaze-green/10 border border-green-200 text-blaze-green px-4 py-3 rounded-lg">
                      <Video className="w-5 h-5 text-blaze-green flex-shrink-0" />
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${getEventColor(selectedClip.event.event_type)}`}>
                            {selectedClip.event.event_type}
                          </span>
                          <span className="font-medium">{selectedClip.event.player}</span>
                          <span className="text-blaze-green">({selectedClip.event.mins}&apos;)</span>
                        </div>
                        {selectedClip.match && (
                          <p className="text-xs text-blaze-green mt-1">
                            vs {selectedClip.match.opponent} • {new Date(selectedClip.match.date).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() => {
                          setSelectedClip(null);
                          setSelectedEvent(null);
                        }}
                        className="text-blaze-green hover:text-blaze-green"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Message Input */}
                <div className="p-4 border-t relative">
                  {/* Mention Suggestions Dropdown */}
                  {showMentions && mentionSuggestions.length > 0 && (
                    <div className="absolute bottom-full left-4 right-4 mb-2 bg-blaze-surface rounded-lg shadow-lg border border-blaze-border max-h-48 overflow-y-auto">
                      <div className="px-3 py-2 border-b bg-blaze-surface-light">
                        <div className="flex items-center gap-2 text-xs text-blaze-text-secondary">
                          <AtSign className="w-3 h-3" />
                          <span>Tag a player or teammate</span>
                        </div>
                      </div>
                      {mentionSuggestions.map((item, index) => (
                        <button
                          key={`${item.type}-${item.id}`}
                          onClick={() => insertMention(item.name)}
                          className={`w-full px-3 py-2 flex items-center gap-3 text-left transition-colors ${
                            index === mentionIndex ? 'bg-blaze-green/10' : 'hover:bg-blaze-surface-light'
                          }`}
                        >
                          <div className="w-8 h-8 rounded-full bg-blaze-green/20 flex items-center justify-center flex-shrink-0">
                            <span className="text-blaze-green font-medium text-sm">
                              {item.name.charAt(0).toUpperCase()}
                            </span>
                          </div>
                          <div className="flex-1">
                            <p className="font-medium text-blaze-text">{item.name}</p>
                            <span className={`text-xs px-1.5 py-0.5 rounded ${getRoleBadgeColor(item.type)}`}>
                              {item.type}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setShowEventPicker(!showEventPicker)}
                      className={`p-2 rounded-lg transition-colors ${
                        showEventPicker ? 'bg-blaze-green/20 text-blaze-green' : 'text-blaze-text-muted hover:text-blaze-text-secondary hover:bg-blaze-surface-light'
                      }`}
                      title="Attach event clip"
                    >
                      <Video className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => {
                        setMessage(message + '@');
                        inputRef.current?.focus();
                        setTimeout(() => {
                          setShowMentions(true);
                          setMentionFilter('');
                        }, 0);
                      }}
                      className="p-2 text-blaze-text-muted hover:text-blaze-text-secondary hover:bg-blaze-surface-light rounded-lg transition-colors"
                      title="Tag a player"
                    >
                      <AtSign className="w-5 h-5" />
                    </button>
                    <input
                      ref={inputRef}
                      type="text"
                      value={message}
                      onChange={handleMessageChange}
                      onKeyDown={handleKeyDown}
                      placeholder="Type a message... Use @ to tag players"
                      className="flex-1 px-4 py-2 border border-blaze-border rounded-full focus:outline-none focus:border-green-500"
                    />
                    <button
                      onClick={sendMessage}
                      disabled={!message.trim()}
                      className="p-2 bg-blaze-blue text-white rounded-full hover:bg-blaze-blue-light disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Send className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-blaze-text-muted">
                <div className="text-center">
                  <MessageCircle className="w-16 h-16 mx-auto mb-4 opacity-30" />
                  <p>Select a conversation or start a new chat</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
