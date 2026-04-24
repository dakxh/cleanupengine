import os
import json
import base64
import cv2
import numpy as np
import asyncio
import threading
import shutil
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# Import our custom engines using absolute paths
from backend.core.ffmpeg_mgr import FFmpegManager
from backend.core.inpaint_cv import CVEngine
from backend.core.inpaint_lama import LaMaEngine
from backend.core.tracker import MaskTracker

app = FastAPI()

# Enable CORS for local React development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Directory Setup ---
# BASE_DIR is the absolute path to the 'backend' folder
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# Workspace Setup
WORKSPACE_DIR = os.path.join(BASE_DIR, "workspace")
PROJECT_FILE = os.path.join(WORKSPACE_DIR, "project_data.json")
os.makedirs(WORKSPACE_DIR, exist_ok=True)

# Mount the high_res folder so Konva can load the canvas image
HIGH_RES_DIR = os.path.join(WORKSPACE_DIR, "high_res")
os.makedirs(HIGH_RES_DIR, exist_ok=True)
app.mount("/high_res", StaticFiles(directory=HIGH_RES_DIR), name="high_res")

# Mount the proxies folder so React can access them via HTTP
PROXIES_DIR = os.path.join(WORKSPACE_DIR, "proxies")
os.makedirs(PROXIES_DIR, exist_ok=True)
app.mount("/proxies", StaticFiles(directory=PROXIES_DIR), name="proxies")

# Initialize Engines
ffmpeg_mgr = FFmpegManager(WORKSPACE_DIR)
cv_engine = CVEngine()
tracker_engine = MaskTracker()

# Lazy load LaMa to avoid crashing if the model file isn't downloaded yet
lama_engine = None
LAMA_MODEL_PATH = os.path.join(BASE_DIR, "models", "lama.onnx")

if os.path.exists(LAMA_MODEL_PATH):
    lama_engine = LaMaEngine(LAMA_MODEL_PATH)
else:
    print(f"WARNING: LaMa model not found at {LAMA_MODEL_PATH}. Only CV Engine will be available.")

# --- Models for API Requests ---
class LoadVideoReq(BaseModel):
    video_path: str

class HealReq(BaseModel):
    frame_name: str       
    mask_base64: str      
    engine: str           

class UndoReq(BaseModel):
    frame_name: str

class StitchReq(BaseModel):
    output_path: str      

# --- Helper Functions ---
def decode_base64_img(base64_str: str, is_mask=False) -> np.ndarray:
    encoded_data = base64_str.split(',')[1] if ',' in base64_str else base64_str
    nparr = np.frombuffer(base64.b64decode(encoded_data), np.uint8)
    flag = cv2.IMREAD_GRAYSCALE if is_mask else cv2.IMREAD_COLOR
    return cv2.imdecode(nparr, flag)

def backup_frame_for_undo(high_res_path: str):
    """Maintains a rolling 3-state backup stack for the current frame."""
    bak3 = high_res_path + ".bak3"
    bak2 = high_res_path + ".bak2"
    bak1 = high_res_path + ".bak1"

    if os.path.exists(bak2): shutil.copy(bak2, bak3)
    if os.path.exists(bak1): shutil.copy(bak1, bak2)
    if os.path.exists(high_res_path): shutil.copy(high_res_path, bak1)

import shutil

# --- API Endpoints ---

@app.websocket("/ws/extract")
async def ws_extract(websocket: WebSocket):
    """Streams FFmpeg extraction progress to the UI."""
    await websocket.accept()
    data = await websocket.receive_json()
    video_path = data.get("video_path")

    try:
        # Save metadata
        metadata = ffmpeg_mgr.probe_video(video_path)
        with open(PROJECT_FILE, "w") as f:
            json.dump(metadata, f)

        queue = asyncio.Queue()
        loop = asyncio.get_running_loop() # <--- Capture the main event loop here!
        
        def run_extraction():
            for update in ffmpeg_mgr.extract_frames(video_path):
                # Pass the captured 'loop' instead of get_running_loop()
                asyncio.run_coroutine_threadsafe(queue.put(update), loop)
            asyncio.run_coroutine_threadsafe(queue.put({"status": "done"}), loop)

        threading.Thread(target=run_extraction, daemon=True).start()

        while True:
            update = await queue.get()
            if update.get("status") == "done":
                await websocket.send_json({"status": "finished", "metadata": metadata})
                break
            await websocket.send_json(update)

    except Exception as e:
        await websocket.send_json({"status": "error", "message": str(e)})
    finally:
        await websocket.close()

