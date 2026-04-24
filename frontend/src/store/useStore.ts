import { create } from 'zustand';

interface AppState {
  frames: string[];
  currentFrameIndex: number;
  
  activeTool: 'brush' | 'hand';
  brushSize: number;
  activeEngine: 'cv' | 'lama';
  
  setFrames: (frames: string[]) => void;
  setCurrentFrameIndex: (index: number) => void;
  
  // New Workspace Management Actions
  removeFrame: (index: number) => void;
  trimBefore: () => void;
  trimAfter: () => void;
  
  setActiveTool: (tool: 'brush' | 'hand') => void;
  setBrushSize: (size: number) => void;
  setActiveEngine: (engine: 'cv' | 'lama') => void;
}

export const useStore = create<AppState>((set) => ({
  frames: [],
  currentFrameIndex: 0,
  
  activeTool: 'brush',
  brushSize: 20,
  activeEngine: 'cv',
  
  setFrames: (frames) => set({ frames }),
  setCurrentFrameIndex: (index) => set({ currentFrameIndex: index }),
  
  // Completely removes a single frame from the UI array
  removeFrame: (indexToRemove) => set((state) => {
    const newFrames = state.frames.filter((_, i) => i !== indexToRemove);
    let newIdx = state.currentFrameIndex;
    if (newIdx >= newFrames.length) newIdx = Math.max(0, newFrames.length - 1);
    if (indexToRemove < newIdx) newIdx--; // Keep selection on same frame
    return { frames: newFrames, currentFrameIndex: newIdx };
  }),

  // Deletes all frames to the LEFT of the current frame from the UI
  trimBefore: () => set((state) => ({
    frames: state.frames.slice(state.currentFrameIndex),
    currentFrameIndex: 0
  })),

  // Deletes all frames to the RIGHT of the current frame from the UI
  trimAfter: () => set((state) => ({
    frames: state.frames.slice(0, state.currentFrameIndex + 1)
  })),
  
  setActiveTool: (tool) => set({ activeTool: tool }),
  setBrushSize: (size) => set({ brushSize: size }),
  setActiveEngine: (engine) => set({ activeEngine: engine }),
}));