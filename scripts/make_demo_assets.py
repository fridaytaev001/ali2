"""
Renders the synthetic demo clips used by Afterplay's demo mode.

  public/demo/original.mp4   8 s, a contested pull-up while the left corner is open
  public/demo/alt-pass.mp4   placeholder: kick-out to the left corner
  public/demo/alt-drive.mp4  placeholder: baseline drive
  public/demo/alt-reset.mp4  placeholder: pass back out and reset

These are simple top-down renders, NOT world-model output. The alternatives
carry a burned-in "DEMO PLACEHOLDER" label so they can never pass as AI video.

  python3 scripts/make_demo_assets.py
"""
import math
import os
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H, FPS = 1280, 720, 24
S = 13.6  # px per foot
CX0 = (W - 47 * S) / 2  # court left (baseline) x
CY0 = (H - 50 * S) / 2  # court top (sideline) y
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "demo")


def P(x, y):
    return CX0 + x * S, CY0 + y * S


def font(size, bold=True):
    for p in [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
    ]:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


F_NUM = font(13)
F_LBL = font(15)
F_SMALL = font(12, bold=False)


def build_court():
    img = Image.new("RGB", (W, H), (22, 24, 28))
    d = ImageDraw.Draw(img)
    # stands
    for i in range(0, W, 6):
        for j in range(0, H, 6):
            if (i * 7 + j * 13) % 17 < 3:
                d.point((i, j), fill=(40, 43, 50))
    x0, y0 = P(-3, -3)
    x1, y1 = P(47, 53)
    d.rectangle([x0, y0, x1, y1], fill=(120, 72, 40))
    cx0, cy0 = P(0, 0)
    cx1, cy1 = P(47, 50)
    d.rectangle([cx0, cy0, cx1, cy1], fill=(198, 150, 98))
    # planks
    for k in range(int(cy0), int(cy1), 9):
        shade = 188 + (k * 37 % 15)
        d.line([cx0, k, cx1, k], fill=(shade, 141 + (k % 7), 90), width=1)
    # paint
    px0, py0 = P(0, 17)
    px1, py1 = P(19, 33)
    d.rectangle([px0, py0, px1, py1], fill=(132, 66, 38))
    line = (245, 245, 240)
    lw = 3
    d.rectangle([cx0, cy0, cx1, cy1], outline=line, width=lw)
    d.rectangle([px0, py0, px1, py1], outline=line, width=lw)
    # free throw circle
    fx, fy = P(19, 25)
    r = 6 * S
    d.arc([fx - r, fy - r, fx + r, fy + r], -90, 90, fill=line, width=lw)
    # three point line
    bx, by = P(5.25, 25)
    r3 = 23.75 * S
    a = math.degrees(math.asin(22 / 23.75))
    d.arc([bx - r3, by - r3, bx + r3, by + r3], -a, a, fill=line, width=lw)
    ex = bx + r3 * math.cos(math.radians(a))
    d.line([cx0, P(0, 3)[1], ex, P(0, 3)[1]], fill=line, width=lw)
    d.line([cx0, P(0, 47)[1], ex, P(0, 47)[1]], fill=line, width=lw)
    # half court circle
    hx, hy = P(47, 25)
    d.arc([hx - r, hy - r, hx + r, hy + r], 90, 270, fill=line, width=lw)
    # backboard + rim
    d.line([P(4, 22), P(4, 28)], fill=(250, 250, 250), width=5)
    d.ellipse([bx - 9, by - 9, bx + 9, by + 9], outline=(255, 110, 30), width=3)
    # scoreboard strip
    d.rectangle([20, 20, 250, 52], fill=(12, 13, 15))
    d.text((32, 28), "WHITE 58   NAVY 61   Q4 1:12", font=F_SMALL, fill=(230, 230, 230))
    return img


COURT = build_court()

OFF = {"23": (24, 40), "7": (2, 4), "3": (29, 25), "11": (22, 12), "34": (8, 31)}
DEF = {"D23": (21, 38), "D7": (7, 9), "D3": (25, 25), "D11": (18, 13), "D34": (6.5, 28)}


def ease(t):
    return t * t * (3 - 2 * t)


def track(keys, t):
    """keys: list of (time, (x, y)). Smooth piecewise interpolation."""
    if t <= keys[0][0]:
        return keys[0][1]
    for (t0, p0), (t1, p1) in zip(keys, keys[1:]):
        if t0 <= t <= t1:
            u = ease((t - t0) / max(t1 - t0, 1e-6))
            return (p0[0] + (p1[0] - p0[0]) * u, p0[1] + (p1[1] - p0[1]) * u)
    return keys[-1][1]


