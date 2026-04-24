import React from 'react';
import { useStore } from '../store/useStore';
import { MousePointer2, Brush, Zap, BrainCircuit } from 'lucide-react';

export const ToolsPanel: React.FC = () => {
  const { 
    activeTool, setActiveTool, 
    brushSize, setBrushSize, 
    activeEngine, setActiveEngine 
  } = useStore();

  return (
    <div className="w-64 h-full bg-neutral-950 border-r border-neutral-800 p-5 flex flex-col gap-8 text-neutral-200 select-none">
      
      {/* Title */}
      <div>
        <h1 className="text-xl font-bold tracking-wider text-white">SPOTHEAL <span className="text-blue-500">PRO</span></h1>
        <p className="text-xs text-neutral-500 mt-1">High-Performance Inpainting</p>
      </div>

      {/* Tools Section */}
      <div className="flex flex-col gap-3">
        <span className="text-xs font-semibold text-neutral-500 uppercase tracking-widest">Tools (Spacebar to Pan)</span>
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTool('brush')}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg border transition-all ${
              activeTool === 'brush' 
                ? 'bg-blue-600 border-blue-500 text-white shadow-[0_0_15px_rgba(37,99,235,0.3)]' 
                : 'bg-neutral-900 border-neutral-700 text-neutral-400 hover:bg-neutral-800'
            }`}
          >
            <Brush size={18} />
            <span className="text-sm font-medium">Brush</span>
          </button>
          <button
            onClick={() => setActiveTool('hand')}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg border transition-all ${
              activeTool === 'hand' 
                ? 'bg-blue-600 border-blue-500 text-white shadow-[0_0_15px_rgba(37,99,235,0.3)]' 
                : 'bg-neutral-900 border-neutral-700 text-neutral-400 hover:bg-neutral-800'
            }`}
          >
            <MousePointer2 size={18} />
            <span className="text-sm font-medium">Pan</span>
          </button>
        </div>
      </div>

      {/* Brush Size Slider */}
      <div className={`flex flex-col gap-3 transition-opacity ${activeTool === 'hand' ? 'opacity-30 pointer-events-none' : 'opacity-100'}`}>
        <div className="flex justify-between items-center text-xs font-semibold text-neutral-500 uppercase tracking-widest">
          <span>Brush Size</span>
          <span className="text-neutral-300">{brushSize}px</span>
        </div>
        <input 
          type="range" 
          min="5" 
          max="100" 
          value={brushSize}
          onChange={(e) => setBrushSize(Number(e.target.value))}
          className="w-full h-1 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
        />
      </div>

      {/* Engine Selection */}
      <div className="flex flex-col gap-3 mt-auto mb-4">
        <span className="text-xs font-semibold text-neutral-500 uppercase tracking-widest">Processing Engine</span>
        
        <button
          onClick={() => setActiveEngine('cv')}
          className={`flex flex-col items-start p-3 rounded-lg border transition-all ${
            activeEngine === 'cv' 
              ? 'bg-neutral-800 border-green-500 text-white' 
              : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:bg-neutral-800'
          }`}
        >
          <div className="flex items-center gap-2 mb-1">
            <Zap size={16} className={activeEngine === 'cv' ? 'text-green-400' : ''} />
            <span className="text-sm font-semibold">Instant Heal (Telea)</span>
          </div>
          <span className="text-xs opacity-70">Best for small spots/acne. 0 VRAM.</span>
        </button>

        <button
          onClick={() => setActiveEngine('lama')}
          className={`flex flex-col items-start p-3 rounded-lg border transition-all ${
            activeEngine === 'lama' 
              ? 'bg-neutral-800 border-purple-500 text-white' 
              : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:bg-neutral-800'
          }`}
        >
          <div className="flex items-center gap-2 mb-1">
            <BrainCircuit size={16} className={activeEngine === 'lama' ? 'text-purple-400' : ''} />
            <span className="text-sm font-semibold">Deep AI (LaMa)</span>
          </div>
          <span className="text-xs opacity-70">Best for complex textures. GPU Heavy.</span>
        </button>
      </div>

    </div>
  );
};