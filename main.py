import sys
import threading
import time
import webview
import uvicorn

# Import our FastAPI app from the backend directory
from backend.app import app

def start_fastapi():
    """
    Runs the FastAPI server using Uvicorn.
    We run this on a fixed local port (e.g., 8000).
    """
    # log_level="error" keeps your terminal clean, hiding the standard HTTP request logs.
    uvicorn.run(app, host="127.0.0.1", port=8000, log_level="error")

if __name__ == '__main__':
    # 1. Start FastAPI in a background thread
    api_thread = threading.Thread(target=start_fastapi, daemon=True)
    api_thread.start()

    # 2. Wait a brief moment to ensure the server is listening before opening the UI
    time.sleep(1)

    # 3. Configure and launch the native PyWebView window
    # In development, we point this to the Vite dev server (usually localhost:5173).
    # In production (after you run npm run build), we would point this to FastAPI's static file server.
    
    # For now, assuming you are running the Vite dev server for React development:
    VITE_DEV_SERVER_URL = "http://localhost:5173"
    
    window = webview.create_window(
        title='SpotHeal Pro',
        url=VITE_DEV_SERVER_URL,
        width=1280,
        height=800,
        min_size=(1024, 768),
        background_color='#111111' # Matches the dark mode theme we will build in React
    )

    # 4. Start the GUI loop
    # Once the user closes this window, webview.start() finishes, and the script exits,
    # automatically killing the daemonized FastAPI thread with it.
    webview.start()
    
    sys.exit(0)