import React from 'react';
import { Loader2 } from 'lucide-react';

interface LoadingOverlayProps {
  isVisible: boolean;
  title: string;
  subtitle: string;
  progress?: number; // Optional percentage (0-100)
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({ isVisible, title, subtitle, progress }) => {
  if (!isVisible) return null;

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm select-none">
      <div className="bg-neutral-900 border border-neutral-800 p-8 rounded-2xl shadow-2xl flex flex-col items-center w-96 text-center">
        
        {/* Animated Spinner */}
        <Loader2 size={48} className="text-blue-500 animate-spin mb-6" />
        
        {/* Text */}
        <h2 className="text-xl font-bold text-white mb-2 tracking-wide">{title}</h2>
        <p className="text-sm text-neutral-400 mb-6">{subtitle}</p>

        {/* Progress Bar (if provided) */}
        {progress !== undefined && (
          <div className="w-full h-2 bg-neutral-800 rounded-full overflow-hidden">
            <div 
              className="h-full bg-blue-500 transition-all duration-300 ease-out"
              style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
};