"""Edits the Revenant demo video from the recorded pieces in D:\\RevenantVideo.

    python edit.py D:/RevenantVideo

Picture: title cards and the recorded `wake` scene, graded and scaled to 1080p, with captions.
Sound: the page's own audio (rain, thunder, coils, the creature's voice) under the narration,
ducked while the narrator speaks, over a synthesized drone-and-rain bed.
"""
import json
import subprocess
import sys
from pathlib import Path

W = Path(sys.argv[1])
OUT = W / "out"
OUT.mkdir(exist_ok=True)
SCENE = W / "wake"
timing = json.loads((SCENE / "timing.json").read_text())
AUDIO_OFFSET = timing["audio"][0]["offset"]  # page audio second 0 = video second AUDIO_OFFSET

FPS = 30
FONT_HEAD = "bahnschrift.ttf"
FONT_MONO = "consola.ttf"


def run(args):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args], check=True, cwd=W)


def esc(t: str) -> str:
    return t.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\u2019").replace(",", "\\,")


def caption(text, sub, start, end):
    """A lower-third caption: a bold line and a mono subline, fading in and out."""
    a = f"if(lt(t,{start}+0.4),(t-{start})/0.4,if(gt(t,{end}-0.4),({end}-t)/0.4,1))"
    en = f"between(t,{start},{end})"
    return (
        f"drawbox=x=72:y=ih-214:w=6:h=96:color=0x9fc2ff@0.9:t=fill:enable='{en}',"
        f"drawtext=fontfile={FONT_HEAD}:text='{esc(text)}':x=96:y=h-216:fontsize=52:fontcolor=0xe6f0ff:alpha='{a}':enable='{en}':"
        f"shadowcolor=black@0.8:shadowx=0:shadowy=2,"
        f"drawtext=fontfile={FONT_MONO}:text='{esc(sub)}':x=98:y=h-150:fontsize=26:fontcolor=0xd9d6cf:alpha='{a}':enable='{en}':"
        f"shadowcolor=black@0.8:shadowx=0:shadowy=2"
    )


def tag(text, start, end):
    """A small top-right tag, e.g. how much time was skipped."""
    en = f"between(t,{start},{end})"
    return (
        f"drawtext=fontfile={FONT_MONO}:text='{esc(text)}':x=w-tw-60:y=54:fontsize=24:fontcolor=0xe0995a:"
        f"box=1:boxcolor=black@0.55:boxborderw=12:enable='{en}'"
    )


GRADE = "scale=1920:1080:flags=lanczos,eq=contrast=1.06:saturation=0.92:gamma=0.98,vignette=PI/5"

# ── segments: (name, source, start, end, captions/tags, fade_in, fade_out) ──
# times are seconds in the source clip
segments = [
    ("open", "cards/open.webm", 0.2, 9.0, [], ("black", 0.8), ("black", 0.5)),
    ("later", "cards/later.webm", 0.2, 6.0, [], ("black", 0.4), ("black", 0.4)),
    ("gate", "wake/wake.mp4", 0.0, 6.4, [], ("black", 0.6), None),
    ("assemble", "wake/wake.mp4", 6.6, 13.0, [], None, None),
    ("stitch", "wake/wake.mp4", 13.0, 24.9, [
        ("BRAIN", "Llama 3.2 1B  ·  WebGPU", 0.3, 2.4),
        ("EARS", "Whisper  ·  WebAssembly", 2.6, 4.7),
        ("VOICE", "Kokoro 82M  ·  WebGPU + Web Audio", 4.9, 7.0),
        ("MEMORY", "MiniLM embeddings  ·  IndexedDB", 7.2, 9.3),
        ("EYES", "EfficientDet  ·  MediaPipe", 9.5, 11.8),
    ], None, None),
    ("charge", "wake/wake.mp4", 24.9, 34.5, [], None, ("white", 0.25)),
    ("alive", "wake/wake.mp4", 114.0, 132.0, [("tag", "1 MIN 30 S LATER  ·  LOADING FROM STORAGE", 0.0, 4.0)], ("white", 0.5), None),
    ("talk", "wake/wake.mp4", 132.0, 188.4, [
        ("THE BRAIN", "Llama 3.2 1B on this laptop's GPU  ·  streamed, spoken per sentence", 3.0, 9.0),
        ("THE EYES", "MediaPipe object detection on the camera", 29.0, 35.0),
    ], None, ("black", 0.6)),
    ("build", "cards/build.webm", 0.2, 14.0, [], ("black", 0.4), ("black", 0.4)),
    ("end", "cards/end.webm", 0.0, 7.0, [], ("black", 0.2), ("black", 1.2)),
]

