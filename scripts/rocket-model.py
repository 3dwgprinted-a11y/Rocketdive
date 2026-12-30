"""Fetch the Emma ONNX weights for a local build. No installation at runtime."""
import hashlib
from pathlib import Path
import tempfile
import urllib.request
import shutil

folder = Path(__file__).resolve().parents[1] / "Emma/model/onnx"
folder.mkdir(parents=True, exist_ok=True)
target = folder / "model_quantized.onnx"
expected = "fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478"
url = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/onnx/model_quantized.onnx"

def valid(path):
    return hashlib.sha256(path.read_bytes()).hexdigest() == expected

if target.exists():
    if not valid(target):
        raise SystemExit("Existing model differs. Move it aside before downloading.")
else:
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        candidate = Path(tmp) / target.name
        with urllib.request.urlopen(url, timeout=120) as response, candidate.open("wb") as output:
            shutil.copyfileobj(response, output)
        if not valid(candidate):
            raise SystemExit("Model checksum mismatch. No weights installed.")
        candidate.replace(target)
print("Emma ONNX weights verified")
