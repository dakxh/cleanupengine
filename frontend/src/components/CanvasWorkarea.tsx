import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Stage, Layer, Image as KonvaImage, Line } from 'react-konva';
import useImage from 'use-image';
import { useStore } from '../store/useStore';
import { Undo2, Eraser, Sparkles, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';

const BACKEND_URL = 'http://127.0.0.1:8000';

interface PointLine {
  points: number[];
  size: number;
}

export const CanvasWorkarea: React.FC = () => {
  const { frames, currentFrameIndex, setCurrentFrameIndex, activeTool, brushSize, activeEngine } = useStore();
  
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [stageScale, setStageScale] = useState(1);
  const [stagePos, setStagePos] = useState({ x: 0, y: 0 });
  
  // Cache buster forces useImage to fetch the newest version after a heal/undo
  const [cacheBuster, setCacheBuster] = useState(Date.now());
  const currentFrameName = frames[currentFrameIndex];
  
  // Safely load the high-res image using the dedicated hook
  const imageUrl = currentFrameName 
    ? `${BACKEND_URL}/high_res/${currentFrameName}?t=${cacheBuster}` 
    : '';
  
  // "crossOrigin: anonymous" prevents Canvas Tainted errors when generating masks
  const [imageObj, status] = useImage(imageUrl, 'anonymous');

  const [lines, setLines] = useState<PointLine[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hideMask, setHideMask] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  
  const [isSpacePanning, setIsSpacePanning] = useState(false);
  const effectiveTool = isSpacePanning ? 'hand' : activeTool;

  // 1. Measure Container & Auto-Scale when image loads
  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.offsetWidth,
          height: containerRef.current.offsetHeight
        });
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  useEffect(() => {
    if (status === 'loaded' && imageObj && containerRef.current) {
      // Scale image to fit 90% of the screen
      const scale = Math.min(
        containerRef.current.offsetWidth / imageObj.width,
        containerRef.current.offsetHeight / imageObj.height
      ) * 0.9;
      
      setStageScale(scale);
      setStagePos({
        x: (containerRef.current.offsetWidth - imageObj.width * scale) / 2,
        y: (containerRef.current.offsetHeight - imageObj.height * scale) / 2
      });
    }
  }, [status, imageObj]); // Re-run when the image successfully loads

  // Reset drawing when changing frames
  useEffect(() => {
    setLines([]);
    setHideMask(false);
  }, [currentFrameIndex]);

  // 2. Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isSpacePanning) setIsSpacePanning(true);
      if (e.ctrlKey && e.key === 'z') handleUndo();
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setIsSpacePanning(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [isSpacePanning]);

  // 3. Drawing Handlers
  const handleMouseDown = (e: any) => {
    if (effectiveTool !== 'brush' || isProcessing || status !== 'loaded') return;
    const pos = e.target.getStage().getRelativePointerPosition();
    setLines([...lines, { points: [pos.x, pos.y], size: brushSize }]);
    setIsDrawing(true);
    setHideMask(false);
  };

  const handleMouseMove = (e: any) => {
    if (!isDrawing || effectiveTool !== 'brush' || isProcessing) return;
    const stage = e.target.getStage();
    const point = stage.getRelativePointerPosition();
    let lastLine = lines[lines.length - 1];
    lastLine.points = lastLine.points.concat([point.x, point.y]);
    lines.splice(lines.length - 1, 1, lastLine);
    setLines([...lines]);
  };

  const handleMouseUp = () => setIsDrawing(false);

  // 4. Zoom Engine (Wheel)
  const handleWheel = (e: any) => {
    e.evt.preventDefault();
    const scaleBy = 1.1;
    const stage = e.target.getStage();
    const oldScale = stage.scaleX();
    const pointer = stage.getPointerPosition();

    const mousePointTo = {
      x: (pointer.x - stage.x()) / oldScale,
      y: (pointer.y - stage.y()) / oldScale,
    };

    const newScale = e.evt.deltaY < 0 ? oldScale * scaleBy : oldScale / scaleBy;
    setStageScale(newScale);
    setStagePos({
      x: pointer.x - mousePointTo.x * newScale,
      y: pointer.y - mousePointTo.y * newScale,
    });
  };

  // 5. Backend Integrations
  const generateMaskBase64 = useCallback(() => {
    if (!imageObj) return '';
    const canvas = document.createElement('canvas');
    canvas.width = imageObj.width;
    canvas.height = imageObj.height;
    const ctx = canvas.getContext('2d')!;
    
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'white';
    
    lines.forEach(line => {
      ctx.lineWidth = line.size;
      ctx.beginPath();
      ctx.moveTo(line.points[0], line.points[1]);
      for(let i=2; i<line.points.length; i+=2) {
        ctx.lineTo(line.points[i], line.points[i+1]);
      }
      ctx.stroke();
    });
    return canvas.toDataURL('image/png');
  }, [imageObj, lines]);

  const handleHeal = async () => {
    if (lines.length === 0 || !currentFrameName || isProcessing) return;
    setIsProcessing(true);
    try {
      const maskBase64 = generateMaskBase64();
      const res = await fetch(`${BACKEND_URL}/api/heal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ frame_name: currentFrameName, mask_base64: maskBase64, engine: activeEngine })
      });
      if (res.ok) {
        setCacheBuster(Date.now());
        setHideMask(true);
      }
    } catch (err) {
      console.error("Heal failed", err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUndo = async () => {
    if (!currentFrameName || isProcessing) return;
    setIsProcessing(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/undo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ frame_name: currentFrameName })
      });
      if (res.ok) {
        setCacheBuster(Date.now());
        setHideMask(false);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  if (!currentFrameName) return <div className="flex-1 bg-[#0a0a0a]"></div>;

  return (
    <div className="flex-1 relative bg-[#0a0a0a] overflow-hidden flex flex-col items-center justify-center" ref={containerRef}>
      
      {/* Loading Indicator for the Image */}
      {status === 'loading' && (
        <div className="absolute inset-0 z-0 flex flex-col items-center justify-center text-neutral-500 gap-3">
          <Loader2 size={32} className="animate-spin text-blue-500" />
          <span className="text-sm tracking-widest uppercase">Loading High-Res Frame...</span>
        </div>
      )}

      {/* Top Action Bar */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 flex gap-4 bg-neutral-900/90 backdrop-blur px-6 py-3 rounded-full border border-neutral-800 shadow-2xl">
        <button onClick={handleUndo} disabled={isProcessing} className="text-neutral-400 hover:text-white flex items-center gap-2 text-sm px-2">
          <Undo2 size={18} /> Undo
        </button>
        <div className="w-px bg-neutral-700 mx-2"></div>
        <button onClick={() => { setLines([]); setHideMask(false); }} className="text-neutral-400 hover:text-white flex items-center gap-2 text-sm px-2">
          <Eraser size={18} /> Clear Mask
        </button>
        <div className="w-px bg-neutral-700 mx-2"></div>
        <button onClick={handleHeal} disabled={isProcessing || lines.length === 0} className={`flex items-center gap-2 text-sm font-bold px-6 py-2 rounded-full transition-all ${
          lines.length > 0 && !isProcessing ? 'bg-blue-600 text-white shadow-[0_0_15px_rgba(37,99,235,0.4)]' : 'bg-neutral-800 text-neutral-500'
        }`}>
          {isProcessing ? <span className="animate-pulse">Processing...</span> : <><Sparkles size={18} /> Heal Spot</>}
        </button>
      </div>

      {/* Navigation Arrows */}
      <button onClick={() => setCurrentFrameIndex(Math.max(0, currentFrameIndex - 1))} className="absolute left-4 top-1/2 -translate-y-1/2 z-10 p-3 bg-black/50 hover:bg-black text-white rounded-full backdrop-blur transition-all">
        <ChevronLeft size={24} />
      </button>
      <button onClick={() => setCurrentFrameIndex(Math.min(frames.length - 1, currentFrameIndex + 1))} className="absolute right-4 top-1/2 -translate-y-1/2 z-10 p-3 bg-black/50 hover:bg-black text-white rounded-full backdrop-blur transition-all">
        <ChevronRight size={24} />
      </button>

      {/* Konva Stage */}
      {dimensions.width > 0 && (
        <Stage
          width={dimensions.width}
          height={dimensions.height}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          scaleX={stageScale}
          scaleY={stageScale}
          x={stagePos.x}
          y={stagePos.y}
          draggable={effectiveTool === 'hand'}
          className={`cursor-${effectiveTool === 'hand' ? (isSpacePanning ? 'grab' : 'move') : 'crosshair'} z-0`}
        >
          <Layer>
            {status === 'loaded' && imageObj && <KonvaImage image={imageObj} />}
            
            {!hideMask && lines.map((line, i) => (
              <Line key={i} points={line.points} stroke="rgba(255, 50, 100, 0.6)" strokeWidth={line.size} tension={0.5} lineCap="round" lineJoin="round" globalCompositeOperation="source-over" />
            ))}
          </Layer>
        </Stage>
      )}
    </div>
  );
};