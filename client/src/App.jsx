import { useState } from 'react';
import Sidebar from './components/Sidebar';
import ChatInterface from './components/ChatInterface';
import VideoPlayer from './components/VideoPlayer';
import VideoUpload from './components/VideoUpload';
import VideoExplore from './components/VideoExplore';
import { searchClips } from './services/api';

function App() {
  const [currentPage, setCurrentPage] = useState('explore'); // 'search', 'upload', or 'explore'
  const [selectedClip, setSelectedClip] = useState(null);

  const handle_search = async (searchQuery, mode = 'video_search') => {
    const response = await searchClips(searchQuery, 10, mode);
    return response;
  };

  const handle_clip_click = (clip) => {
    setSelectedClip(clip);
  };

  const close_player = () => {
    setSelectedClip(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-blue-50">
      {/* Sidebar */}
      <Sidebar activeTab={currentPage} setActiveTab={setCurrentPage} />

      {/* Main Content - with left margin for fixed sidebar */}
      <main className="ml-20 min-h-screen">
        {currentPage === 'upload' ? (
          <div className="flex flex-col items-center px-8 py-12">
            <VideoUpload />
          </div>
        ) : currentPage === 'explore' ? (
          <div className="flex flex-col items-center px-8 py-12">
            <VideoExplore />
          </div>
        ) : (
          <ChatInterface 
            onSearch={handle_search} 
            onClipClick={handle_clip_click} 
          />
        )}
      </main>

      {/* Video Player Modal */}
      {selectedClip && (
        <VideoPlayer clip={selectedClip} onClose={close_player} />
      )}
    </div>
  );
}

export default App;