# narration and effects, placed relative to the start of a segment: (file, segment, offset, volume)
cues = [
    ("n01.wav", "open", 0.9, 1.0),
    ("n02.wav", "later", 0.3, 1.0),
    ("thunder.wav", "later", 2.0, 0.9),
    ("crack.wav", "later", 1.95, 0.5),
    ("n03.wav", "assemble", 0.4, 1.0),
    ("n04.wav", "stitch", 0.5, 1.0),
    ("n05.wav", "charge", 0.6, 1.0),
    ("n06.wav", "talk", 0.4, 1.0),
    ("n07.wav", "talk", 17.6, 1.0),
    ("n08.wav", "talk", 26.0, 1.0),
    ("n12.wav", "build", 0.6, 1.0),
    ("n13.wav", "end", 1.0, 1.0),
    ("thunder.wav", "end", 0.1, 0.8),
]

# ── 1. render each segment's picture and its page audio ──
starts, t = {}, 0.0
for name, src, a, b, caps, fin, fout in segments:
    dur = b - a
    starts[name] = t
    t += dur
    vf = [GRADE] if "wake" in src else ["scale=1920:1080:flags=lanczos"]
    for c in caps:
        vf.append(tag(c[1], c[2], c[3]) if c[0] == "tag" else caption(*c))
    if fin:
        vf.append(f"fade=t=in:st=0:d={fin[1]}:color={fin[0]}")
    if fout:
        vf.append(f"fade=t=out:st={dur - fout[1]:.3f}:d={fout[1]}:color={fout[0]}")
    vf.append(f"fps={FPS},format=yuv420p")
    run(["-ss", str(a), "-t", str(dur), "-i", src, "-vf", ",".join(vf), "-an",
         "-c:v", "libx264", "-preset", "medium", "-crf", "17", str(OUT / f"{name}.mp4")])
    # the page's own sound for this stretch, if the page was making any
    pa = a - AUDIO_OFFSET
    if "wake" in src and pa + dur > 0:
        pre = max(0.0, -pa)
        run(["-ss", str(max(0.0, pa)), "-t", str(dur - pre), "-i", "wake/audio0.webm",
             "-af", f"adelay={int(pre * 1000)}:all=1,apad=whole_dur={dur},aformat=sample_rates=48000:channel_layouts=stereo",
             "-c:a", "pcm_s16le", str(OUT / f"{name}.wav")])
    else:
        run(["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", str(dur), "-c:a", "pcm_s16le", str(OUT / f"{name}.wav")])
    print(f"{name:9s} {starts[name]:6.1f}s  +{dur:.1f}s")

total = t
print(f"total {total:.1f}s")

# ── 2. join the pictures and the page audio ──
(OUT / "list.txt").write_text("".join(f"file '{n}.mp4'\n" for n, *_ in segments))
run(["-f", "concat", "-safe", "0", "-i", "out/list.txt", "-c", "copy", "out/picture.mp4"])
run([*sum((["-i", f"out/{n}.wav"] for n, *_ in segments), []),
     "-filter_complex", f"concat=n={len(segments)}:v=0:a=1[a]", "-map", "[a]", "-c:a", "pcm_s16le", "out/page.wav"])

# ── 3. narration track and the final mix ──
inputs, labels = [], []
for i, (f, seg, off, vol) in enumerate(cues):
    at = int((starts[seg] + off) * 1000)
    inputs += ["-i", f]
    labels.append(f"[{i}]aformat=sample_rates=48000:channel_layouts=stereo,volume={vol},adelay={at}:all=1[c{i}]")
n = len(cues)
run([*inputs, "-filter_complex",
     ";".join(labels) + ";" + "".join(f"[c{i}]" for i in range(n)) + f"amix=inputs={n}:normalize=0:duration=longest,apad=whole_dur={total}[v]",
     "-map", "[v]", "-t", str(total), "-c:a", "pcm_s16le", "out/voice.wav"])

run(["-i", "out/page.wav", "-i", "bed.wav", "-i", "out/voice.wav", "-i", "out/picture.mp4", "-filter_complex",
     # bed fades out under the end card; page audio and bed duck while the narrator speaks
     f"[1]atrim=0:{total},afade=t=out:st={total - 3}:d=3,volume=0.32[bed];"
     "[0]volume=0.95[page];"
     "[page][bed]amix=inputs=2:normalize=0[under];"
     "[2]asplit=2[vo][key];"
     "[under][key]sidechaincompress=threshold=0.04:ratio=6:attack=40:release=500[ducked];"
     "[ducked][vo]amix=inputs=2:normalize=0,alimiter=limit=0.95,loudnorm=I=-15:TP=-1.5:LRA=11[mix]",
     "-map", "3:v", "-map", "[mix]", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart",
     "-t", str(total), "Revenant_demo.mp4"])
print("done:", W / "Revenant_demo.mp4")
