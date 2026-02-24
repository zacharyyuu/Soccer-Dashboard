import { useState, useEffect, useRef } from 'react';
import { Send, Bot, User, Sparkles } from 'lucide-react';
import { coachAPI, playersAPI, Player, CoachAIResponse } from '@/lib/api';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  statsContext?: Record<string, unknown> | null;
}

const SUGGESTED_QUESTIONS = [
  "How can I improve my sprint speed?",
  "What exercises help prevent hamstring injuries?",
  "How should I structure my gym sessions?",
  "What's a good recovery routine after matches?",
  "How can I build more endurance?",
  "What nutrition tips for match day?",
];

export default function CoachAIPage() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function fetchPlayers() {
      try {
        const data = await playersAPI.getAll();
        setPlayers(data);
      } catch (error) {
        console.error('Failed to fetch players:', error);
      }
    }
    fetchPlayers();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMessage = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setLoading(true);

    try {
      const response: CoachAIResponse = await coachAPI.chat({
        player_id: selectedPlayer ? parseInt(selectedPlayer) || undefined : undefined,
        question: userMessage,
        include_stats: true,
      });

      setMessages(prev => [...prev, {
        role: 'assistant',
        content: response.response,
        statsContext: response.stats_context,
      }]);
    } catch (error) {
      console.error('Failed to get AI response:', error);
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: 'Sorry, I encountered an error. Please try again.',
      }]);
    } finally {
      setLoading(false);
    }
  }

  function handleSuggestedQuestion(question: string) {
    setInput(question);
  }

  function getPlayerName(id: string | null) {
    if (!id) return 'General';
    return players.find(p => p.id === id)?.name || 'Unknown';
  }

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col">
      <div className="flex justify-between items-center mb-4">
        <div>
          <h1 className="text-3xl font-bold text-blaze-text">Fitness Coach AI</h1>
          <p className="text-sm text-blaze-text-secondary">Personal fitness & conditioning support</p>
        </div>
        <div className="flex items-center space-x-4">
          <label className="text-sm text-blaze-text-secondary">Analyze player:</label>
          <select
            value={selectedPlayer || ''}
            onChange={(e) => setSelectedPlayer(e.target.value || null)}
            className="px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
          >
            <option value="">General advice</option>
            {players.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Chat Container */}
      <div className="flex-1 bg-blaze-surface rounded-xl shadow-sm flex flex-col overflow-hidden">
        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center">
              <div className="w-16 h-16 bg-blaze-green/20 rounded-full flex items-center justify-center mb-4">
                <Sparkles className="w-8 h-8 text-blaze-green" />
              </div>
              <h2 className="text-xl font-semibold text-blaze-text mb-2">
                Welcome to Fitness Coach AI
              </h2>
              <p className="text-blaze-text-secondary mb-6 max-w-md">
                Your personal fitness and conditioning assistant. Ask me about strength training,
                injury prevention, recovery, nutrition, and physical development.
                {selectedPlayer && ` I'll analyze ${getPlayerName(selectedPlayer)}'s fitness data to give personalized advice.`}
              </p>

              {/* Suggested Questions */}
              <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                {SUGGESTED_QUESTIONS.map((question, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSuggestedQuestion(question)}
                    className="px-3 py-2 bg-blaze-surface-light hover:bg-blaze-surface rounded-lg text-sm text-blaze-text-secondary transition-colors"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((message, idx) => (
                <div
                  key={idx}
                  className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`flex max-w-[80%] ${
                      message.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                    }`}
                  >
                    <div
                      className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                        message.role === 'user'
                          ? 'bg-blaze-blue ml-3'
                          : 'bg-blaze-surface mr-3'
                      }`}
                    >
                      {message.role === 'user' ? (
                        <User className="w-4 h-4 text-white" />
                      ) : (
                        <Bot className="w-4 h-4 text-blaze-text-secondary" />
                      )}
                    </div>
                    <div
                      className={`px-4 py-3 rounded-2xl ${
                        message.role === 'user'
                          ? 'bg-blaze-blue text-white'
                          : 'bg-blaze-surface-light text-blaze-text'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{message.content}</p>
                      {message.statsContext && (
                        <div className="mt-2 pt-2 border-t border-blaze-border text-xs text-blaze-text-secondary">
                          Stats analyzed: {message.statsContext.player_name as string || 'Team'}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {loading && (
                <div className="flex justify-start">
                  <div className="flex">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blaze-surface flex items-center justify-center mr-3">
                      <Bot className="w-4 h-4 text-blaze-text-secondary" />
                    </div>
                    <div className="px-4 py-3 rounded-2xl bg-blaze-surface-light">
                      <div className="flex space-x-2">
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                        <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {/* Input */}
        <div className="border-t p-4">
          <form onSubmit={handleSubmit} className="flex space-x-4">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask about fitness, recovery, nutrition${selectedPlayer ? ` for ${getPlayerName(selectedPlayer)}` : ''}...`}
              className="flex-1 px-4 py-3 border border-blaze-border rounded-xl focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
              disabled={loading}
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="px-6 py-3 bg-blaze-blue text-white rounded-xl hover:bg-blaze-blue-light transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>
        </div>
      </div>

      {/* Info Box */}
      <div className="mt-4 bg-blaze-blue/10 border border-blaze-blue/30 rounded-xl p-4 text-sm text-blaze-blue">
        <strong>Note:</strong> This AI focuses on <span className="font-semibold">personal fitness and conditioning</span> support
        — including strength training, injury prevention, recovery protocols, nutrition, and physical development.
        For tactical and game strategy advice, please consult your team coach directly.
      </div>
      <div className="mt-2 bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4 text-sm text-yellow-300">
        <strong>Tip:</strong> Select a player from the dropdown to get personalized fitness advice based on their physical stats and performance data.
        {!process.env.NEXT_PUBLIC_API_URL && (
          <span className="block mt-1">
            Note: Set ANTHROPIC_API_KEY in the backend for full AI responses.
          </span>
        )}
      </div>
    </div>
  );
}