@app.get("/api/frames")
def get_frames():
    """Returns a sorted list of all extracted high-res frames (.png)."""
    high_res_dir = os.path.join(WORKSPACE_DIR, "high_res")
    if not os.path.exists(high_res_dir):
        return {"frames": []}
    
    # Critical fix: Read the .png files, not the .jpg proxies
    frames = sorted([f for f in os.listdir(high_res_dir) if f.endswith('.png')])
    return {"frames": frames}

@app.post("/api/heal")
def heal_frame(req: HealReq):
    high_res_path = os.path.join(ffmpeg_mgr.high_res_dir, req.frame_name)
    proxy_path = os.path.join(ffmpeg_mgr.proxies_dir, req.frame_name.replace('.png', '.jpg'))

    if not os.path.exists(high_res_path):
        raise HTTPException(status_code=404, detail="Frame not found")

    # 1. Decode Mask & Load High-Res Image
    mask = decode_base64_img(req.mask_base64, is_mask=True)
    image = cv2.imread(high_res_path)

    # 2. Save Undo State
    backup_frame_for_undo(high_res_path)

    # 3. Process
    if req.engine == "lama":
        if not lama_engine:
            raise HTTPException(status_code=500, detail="LaMa ONNX model not loaded.")
        healed_image = lama_engine.heal(image, mask)
    else:
        healed_image = cv_engine.heal(image, mask)

    # 4. Overwrite High-Res PNG
    cv2.imwrite(high_res_path, healed_image)

    # 5. Generate and Overwrite Proxy JPEG for UI update
    proxy_image = cv2.resize(healed_image, (0, 0), fx=512/healed_image.shape[0], fy=512/healed_image.shape[0])
    cv2.imwrite(proxy_path, proxy_image, [int(cv2.IMWRITE_JPEG_QUALITY), 95])

    # Return success (Frontend will append a cache-busting timestamp to the proxy URL to refresh it)
    return {"status": "success", "frame_name": req.frame_name}

@app.post("/api/undo")
def undo_frame(req: UndoReq):
    high_res_path = os.path.join(ffmpeg_mgr.high_res_dir, req.frame_name)
    proxy_path = os.path.join(ffmpeg_mgr.proxies_dir, req.frame_name.replace('.png', '.jpg'))
    bak1 = high_res_path + ".bak1"

    if not os.path.exists(bak1):
        raise HTTPException(status_code=400, detail="No undo history available.")

    # Revert high_res to bak1
    shutil.copy(bak1, high_res_path)

    # Shift backups down (bak2 -> bak1, bak3 -> bak2)
    bak2 = high_res_path + ".bak2"
    bak3 = high_res_path + ".bak3"
    if os.path.exists(bak2): shutil.move(bak2, bak1)
    else: os.remove(bak1)
    if os.path.exists(bak3): shutil.move(bak3, bak2)

    # Update proxy
    image = cv2.imread(high_res_path)
    proxy_image = cv2.resize(image, (0, 0), fx=512/image.shape[0], fy=512/image.shape[0])
    cv2.imwrite(proxy_path, proxy_image, [int(cv2.IMWRITE_JPEG_QUALITY), 95])

    return {"status": "success"}

@app.websocket("/ws/stitch")
async def ws_stitch(websocket: WebSocket):
    """Streams FFmpeg stitching progress."""
    await websocket.accept()
    data = await websocket.receive_json()
    output_path = data.get("output_path")

    try:
        with open(PROJECT_FILE, "r") as f:
            metadata = json.load(f)

        queue = asyncio.Queue()
        loop = asyncio.get_running_loop() # <--- Capture the main event loop here!
        
        def run_stitch():
            for update in ffmpeg_mgr.stitch_video(output_path, metadata):
                asyncio.run_coroutine_threadsafe(queue.put(update), loop)
            asyncio.run_coroutine_threadsafe(queue.put({"status": "done"}), loop)

        threading.Thread(target=run_stitch, daemon=True).start()

        while True:
            update = await queue.get()
            if update.get("status") == "done":
                await websocket.send_json({"status": "finished"})
                break
            await websocket.send_json(update)
            
    except Exception as e:
        await websocket.send_json({"status": "error", "message": str(e)})
    finally:
        await websocket.close()