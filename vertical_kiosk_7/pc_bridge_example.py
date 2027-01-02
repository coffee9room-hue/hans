#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""LUCID CORE PC 패널 — 로컬 실측 브릿지 예제 (Windows / Linux / macOS)

실행:
    python pc_bridge_example.py
    → http://127.0.0.1:8765/status  (JSON)

준비 (선택):
    pip install psutil     ← CPU 사용률 · RAM 사용률(%)
    pip install wmi        ← Windows에서 CPU 온도 (LibreHardwareMonitor를 관리자 권한으로 실행 중일 때)
    NVIDIA 그래픽카드     ← nvidia-smi 명령이 있으면 GPU 사용률·온도를 자동으로 읽음
읽지 못한 값은 null로 보내고, 패널은 그 게이지를 '––'로 정직하게 표시합니다.

패널의 '⚙️ 편집 → 실측 브릿지'에서
    브릿지 URL: http://127.0.0.1:8765/status  → [연결 테스트] → [저장]
"""
import json
import shutil
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

try:
    import psutil
except Exception:  # 미설치 OK
    psutil = None

HOST, PORT = "127.0.0.1", 8765
_last_gpu_temp = None


def read_gpu():
    """nvidia-smi가 있으면 (GPU 사용률 %, GPU 온도 ℃)를 읽습니다."""
    exe = shutil.which("nvidia-smi")
    if not exe:
        return None, None
    try:
        out = subprocess.check_output(
            [exe, "--query-gpu=utilization.gpu,temperature.gpu", "--format=csv,noheader,nounits"],
            timeout=2, text=True, stderr=subprocess.DEVNULL,
        )
        line = out.strip().splitlines()[0]
        util, temp = [float(x) for x in line.split(",")[:2]]
        return util, temp
    except Exception:
        return None, None


def read_cpu_temp():
    """LibreHardwareMonitor(관리자 권한)의 WMI 센서에서 CPU Package 온도를 읽습니다."""
    try:
        import wmi  # pip install wmi
        w = wmi.WMI(namespace=r"root\LibreHardwareMonitor")
        for s in w.Sensor():
            if s.SensorType == "Temperature" and "CPU Package" in (s.Name or "") and s.Value:
                return float(s.Value)
    except Exception:
        pass
    return None


def snapshot():
    global _last_gpu_temp
    gpu, _last_gpu_temp = read_gpu()
    temp = read_cpu_temp()
    if temp is None:
        temp = _last_gpu_temp
    data = {
        "cpu": round(psutil.cpu_percent(interval=None), 1) if psutil else None,
        "gpu": gpu,
        "ram": round(psutil.virtual_memory().percent, 1) if psutil else None,
        "temp": temp,
    }
    if psutil:
        data["ramTotal"] = round(psutil.virtual_memory().total / (1024 ** 3))
    return data


class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.end_headers()

    def do_GET(self):
        if not self.path.startswith("/status"):
            self.send_response(404)
            self.end_headers()
            return
        body = json.dumps(snapshot(), ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    if psutil is None:
        print("! psutil이 없어 CPU·RAM 값이 null로 표시됩니다:  pip install psutil")
    print("LUCID CORE 브릿지 실행 중 → http://%s:%d/status  (Ctrl+C 종료)" % (HOST, PORT))
    try:
        ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
    except KeyboardInterrupt:
        pass
