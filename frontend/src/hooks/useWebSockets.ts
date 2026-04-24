import { useState } from 'react';
import { useStore } from '../store/useStore';

const WS_URL = 'ws://127.0.0.1:8000';

interface LoadingState {
  isVisible: boolean;
  title: string;
  subtitle: string;
  progress?: number;
}

export const useWebSockets = () => {
  const [loadingState, setLoadingState] = useState<LoadingState>({
    isVisible: false,
    title: '',
    subtitle: '',
  });

  const { setFrames, setCurrentFrameIndex } = useStore();

  const fetchFrames = async () => {
    try {
      const res = await fetch('http://127.0.0.1:8000/api/frames');
      const data = await res.json();
      setFrames(data.frames);
      setCurrentFrameIndex(0);
    } catch (err) {
      console.error("Failed to fetch frames", err);
    }
  };

  const startExtraction = (videoPath: string) => {
    setLoadingState({ isVisible: true, title: 'Extracting Frames...', subtitle: 'Initializing FFmpeg...' });
    
    const ws = new WebSocket(`${WS_URL}/ws/extract`);
    
    ws.onopen = () => {
      ws.send(JSON.stringify({ video_path: videoPath }));
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.status === 'extracting') {
        setLoadingState(prev => ({
          ...prev,
          subtitle: `Extracting High-Res & Proxies: Frame ${data.frame}`,
        }));
      } else if (data.status === 'finished') {
        setLoadingState({ isVisible: false, title: '', subtitle: '' });
        fetchFrames(); // Refresh the UI with the newly extracted frames
      } else if (data.status === 'error') {
        setLoadingState({ isVisible: true, title: 'Error', subtitle: data.message });
      }
    };

    ws.onclose = () => {
      // Safety catch in case connection drops
      setLoadingState(prev => prev.title === 'Error' ? prev : { isVisible: false, title: '', subtitle: '' });
    };
  };

  const startStitching = (outputPath: string) => {
    setLoadingState({ isVisible: true, title: 'Generating Video...', subtitle: 'Stitching frames & muxing audio...' });
    
    const ws = new WebSocket(`${WS_URL}/ws/stitch`);
    
    ws.onopen = () => {
      ws.send(JSON.stringify({ output_path: outputPath }));
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.status === 'stitching') {
        setLoadingState(prev => ({
          ...prev,
          subtitle: `Rendering Video: Frame ${data.frame}`,
        }));
      } else if (data.status === 'finished') {
        setLoadingState({ isVisible: true, title: 'Success!', subtitle: 'Video saved successfully. You can close this app now.', progress: 100 });
        setTimeout(() => setLoadingState({ isVisible: false, title: '', subtitle: '' }), 3000);
      } else if (data.status === 'error') {
        setLoadingState({ isVisible: true, title: 'Error', subtitle: data.message });
      }
    };
  };

  return { loadingState, startExtraction, startStitching, fetchFrames };
};