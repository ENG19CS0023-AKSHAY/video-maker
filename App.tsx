/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, {useState, useEffect} from 'react';
import {EditVideoPage} from './components/EditVideoPage';
import {VideoCameraIcon, SparklesIcon} from './components/icons';
import {SavingProgressPage} from './components/SavingProgressPage';
import {VideoGrid} from './components/VideoGrid';
import {VideoPlayer} from './components/VideoPlayer';
import {MOCK_VIDEOS} from './constants';
import {Video} from './types';
import {motion, AnimatePresence} from 'motion/react';

// ---

async function pollVideoStatus(operationName: string): Promise<boolean> {
  const res = await fetch('/api/video-status', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({operationName}),
  });
  if (!res.ok) throw new Error('Status poll failed');
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || 'Generation failed');
  return data.done;
}

/**
 * Main component for the Video Maker app.
 * It manages the state of videos, playing videos, editing videos and error handling.
 */
export const App: React.FC = () => {
  const [videos, setVideos] = useState<Video[]>(MOCK_VIDEOS);
  const [playingVideo, setPlayingVideo] = useState<Video | null>(null);
  const [editingVideo, setEditingVideo] = useState<Video | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Starting generation...');
  const [customPrompt, setCustomPrompt] = useState('');

  const handlePlayVideo = (video: Video) => {
    setPlayingVideo(video);
  };

  const handleClosePlayer = () => {
    setPlayingVideo(null);
  };

  const handleStartEdit = (video: Video) => {
    setPlayingVideo(null); // Close player
    setEditingVideo(video); // Open edit page
  };

  const handleCancelEdit = () => {
    setEditingVideo(null); // Close edit page, return to grid
  };

  const generateVideo = async (prompt: string, title: string) => {
    setIsSaving(true);
    setLoadingMessage('Setting up your creative studio...');
    
    try {
      // 1. Start
      const startRes = await fetch('/api/generate-video', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({prompt}),
      });
      if (!startRes.ok) throw new Error('Start generation failed');
      const {operationName} = await startRes.json();

      // 2. Poll
      let done = false;
      const messages = [
        'Igniting the AI engines...',
        'Synthesizing cinematic frames...',
        'Crafting pixel-perfect textures...',
        'Applying neural lighting effects...',
        'Finalizing your masterpiece...',
      ];
      let msgIndex = 0;

      while (!done) {
        setLoadingMessage(messages[msgIndex % messages.length]);
        msgIndex++;
        await new Promise(r => setTimeout(r, 10000));
        done = await pollVideoStatus(operationName);
      }

      // 3. Setup Video Object
      // Instead of downloading it and converting to base64 which is huge,
      // we use the download endpoint directly as the source URL
      const videoUrl = `/api/video-download?operationName=${encodeURIComponent(operationName)}`;

      const newVideo: Video = {
        id: self.crypto.randomUUID(),
        title: title,
        description: prompt,
        videoUrl: videoUrl,
      };

      setVideos((currentVideos) => [newVideo, ...currentVideos]);
      setPlayingVideo(newVideo); // Go to the new video
    } catch (error: any) {
      console.error('Video generation failed:', error);
      alert('Generation failed: ' + error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEdit = async (originalVideo: Video) => {
    setEditingVideo(null);
    await generateVideo(originalVideo.description, `Remix of "${originalVideo.title}"`);
  };

  const handleCustomGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPrompt.trim()) return;
    const prompt = customPrompt;
    setCustomPrompt('');
    await generateVideo(prompt, `New Creation: ${prompt.slice(0, 20)}...`);
  };

  if (isSaving) {
    return <SavingProgressPage message={loadingMessage} />;
  }

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 font-sans selection:bg-purple-500/30">
      <AnimatePresence mode="wait">
        {editingVideo ? (
          <motion.div
            key="edit"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          >
            <EditVideoPage
              video={editingVideo}
              onSave={handleSaveEdit}
              onCancel={handleCancelEdit}
            />
          </motion.div>
        ) : (
          <motion.div
            key="gallery"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mx-auto max-w-[1200px]"
          >
            <header className="p-12 md:p-16 text-center space-y-6">
              <motion.div
                initial={{ y: -20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="inline-flex items-center gap-4 bg-gray-900/50 p-2 pr-6 rounded-full border border-gray-800"
              >
                <div className="p-3 bg-gradient-to-br from-purple-500 to-pink-500 rounded-full shadow-lg shadow-purple-500/20">
                  <VideoCameraIcon className="w-8 h-8" />
                </div>
                <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
                  Video <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-400">Maker</span>
                </h1>
              </motion.div>
              
              <motion.p 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.4 }}
                className="text-gray-400 text-lg max-w-2xl mx-auto"
              >
                Harness the power of Video Maker to generate cinematic AI videos from simple text prompts.
              </motion.p>

              <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.6 }}
                className="max-w-2xl mx-auto mt-12 bg-gray-900/40 p-1 rounded-2xl border border-gray-800 focus-within:border-purple-500/50 focus-within:ring-4 focus-within:ring-purple-500/10 transition-all"
              >
                <form onSubmit={handleCustomGenerate} className="flex gap-2">
                  <input
                    type="text"
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    placeholder="Enter a prompt... e.g., 'Virat Kohli cover drive'"
                    className="flex-1 bg-transparent px-6 py-4 outline-none text-gray-100 placeholder:text-gray-600"
                  />
                  <button
                    type="submit"
                    disabled={!customPrompt.trim()}
                    className="flex items-center gap-2 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:opacity-50 disabled:grayscale transition-all text-white font-bold px-8 py-4 rounded-xl shadow-lg shadow-purple-500/20 active:scale-95"
                  >
                    <SparklesIcon className="w-5 h-5" />
                    Generate
                  </button>
                </form>
              </motion.div>
            </header>

            <main className="px-6 md:px-12 pb-24">
              <div className="flex items-center gap-3 mb-8">
                <div className="h-px flex-1 bg-gradient-to-r from-transparent to-gray-800" />
                <span className="text-xs font-mono uppercase tracking-[0.2em] text-gray-500">Inspiration Gallery</span>
                <div className="h-px flex-1 bg-gradient-to-l from-transparent to-gray-800" />
              </div>
              <VideoGrid videos={videos} onPlayVideo={handlePlayVideo} />
            </main>
          </motion.div>
        )}
      </AnimatePresence>

      {playingVideo && (
        <VideoPlayer
          video={playingVideo}
          onClose={handleClosePlayer}
          onEdit={handleStartEdit}
        />
      )}
    </div>
  );
};