def draw_frame(players, ball, label=None, sub=None):
    img = COURT.copy()
    shadow = Image.new("L", (W, H), 0)
    sd = ImageDraw.Draw(shadow)
    for (x, y), _team, _n in players:
        px, py = P(x, y)
        sd.ellipse([px - 14 + 4, py - 14 + 5, px + 14 + 4, py + 14 + 5], fill=110)
    bx, by, bh = ball
    bpx, bpy = P(bx, by)
    sd.ellipse([bpx - 6 + bh * 0.6, bpy - 4 + bh * 0.9, bpx + 6 + bh * 0.6, bpy + 4 + bh * 0.9], fill=90)
    shadow = shadow.filter(ImageFilter.GaussianBlur(4))
    img.paste((0, 0, 0), (0, 0), shadow)
    d = ImageDraw.Draw(img)
    for (x, y), team, n in players:
        px, py = P(x, y)
        if team == "off":
            d.ellipse([px - 14, py - 14, px + 14, py + 14], fill=(244, 244, 240), outline=(30, 30, 30), width=2)
            d.text((px, py), n, font=F_NUM, fill=(20, 22, 26), anchor="mm")
        else:
            d.ellipse([px - 14, py - 14, px + 14, py + 14], fill=(28, 44, 86), outline=(200, 210, 230), width=2)
            d.text((px, py), n, font=F_NUM, fill=(240, 240, 240), anchor="mm")
    r = 7 + bh * 0.05
    d.ellipse([bpx - r, bpy - r - bh, bpx + r, bpy + r - bh], fill=(236, 120, 36), outline=(60, 30, 10), width=2)
    if label:
        d.rectangle([W - 380, 20, W - 20, 70 if sub else 52], fill=(12, 13, 15))
        d.text((W - 368, 27), label, font=F_LBL, fill=(255, 210, 63))
        if sub:
            d.text((W - 368, 49), sub, font=F_SMALL, fill=(200, 200, 200))
    return img


def ball_flight(t, t0, t1, a, b, peak):
    u = min(max((t - t0) / (t1 - t0), 0), 1)
    return (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, peak * 4 * u * (1 - u))


def encode(name, frames_fn, n):
    path = os.path.join(OUT, name)
    p = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
         "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", "-crf", "20", "-movflags", "+faststart", path],
        stdin=subprocess.PIPE,
    )
    for i in range(n):
        p.stdin.write(frames_fn(i / FPS).tobytes())
    p.stdin.close()
    p.wait()
    print("wrote", path)


# ---------- original: contested pull-up at ~4.6 s ----------
DECISION = 4.0
RIM = (5.25, 25)

ORIG_TRACKS = {
    ("off", "23"): [(0, OFF["23"]), (2.0, (20, 38)), (4.0, (17, 36)), (4.6, (16.2, 35.4)), (8, (15, 34))],
    ("off", "7"): [(0, OFF["7"]), (8, (2.2, 4.4))],
    ("off", "3"): [(0, OFF["3"]), (4, (28, 26)), (8, (27, 26))],
    ("off", "11"): [(0, OFF["11"]), (4, (21, 13)), (8, (20, 14))],
    ("off", "34"): [(0, OFF["34"]), (5.4, (8, 30)), (6.6, (9, 25)), (8, (10, 24))],
    ("def", "D23"): [(0, DEF["D23"]), (2, (18, 36.5)), (4, (15.2, 35)), (4.8, (15.0, 34.8)), (8, (12, 31))],
    ("def", "D7"): [(0, DEF["D7"]), (3, (9, 13)), (4.5, (11, 22)), (5.2, (14, 31)), (8, (10, 25))],
    ("def", "D3"): [(0, DEF["D3"]), (8, (24, 25))],
    ("def", "D11"): [(0, DEF["D11"]), (4, (16, 16)), (8, (14, 18))],
    ("def", "D34"): [(0, DEF["D34"]), (5.5, (7, 27)), (6.6, (9, 21)), (8, (11, 22))],
}


def tracks_at(tracks, t):
    return [(track(k, t), team, n if team == "off" else "") for (team, n), k in tracks.items()]


def orig_frame(t):
    pl = tracks_at(ORIG_TRACKS, t)
    p23 = track(ORIG_TRACKS[("off", "23")], t)
    if t < 4.8:
        ball = (p23[0] + 0.6, p23[1] - 0.6, 3 if t < 4.5 else 3 + (t - 4.5) * 20)
    elif t < 5.7:
        ball = ball_flight(t, 4.8, 5.7, (16.2, 35.4), RIM, 70)
        ball = (ball[0], ball[1], ball[2] + 9)
    elif t < 6.6:
        bx, by, bh = ball_flight(t, 5.7, 6.6, RIM, (9, 21), 30)
        ball = (bx, by, bh + 6)
    else:
        p = track(ORIG_TRACKS[("def", "D34")], t)
        ball = (p[0] + 0.6, p[1] - 0.6, 3)
    return draw_frame(pl, ball, None)


def alt_tracks(overrides):
    """Branch every track at the decision time: same positions at t=0."""
    out = {}
    for key, k in ORIG_TRACKS.items():
        start = track(k, DECISION)
        out[key] = [(0, start)] + overrides.get(key, [(5, start)])
    return out


ALT_LABEL = "DEMO PLACEHOLDER: not AI output"

