import { useState, useEffect, useRef } from 'react';
import { Send, Loader2, Search, MessageSquare, Video } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import VideoClipCard from './VideoClipCard';

const ChatInterface = ({ onSearch, onClipClick }) => {
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [mode, setMode] = useState('video_search'); // 'chat' or 'video_search'
  const messagesEndRef = useRef(null);
  const chatContainerRef = useRef(null);

  // Load messages from localStorage on mount
  useEffect(() => {
    const savedMessages = localStorage.getItem('chatMessages');
    if (savedMessages) {
      try {
        setMessages(JSON.parse(savedMessages));
      } catch (error) {
        console.error('Error loading messages:', error);
      }
    }
  }, []);

  // Save messages to localStorage whenever they change
  useEffect(() => {
    if (messages.length > 0) {
      localStorage.setItem('chatMessages', JSON.stringify(messages));
    }
  }, [messages]);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!inputValue.trim() || isLoading) return;

    const userMessage = {
      id: Date.now(),
      type: 'user',
      content: inputValue.trim(),
      timestamp: new Date().toISOString(),
    };

    // Add user message
    setMessages((prev) => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    try {
      // Call the search API with mode
      const response = await onSearch(userMessage.content, mode);
      
      // Add assistant message with video results and optional text message
      const assistantMessage = {
        id: Date.now() + 1,
        type: 'assistant',
        content: response.clips,
        query: userMessage.content,
        total: response.total,
        message: response.message, // Textual response from chat mode
        timestamp: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error) {
      // Add error message
      const errorMessage = {
        id: Date.now() + 1,
        type: 'assistant',
        content: [],
        error: 'Failed to search videos. Please try again.',
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const clearChat = () => {
    setMessages([]);
    localStorage.removeItem('chatMessages');
  };

  return (
    <div className="flex flex-col h-screen w-full">
      {/* Chat Messages Area */}
      <div
        ref={chatContainerRef}
        className={`flex-1 overflow-y-auto px-4 py-6 ${
          messages.length === 0 ? 'flex items-center justify-center' : 'space-y-6'
        }`}
        style={{ paddingBottom: messages.length === 0 ? '0' : '120px' }}
      >
        {messages.length === 0 ? (
          <div className="text-center w-full max-w-2xl mx-auto">
            <h1 className="text-5xl font-extrabold bg-gradient-to-r from-blue-600 to-blue-400 bg-clip-text text-transparent mb-3">
              Where should we begin?
            </h1>
            <p className="text-blue-600 text-lg mb-8">
              {mode === 'chat' ? 'Chat with your video library' : 'Search your video library with natural language'}
            </p>
            
            {/* Search Bar - Centered with inline mode toggle */}
            <div className="relative mb-6">
              <form onSubmit={handleSubmit} className="flex items-center gap-3">
                <div className="relative flex-1">
                  <div className="absolute left-6 top-4 text-gray-400">
                    <Search size={20} />
                  </div>
                  <input
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder={mode === 'chat' ? 'Ask about your videos...' : 'Search videos, actions, or objects...'}
                    className="w-full pt-4 pb-9 pl-14 pr-16 text-lg rounded-2xl border border-blue-200 focus:outline-none focus:ring-4 focus:ring-blue-200 focus:border-blue-400 shadow-sm hover:shadow-md transition-all"
                    disabled={isLoading}
                  />
                  
                  {/* Mode Toggle Buttons - Inside search bar at bottom left */}
                  <div className="absolute left-4 bottom-2 flex gap-1">
                    <button
                      type="button"
                      onClick={() => setMode('chat')}
                      className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium transition-all ${
                        mode === 'chat'
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      <MessageSquare size={12} />
                      <span>Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('video_search')}
                      className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium transition-all ${
                        mode === 'video_search'
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      <Video size={12} />
                      <span>Video</span>
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isLoading || !inputValue.trim()}
                  className="p-4 bg-blue-600 text-white rounded-full hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors shadow-md"
                >
                  <Send size={24} />
                </button>
              </form>
            </div>
            
            {/* Suggestion chips */}
            <div className="flex flex-wrap gap-2 justify-center">
              <button
                onClick={() => {
                  setInputValue('person walking in park');
                }}
                className="px-4 py-2 bg-white border border-blue-200 rounded-full hover:border-blue-600 hover:bg-blue-50 transition-all text-sm text-gray-700"
              >
                person walking in park
              </button>
              <button
                onClick={() => {
                  setInputValue('sunset scene');
                }}
                className="px-4 py-2 bg-white border border-blue-200 rounded-full hover:border-blue-600 hover:bg-blue-50 transition-all text-sm text-gray-700"
              >
                sunset scene
              </button>
              <button
                onClick={() => {
                  setInputValue('people talking');
                }}
                className="px-4 py-2 bg-white border border-blue-200 rounded-full hover:border-blue-600 hover:bg-blue-50 transition-all text-sm text-gray-700"
              >
                people talking
              </button>
            </div>
          </div>
        ) : (
          <>
            <AnimatePresence>
              {messages.map((message) => (
            <motion.div
              key={message.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              className={`flex ${
                message.type === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {message.type === 'user' ? (
                // User Message (Right side)
                <div className="max-w-md">
                  <div className="bg-blue-600 text-white rounded-2xl rounded-tr-sm px-6 py-3 shadow-md">
                    <p className="text-base">{message.content}</p>
                  </div>
                  <p className="text-xs text-gray-400 mt-1 text-right">
                    {new Date(message.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
              ) : (
                // Assistant Message (Left side) - Wide for videos
                <div className="max-w-5xl w-full">
                  <div className="bg-gray-100 rounded-2xl rounded-tl-sm px-6 py-4 shadow-md">
                    {message.error ? (
                      <p className="text-red-600">{message.error}</p>
                    ) : (
                      <div>
                        {/* Display textual message if present */}
                        {message.message && (
                          <div className="p-4 bg-white rounded-lg border border-blue-100">
                            <p className="text-gray-700 text-base leading-relaxed">{message.message}</p>
                          </div>
                        )}
                        
                        {/* Display video clips only if present */}
                        {message.content && message.content.length > 0 && (
                          <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 ${message.message ? 'mt-4' : ''}`}>
                            {message.content.slice(0, 6).map((clip, index) => (
                              <VideoClipCard
                                key={`${clip.video_id}-${clip.timestamp_start}-${index}`}
                                clip={clip}
                                onClick={onClipClick}
                              />
                            ))}
                          </div>
                        )}
                        
                        {/* Show "no videos" only if no message and no clips */}
                        {!message.message && (!message.content || message.content.length === 0) && (
                          <p className="text-gray-600">No videos found for your query.</p>
                        )}
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    {new Date(message.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
              )}
            </motion.div>
              ))}
            </AnimatePresence>

            {/* Loading indicator */}
            {isLoading && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex justify-start"
              >
                <div className="bg-gray-100 rounded-2xl rounded-tl-sm px-6 py-4 shadow-md">
                  <div className="flex items-center gap-2">
                    <Loader2 size={20} className="animate-spin text-blue-600" />
                    <span className="text-gray-600">Processing your request...</span>
                  </div>
                </div>
              </motion.div>
            )}

            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Search Bar - Fixed at bottom (only shown when messages exist) */}
      {messages.length > 0 && (
        <div className="fixed bottom-0 left-20 right-0 bg-white border-t border-gray-200 shadow-lg">
          <div className="max-w-4xl mx-auto px-6 py-4">
            <form onSubmit={handleSubmit} className="flex items-center gap-3">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder={mode === 'chat' ? 'Ask about your videos...' : 'Search videos, actions, or objects...'}
                  className="w-full pt-3 pb-9 px-6 text-base rounded-full border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent shadow-sm"
                  disabled={isLoading}
                />
                
                {/* Mode Toggle Buttons - Inside search bar at bottom left */}
                <div className="absolute left-4 bottom-2 flex gap-1">
                  <button
                    type="button"
                    onClick={() => setMode('chat')}
                    className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium transition-all ${
                      mode === 'chat'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    <MessageSquare size={12} />
                    <span>Chat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('video_search')}
                    className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium transition-all ${
                      mode === 'video_search'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    <Video size={12} />
                    <span>Video</span>
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={isLoading || !inputValue.trim()}
                className="p-3 bg-blue-600 text-white rounded-full hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors shadow-md"
              >
                <Send size={20} />
              </button>
            </form>
            
            <button
              onClick={clearChat}
              className="mt-2 text-xs text-gray-500 hover:text-gray-700 transition-colors"
            >
              Clear chat history
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatInterface;
