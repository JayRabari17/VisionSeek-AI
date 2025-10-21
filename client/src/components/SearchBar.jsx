import { useState } from 'react';
import { Search, X, Loader2, MessageSquare, Video } from 'lucide-react';

const SearchBar = ({ onSearch, isLoading, mode, setMode }) => {
  const [query, setQuery] = useState('');

  const handle_submit = (e) => {
    e.preventDefault();
    if (query.trim()) {
      onSearch(query);
    }
  };

  const clear_query = () => {
    setQuery('');
  };

  return (
    <form onSubmit={handle_submit} className="w-full">
      <div className="relative">
        <div className="absolute left-6 top-4 text-gray-400">
          <Search size={20} />
        </div>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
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
        
        {query && !isLoading && (
          <button
            type="button"
            onClick={clear_query}
            className="absolute right-6 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X size={20} />
          </button>
        )}
        
        {isLoading && (
          <div className="absolute right-6 top-1/2 -translate-y-1/2">
            <Loader2 size={20} className="animate-spin text-gray-600" />
          </div>
        )}
      </div>
    </form>
  );
};

export default SearchBar;
