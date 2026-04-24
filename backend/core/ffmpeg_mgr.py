import os
import subprocess
import json
import re
import shutil

class FFmpegManager:
    def __init__(self, workspace_dir: str):
        self.workspace_dir = workspace_dir
        self.high_res_dir = os.path.join(workspace_dir, "high_res")
        self.proxies_dir = os.path.join(workspace_dir, "proxies")
        self.audio_path = os.path.join(workspace_dir, "audio.aac")
        
        # Ensure clean workspace directories exist
        os.makedirs(self.high_res_dir, exist_ok=True)
        os.makedirs(self.proxies_dir, exist_ok=True)

    def clean_workspace(self):
        """Clears out the workspace for a new project."""
        for folder in [self.high_res_dir, self.proxies_dir]:
            for filename in os.listdir(folder):
                file_path = os.path.join(folder, filename)
                try:
                    if os.path.isfile(file_path): os.unlink(file_path)
                except Exception as e:
                    pass
        if os.path.exists(self.audio_path):
            os.remove(self.audio_path)

    def probe_video(self, video_path: str) -> dict:
        """Extracts precise metadata (FPS, Bitrate, Color Profiles) from the video."""
        cmd = [
            'ffprobe', '-v', 'error', '-select_streams', 'v:0',
            '-show_entries', 'stream=r_frame_rate,bit_rate,color_space,color_transfer,color_primaries,nb_frames',
            '-of', 'json', video_path
        ]
        
        result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        data = json.loads(result.stdout).get('streams', [{}])[0]
        
        # Calculate FPS
        fps_fraction = data.get('r_frame_rate', '30/1')
        num, den = map(int, fps_fraction.split('/'))
        fps = num / den if den != 0 else 30.0

        # Bitrate (default to 5000 kbps if missing, add 1024kbps as requested)
        bitrate_bps = int(data.get('bit_rate', 5000000))
        target_bitrate_k = (bitrate_bps // 1000) + 1024 

        return {
            "fps": fps_fraction, # Keep as fraction (e.g., 24000/1001) for exact sync
            "fps_float": fps,
            "target_bitrate_k": target_bitrate_k,
            "total_frames": int(data.get('nb_frames', 0)),
            "colorspace": data.get('color_space', 'bt709'),
            "color_trc": data.get('color_transfer', 'bt709'),
            "color_primaries": data.get('color_primaries', 'bt709')
        }

    def extract_frames(self, video_path: str):
        """
        Extracts Audio, High-Res PNGs, and Lightweight Proxies simultaneously.
        Yields progress dictionaries for the frontend loader.
        """
        self.clean_workspace()
        
        # 1. Extract Audio
        subprocess.run(['ffmpeg', '-y', '-i', video_path, '-vn', '-acodec', 'copy', self.audio_path], 
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        # 2. Extract Frames (Dual Output: High-Res PNG & Proxy JPEG)
        # We scale proxies to a max height of 512px to keep them tiny but clear for the UI
        cmd = [
            'ffmpeg', '-y', '-i', video_path,
            # Output 1: High-res PNGs
            '-map', '0:v', '-c:v', 'png', os.path.join(self.high_res_dir, '%06d.png'),
            # Output 2: Proxy JPEGs
            '-map', '0:v', '-vf', 'scale=-1:512', '-c:v', 'mjpeg', '-q:v', '5', os.path.join(self.proxies_dir, '%06d.jpg')
        ]

        process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, universal_newlines=True)
        
        # Regex to catch "frame=  145" from FFmpeg output
        frame_pattern = re.compile(r"frame=\s*(\d+)")

        for line in process.stdout:
            match = frame_pattern.search(line)
            if match:
                current_frame = int(match.group(1))
                yield {"status": "extracting", "frame": current_frame}

        process.wait()
        yield {"status": "finished", "frame": "all"}

    def stitch_video(self, output_path: str, metadata: dict):
        """
        Takes the modified/unmodified PNGs from the workspace, applies original color 
        profiles, original framerate, new bitrate, and muxes original audio.
        """
        cmd = [
            'ffmpeg', '-y', 
            '-framerate', metadata['fps'],
            '-i', os.path.join(self.high_res_dir, '%06d.png')
        ]

        # Add Audio if it was successfully extracted
        if os.path.exists(self.audio_path):
            cmd.extend(['-i', self.audio_path])

        # Encoding Settings: High Quality H.264, injecting custom Bitrate and exact Color Profiles
        cmd.extend([
            '-c:v', 'libx264',
            '-preset', 'slow',          # Better compression & detail retention
            '-b:v', f"{metadata['target_bitrate_k']}k",
            '-c:a', 'aac',              # Re-encode audio to ensure sync
            '-b:a', '256k',
            '-color_primaries', metadata['color_primaries'],
            '-color_trc', metadata['color_trc'],
            '-colorspace', metadata['colorspace'],
            '-pix_fmt', 'yuv420p',      # Crucial for compatibility in standard video players
            output_path
        ])

        process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, universal_newlines=True)
        
        frame_pattern = re.compile(r"frame=\s*(\d+)")
        for line in process.stdout:
            match = frame_pattern.search(line)
            if match:
                current_frame = int(match.group(1))
                yield {"status": "stitching", "frame": current_frame}

        process.wait()
        yield {"status": "finished"}