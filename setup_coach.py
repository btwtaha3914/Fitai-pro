"""Fetch the local MiniLM provider artifacts and verify before replacing any file."""
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

root = Path(__file__).resolve().parent / ".models"
root.mkdir(exist_ok=True)
base = "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/main/"
for path, name, digest in [
    ("onnx/model_quantized.onnx", "mini.onnx", "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1"),
    ("tokenizer.json", "tokenizer.json", "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0"),
]:
    target = root / name
    if target.exists() and sha256(target.read_bytes()).hexdigest() == digest:
        continue
    with urlopen(base + path, timeout=90) as stream:
        raw = stream.read(30000000)
    if sha256(raw).hexdigest() != digest:
        raise RuntimeError("Unexpected model file: " + name)
    temp = target.with_suffix(".part")
    temp.write_bytes(raw)
    temp.replace(target)
