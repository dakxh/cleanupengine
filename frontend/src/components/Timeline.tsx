import React, { useRef, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { X, Scissors, RefreshCw } from 'lucide-react';
import { useWebSockets } from '../hooks/useWebSockets';

const BACKEND_URL = 'http://127.0.0.1:8000';

export const Timeline: React.FC = () => {
  const { frames, currentFrameIndex, setCurrentFrameIndex, removeFrame, trimBefore, trimAfter } = useStore();
  const { fetchFrames } = useWebSockets();
  const timelineRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (timelineRef.current) {
      const activeElement = timelineRef.current.children[currentFrameIndex] as HTMLElement;
      if (activeElement) {
        activeElement.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }
  }, [currentFrameIndex]);

  if (frames.length === 0) return null;

  return (
    <div className="w-full h-40 bg-neutral-950 border-t border-neutral-800 flex flex-col select-none">
      
      {/* Timeline Toolbar */}
      <div className="px-4 py-2 flex justify-between items-center text-xs border-b border-neutral-900 bg-neutral-950 shadow-md z-10">
        <div className="flex items-center gap-4">
          <span className="text-neutral-400 font-semibold uppercase tracking-widest">Workspace Timeline</span>
          <span className="bg-neutral-800 text-neutral-300 px-2 py-0.5 rounded">
            Showing {frames.length} Frames
          </span>
        </div>
        
        {/* Bulk Trimming Actions */}
        <div className="flex gap-2">
          <button onClick={trimBefore} className="flex items-center gap-1 px-3 py-1 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 rounded border border-neutral-700 transition-colors">
            <Scissors size={14} className="text-orange-400"/> Trim Left
          </button>
          <button onClick={trimAfter} className="flex items-center gap-1 px-3 py-1 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 rounded border border-neutral-700 transition-colors">
            Trim Right <Scissors size={14} className="text-orange-400" />
          </button>
          <div className="w-px h-5 bg-neutral-700 mx-1 self-center"></div>
          <button onClick={fetchFrames} className="flex items-center gap-1 px-3 py-1 bg-neutral-900 hover:bg-neutral-800 text-blue-400 rounded border border-neutral-700 transition-colors">
            <RefreshCw size={14} /> Reload All
          </button>
        </div>
      </div>
      
      {/* Horizontal Carousel */}
      <div ref={timelineRef} className="flex-1 flex overflow-x-auto gap-2 p-2 scrollbar-thin scrollbar-thumb-neutral-700 scrollbar-track-neutral-900">
        {frames.map((frameName, index) => {
          const isActive = currentFrameIndex === index;
          
          return (
            <div 
              key={frameName}
              className={`relative flex-shrink-0 h-full w-20 md:w-24 rounded-md overflow-hidden cursor-pointer transition-all border-2 ${
                isActive ? 'border-blue-500 shadow-[0_0_15px_rgba(37,99,235,0.4)] scale-105 z-10' : 'border-transparent hover:border-neutral-600 opacity-70 hover:opacity-100'
              }`}
              onClick={() => setCurrentFrameIndex(index)}
            >
              <img 
                src={`${BACKEND_URL}/proxies/${frameName.replace('.png', '.jpg')}`} 
                alt={`Frame`}
                loading="lazy"
                className="w-full h-full object-cover pointer-events-none"
              />

              {/* Top Controls Overlay */}
              <div className="absolute top-0 left-0 right-0 flex justify-between items-start p-1 bg-gradient-to-b from-black/80 to-transparent">
                <div className="text-[10px] font-mono text-white bg-black/60 px-1 rounded">
                  {frameName.replace('.png', '')}
                </div>
                
                {/* Remove Frame Button */}
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    removeFrame(index);
                  }}
                  className="p-1 rounded-full bg-black/50 hover:bg-red-500 text-neutral-300 hover:text-white transition-colors"
                  title="Remove from UI Workspace (Will still be stitched)"
                >
                  <X size={12} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};