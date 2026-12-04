#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Monta o vídeo de primeiro uso (Build 145): corta o começo vazio, gera mp4,
webm, a capa e a legenda .vtt com os tempos que o tutorial.mjs anotou.

A legenda já vai GRAVADA na imagem (é o palco que a escreve); o .vtt é a
mesma legenda em texto, para quem publica o vídeo em outro lugar (YouTube) ou
precisa de leitor de tela.

    python3 brand/gerar/montar-tutorial.py pt
"""
import json, os, pathlib, subprocess, sys

L = sys.argv[1] if len(sys.argv) > 1 else 'pt'
RAIZ = pathlib.Path(__file__).resolve().parents[2]
D = RAIZ / 'public' / 'demo'
bruto = f'/tmp/tutorial-bruto-{L}.webm'
deixas = json.load(open(f'/tmp/tutorial-deixas-{L}.json', encoding='utf-8'))
CORTE = max(0.0, deixas[0]['ini'] - 0.4)      # o palco carregando, antes da primeira legenda

def run(*a):
    r = subprocess.run(a, capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(r.stderr[-900:])

run('ffmpeg', '-y', '-ss', f'{CORTE:.3f}', '-i', bruto, '-vf', 'fps=25,format=yuv420p', '-c:v', 'libx264',
    '-preset', 'slow', '-crf', '26', '-an', '-movflags', '+faststart', str(D / f'tutorial.{L}.mp4'), '-loglevel', 'error')
run('ffmpeg', '-y', '-ss', f'{CORTE:.3f}', '-i', bruto, '-vf', 'fps=25', '-c:v', 'libvpx-vp9', '-crf', '36', '-b:v', '0',
    '-row-mt', '1', '-an', str(D / f'tutorial.{L}.webm'), '-loglevel', 'error')
run('ffmpeg', '-y', '-ss', '1.0', '-i', str(D / f'tutorial.{L}.mp4'), '-frames:v', '1', '-q:v', '4',
    str(D / f'tutorial.{L}.jpg'), '-loglevel', 'error')

def ts(s):
    s = max(0.0, s)
    h, r = divmod(s, 3600); m, r = divmod(r, 60)
    return f'{int(h):02d}:{int(m):02d}:{r:06.3f}'

linhas = ['WEBVTT', '']
for i, d in enumerate(deixas, 1):
    linhas += [str(i), f"{ts(d['ini'] - CORTE)} --> {ts(d['fim'] - CORTE)}", d['txt'], '']
(D / f'tutorial.{L}.vtt').write_text('\n'.join(linhas), encoding='utf-8')

dur = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0',
                      str(D / f'tutorial.{L}.mp4')], capture_output=True, text=True).stdout.strip()
kb = lambda n: os.path.getsize(D / n) // 1024
print(f'{L}: {float(dur):.1f}s  mp4 {kb(f"tutorial.{L}.mp4")} KB  webm {kb(f"tutorial.{L}.webm")} KB  '
      f'jpg {kb(f"tutorial.{L}.jpg")} KB  vtt {len(deixas)} legendas')