PASS_T = alt_tracks({
    ("off", "23"): [(1.0, (17.5, 36.3)), (5, (19, 37))],
    ("off", "7"): [(1.2, (2.2, 4.3)), (5, (2.4, 4.6))],
    ("def", "D7"): [(0.9, (11, 21)), (2.0, (5.5, 8.5)), (5, (5, 8))],
    ("def", "D23"): [(1.5, (15.5, 35)), (5, (14, 30))],
    ("off", "34"): [(2.4, (8, 30)), (3.6, (7, 26)), (5, (7.5, 25))],
    ("def", "D34"): [(2.4, (7, 27)), (3.6, (6.5, 24)), (5, (6.5, 24))],
})


def pass_frame(t):
    pl = tracks_at(PASS_T, t)
    s23 = track(PASS_T[("off", "23")], 0)
    p7 = track(PASS_T[("off", "7")], t)
    if t < 0.3:
        ball = (s23[0] + 0.6, s23[1] - 0.6, 3)
    elif t < 1.2:
        ball = ball_flight(t, 0.3, 1.2, (s23[0], s23[1]), (2.2, 4.3), 8)
        ball = (ball[0], ball[1], ball[2] + 4)
    elif t < 1.7:
        ball = (p7[0] + 0.6, p7[1] - 0.6, 3 + max(0, t - 1.4) * 25)
    elif t < 2.7:
        bx, by, bh = ball_flight(t, 1.7, 2.7, (2.2, 4.3), RIM, 75)
        ball = (bx, by, bh + 9)
    else:
        u = min((t - 2.7) / 0.5, 1)
        ball = (RIM[0], RIM[1] + u * 0.5, 9 - 9 * u)
    return draw_frame(pl, ball, ALT_LABEL, "Alternative A: kick-out to the left corner")


DRIVE_T = alt_tracks({
    ("off", "23"): [(1.6, (7.5, 31)), (2.2, (5.8, 28.5)), (5, (5, 29))],
    ("def", "D23"): [(1.6, (10, 32.5)), (2.2, (7.5, 30.5)), (5, (7, 30))],
    ("def", "D34"): [(1.2, (6.5, 29.5)), (2.0, (5.8, 30)), (5, (6, 29))],
    ("off", "34"): [(1.6, (10, 26)), (5, (10, 25))],
    ("def", "D7"): [(1.5, (9, 26)), (5, (8, 26))],
})


def drive_frame(t):
    pl = tracks_at(DRIVE_T, t)
    p23 = track(DRIVE_T[("off", "23")], t)
    if t < 2.1:
        bounce = abs(math.sin(t * 9)) * 3
        ball = (p23[0] + 0.7, p23[1] - 0.4, bounce)
    elif t < 2.6:
        bx, by, bh = ball_flight(t, 2.1, 2.6, (p23[0], p23[1]), RIM, 25)
        ball = (bx, by, bh + 6 + (t - 2.1) * 6)
    else:
        bx, by, bh = ball_flight(t, 2.6, 3.4, RIM, (7.5, 22), 20)
        ball = (bx, by, bh + 3) if t < 3.4 else (7.5, 22, 0)
    return draw_frame(pl, ball, ALT_LABEL, "Alternative B: baseline drive")


RESET_T = alt_tracks({
    ("off", "3"): [(1.0, (29, 25.5)), (5, (30, 24))],
    ("off", "23"): [(1.5, (22, 39)), (5, (24, 42))],
    ("off", "11"): [(2.2, (22, 11)), (5, (21, 10))],
    ("def", "D23"): [(1.5, (19, 37)), (5, (21, 39))],
    ("def", "D3"): [(1.4, (26, 25)), (5, (27, 24))],
    ("def", "D11"): [(2.4, (19, 13)), (5, (18, 12))],
    ("def", "D7"): [(2.0, (7, 10)), (5, (5, 8))],
})


def reset_frame(t):
    pl = tracks_at(RESET_T, t)
    s23 = track(RESET_T[("off", "23")], 0)
    p3 = track(RESET_T[("off", "3")], t)
    p11 = track(RESET_T[("off", "11")], t)
    if t < 0.3:
        ball = (s23[0] + 0.6, s23[1] - 0.6, 3)
    elif t < 1.0:
        ball = ball_flight(t, 0.3, 1.0, s23, (29, 25.5), 6)
        ball = (ball[0], ball[1], ball[2] + 4)
    elif t < 1.8:
        ball = (p3[0] + 0.6, p3[1] - 0.6, 3)
    elif t < 2.5:
        ball = ball_flight(t, 1.8, 2.5, (p3[0], p3[1]), (22, 11), 6)
        ball = (ball[0], ball[1], ball[2] + 4)
    else:
        ball = (p11[0] + 0.6, p11[1] + 0.6, 3)
    return draw_frame(pl, ball, ALT_LABEL, "Alternative C: pass back and reset")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    only = sys.argv[1:] or ["original", "pass", "drive", "reset"]
    if "original" in only:
        encode("original.mp4", orig_frame, 8 * FPS)
    if "pass" in only:
        encode("alt-pass.mp4", pass_frame, 5 * FPS)
    if "drive" in only:
        encode("alt-drive.mp4", drive_frame, 5 * FPS)
    if "reset" in only:
        encode("alt-reset.mp4", reset_frame, 5 * FPS)
