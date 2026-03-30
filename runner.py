import subprocess
import time
import sys

def main():
    print("Starting WebSocket Server (Backend)...")
    ws_process = subprocess.Popen([sys.executable, "server.py"])

    print("Starting Web Server (Frontend) on port 8000...")
    web_process = subprocess.Popen([sys.executable, "-m", "http.server", "8000"])

    try:
        print("\nBoth servers are running!")
        print("Waiting for connections...")
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("\nShutting down both servers...")
        ws_process.terminate()
        web_process.terminate()

if __name__ == "__main__":
    main()
