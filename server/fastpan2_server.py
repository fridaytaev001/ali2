"""
Minimal HTTP wrapper around FastPAN2 for Afterplay.

FastPAN2 has no hosted API. IFM's model card (huggingface.co/IFM/FastPAN2)
documents local inference through FastVideo on Blackwell GPUs
(B200 / GB200 / B300). This server loads the model once and exposes:

    POST /generate   multipart: prompt (PAN2 JSON caption string), image (PNG),
                     num_frames, height, width, seed  ->  video/mp4
    GET  /health

Run on the GPU box:
    pip install fastapi uvicorn python-multipart   # plus FastVideo per its docs
    FASTPAN2_NUM_GPUS=1 uvicorn fastpan2_server:app --host 0.0.0.0 --port 8000

Then set FASTPAN2_URL=http://<gpu-host>:8000 and VIDEO_PROVIDER=fastvideo.
Optional: FASTPAN2_TOKEN to require "Authorization: Bearer <token>".
"""
import os
import tempfile
import threading

from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse

from fastvideo import VideoGenerator  # documented on the FastPAN2 model card

app = FastAPI(title="FastPAN2 for Afterplay")
TOKEN = os.environ.get("FASTPAN2_TOKEN")
_lock = threading.Lock()  # one generation at a time per process

generator = VideoGenerator.from_pretrained(
    "IFM/FastPAN2",
    num_gpus=int(os.environ.get("FASTPAN2_NUM_GPUS", "1")),
    text_encoder_cpu_offload=True,
)


@app.get("/health")
def health():
    return {"ok": True, "model": "IFM/FastPAN2"}


@app.post("/generate")
def generate(
    prompt: str = Form(...),
    image: UploadFile = File(...),
    num_frames: int = Form(121),
    height: int = Form(704),
    width: int = Form(1248),
    seed: int = Form(1234),
    authorization: str | None = Header(default=None),
):
    if TOKEN and authorization != f"Bearer {TOKEN}":
        raise HTTPException(status_code=401, detail="bad token")
    if (num_frames - 1) % 4 != 0:
        raise HTTPException(status_code=400, detail="num_frames must be 4k+1")

    work = tempfile.mkdtemp(prefix="fastpan2-")
    frame_path = os.path.join(work, "frame.png")
    out_path = os.path.join(work, "video.mp4")
    with open(frame_path, "wb") as f:
        f.write(image.file.read())

    # Per the model card: no num_inference_steps, guidance_scale or negative prompt.
    with _lock:
        generator.generate_video(
            prompt,
            image_path=frame_path,
            height=height,
            width=width,
            num_frames=num_frames,
            seed=seed,
            output_path=out_path,
            save_video=True,
        )
    if not os.path.exists(out_path):
        raise HTTPException(status_code=500, detail="FastVideo produced no file")
    return FileResponse(out_path, media_type="video/mp4")
