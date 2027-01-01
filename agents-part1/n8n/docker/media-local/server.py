"""Local educational cards, not generative image/video inference."""
import html
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import textwrap
import time
import uuid
from http.server import BaseHTTPRequestHandler, HTTPServer

OUTPUT = Path(os.environ.get('MEDIA_OUTPUT', '/tmp/media-local'))
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'


def validate_text(value):
    if not isinstance(value, str) or not value.strip() or len(value) > 500:
        raise ValueError('Cada prompt debe tener entre 1 y 500 caracteres')
    if any(ord(c) < 32 and c not in '\n\t\r' for c in value):
        raise ValueError('El prompt contiene caracteres de control')
    return value.strip()


def validate_scenes(scenes):
    if not isinstance(scenes, list) or not 1 <= len(scenes) <= 6:
        raise ValueError('storyboard debe contener entre 1 y 6 escenas')
    for scene in scenes:
        if not isinstance(scene, dict):
            raise ValueError('Cada escena debe ser un objeto con prompt')
        validate_text(scene.get('prompt'))
    return scenes


def make_svg(prompt):
    lines = textwrap.wrap(validate_text(prompt), width=45)
    spans = ''.join(f'<tspan x="60" dy="36">{html.escape(line)}</tspan>' for line in lines)
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540"><rect width="960" height="540" fill="#142438"/><text x="60" y="45" fill="#a7d4fa" font-family="sans-serif" font-size="20">STORYBOARD · TARJETA DE TEXTO</text><text x="60" y="80" fill="white" font-family="sans-serif" font-size="28">{spans}</text></svg>'


def render(scenes, target):
    validate_scenes(scenes)
    with tempfile.TemporaryDirectory(prefix='cards-') as temp:
        work = Path(temp)
        for index, scene in enumerate(scenes):
            text = work / f'{index}.txt'
            text.write_text('\n'.join(textwrap.wrap(scene['prompt'], width=45)), encoding='utf-8')
            # Text is a file, never shell syntax or an FFmpeg filter expression.
            subprocess.run([
                'ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'lavfi',
                '-i', 'color=c=0x142438:s=960x540:r=24:d=5',
                '-vf', f'drawtext=fontfile={FONT}:textfile={index}.txt:expansion=none:fontcolor=white:fontsize=28:line_spacing=10:x=60:y=80',
                '-an', '-c:v', 'libx264', '-threads', '2', '-preset', 'ultrafast',
                '-pix_fmt', 'yuv420p', f'{index}.mp4',
            ], cwd=work, check=True, capture_output=True, timeout=15)
        (work / 'list.txt').write_text(''.join(f"file '{i}.mp4'\n" for i in range(len(scenes))), encoding='utf-8')
        subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'concat', '-safe', '1', '-i', 'list.txt', '-c', 'copy', '-movflags', '+faststart', str(target.resolve())], cwd=work, check=True, capture_output=True, timeout=15)


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(15)

    def reply(self, status, payload):
        data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        target = None
        try:
            if self.path not in ['/image', '/render']:
                self.reply(404, {'error': 'Ruta desconocida'})
                return
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 16000:
                self.reply(413, {'error': 'Cuerpo vacío o demasiado grande'})
                return
            payload = json.loads(self.rfile.read(size))
            if not isinstance(payload, dict):
                raise ValueError('Se requiere un objeto JSON')
            # shortcut: archivos efímeros hasta 24 h / 100 resultados; usar almacenamiento propio para conservarlos.
            files = sorted(OUTPUT.glob('*'), key=lambda p: p.stat().st_mtime, reverse=True)
            for i, file in enumerate(files):
                if i >= 99 or time.time() - file.stat().st_mtime > 86400:
                    file.unlink()
            identifier = uuid.uuid4().hex
            if self.path == '/image':
                target = OUTPUT / (identifier + '.svg')
                target.write_text(make_svg(payload.get('prompt')), encoding='utf-8')
                self.reply(200, {'url': f'http://media-local:8000/files/{target.name}', 'kind': 'svg_text_card', 'prompt': payload['prompt']})
            else:
                validate_scenes(payload.get('storyboard'))
                target = OUTPUT / (identifier + '.mp4')
                render(payload['storyboard'], target)
                self.reply(200, {'video': {'url': f'http://media-local:8000/files/{target.name}', 'kind': 'silent_text_cards', 'seconds': 5 * len(payload['storyboard'])}})
        except (ValueError, UnicodeError) as error:
            self.reply(400, {'error': str(error)})
        except (OSError, subprocess.SubprocessError):
            if target:
                target.unlink(missing_ok=True)
            self.reply(500, {'error': 'No se pudo generar el archivo; revisa FFmpeg y los recursos disponibles'})

    def do_GET(self):
        if self.path == '/health':
            self.reply(200, {'ok': True})
            return
        if not re.fullmatch(r'/files/[0-9a-f]{32}\.(svg|mp4)', self.path):
            self.reply(404, {'error': 'Archivo no encontrado'})
            return
        file = OUTPUT / self.path.rsplit('/', 1)[-1]
        if not file.is_file():
            self.reply(404, {'error': 'Archivo no encontrado o vencido'})
            return
        self.send_response(200)
        self.send_header('Content-Type', 'image/svg+xml' if file.suffix == '.svg' else 'video/mp4')
        self.send_header('Content-Disposition', f'attachment; filename="{file.name}"')
        self.send_header('Content-Length', str(file.stat().st_size))
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        with file.open('rb') as stream:
            shutil.copyfileobj(stream, self.wfile)


if __name__ == '__main__':
    OUTPUT.mkdir(parents=True, exist_ok=True)
    server = HTTPServer(('0.0.0.0', 8000), Handler)
    server.serve_forever()
