import React, { useEffect, useState } from 'react';
import { useStore } from './store/useStore';
import { useWebSockets } from './hooks/useWebSockets';
import { ToolsPanel } from './components/ToolsPanel';
import { CanvasWorkarea } from './components/CanvasWorkarea';
import { Timeline } from './components/Timeline';
import { LoadingOverlay } from './components/LoadingOverlay';
import { Download, Film } from 'lucide-react';

const App: React.FC = () => {
  const { frames } = useStore();
  const { loadingState, startExtraction, startStitching, fetchFrames } = useWebSockets();
  
  const [videoInput, setVideoInput] = useState('');
  const [outputInput, setOutputInput] = useState('C:\\final_healed_video.mp4');

  // Load any existing workspace session on app start
  useEffect(() => {
    fetchFrames();
  }, []);

  // --- Startup Screen (No frames loaded) ---
  if (frames.length === 0) {
    return (
      <div className="w-screen h-screen bg-neutral-950 flex flex-col items-center justify-center text-white select-none">
        <LoadingOverlay {...loadingState} />
        
        <div className="bg-neutral-900 border border-neutral-800 p-8 rounded-2xl shadow-2xl w-[500px] flex flex-col items-center">
          <Film size={48} className="text-blue-500 mb-4" />
          <h1 className="text-3xl font-bold tracking-widest mb-1">SPOTHEAL <span className="text-blue-500">PRO</span></h1>
          <p className="text-neutral-400 text-sm mb-8 text-center">Enter the absolute path to your original video to begin the extraction process.</p>
          
          <div className="w-full flex flex-col gap-4">
            <div>
              <label className="text-xs font-semibold text-neutral-500 uppercase tracking-widest ml-1">Video Path</label>
              <input 
                type="text" 
                placeholder="e.g. C:\Users\Desktop\raw_clip.mp4"
                value={videoInput}
                onChange={(e) => setVideoInput(e.target.value)}
                className="w-full mt-1 px-4 py-3 bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
            
            <button 
              onClick={() => videoInput && startExtraction(videoInput.replace(/"/g, ''))} // Removes quotes if user uses "Copy as Path" in Windows
              disabled={!videoInput}
              className="w-full py-3 mt-4 bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-800 disabled:text-neutral-500 text-white rounded-lg font-bold transition-all shadow-[0_0_15px_rgba(37,99,235,0.2)] disabled:shadow-none"
            >
              Load & Extract Frames
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- Main Editor Workspace ---
  return (
    <div className="w-screen h-screen flex flex-col bg-neutral-950 text-white overflow-hidden">
      <LoadingOverlay {...loadingState} />
      
      {/* Top Navigation Bar */}
      <div className="h-14 w-full bg-neutral-950 border-b border-neutral-800 flex justify-between items-center px-6 shrink-0">
        <div className="flex items-center gap-4">
          <Film size={20} className="text-blue-500" />
          <span className="font-semibold text-sm tracking-widest">WORKSPACE ACTIVE</span>
        </div>
        
        <div className="flex items-center gap-3">
          <input 
            type="text"
            value={outputInput}
            onChange={(e) => setOutputInput(e.target.value)}
            className="w-64 px-3 py-1.5 bg-neutral-900 border border-neutral-700 rounded text-xs text-neutral-300 focus:outline-none focus:border-green-500"
            title="Output File Path"
          />
          <button 
            onClick={() => startStitching(outputInput)}
            className="flex items-center gap-2 px-4 py-1.5 bg-green-600 hover:bg-green-500 text-white text-sm font-bold rounded shadow-[0_0_10px_rgba(22,163,74,0.3)] transition-colors"
          >
            <Download size={16} />
            Finished (Stitch Video)
          </button>
        </div>
      </div>

      {/* Main App Layout */}
      <div className="flex-1 flex overflow-hidden">
        <ToolsPanel />
        <CanvasWorkarea />
      </div>

      {/* Timeline Carousel */}
      <Timeline />
      
    </div>
  );
};

export default App;