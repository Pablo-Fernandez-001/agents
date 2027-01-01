import importlib.util
import pathlib
import tempfile
import unittest
import subprocess
import threading
import urllib.request
import urllib.error
import json

path = pathlib.Path(__file__).resolve().parents[1] / 'docker/media-local/server.py'
spec = importlib.util.spec_from_file_location('media_local', path)
media = importlib.util.module_from_spec(spec)
spec.loader.exec_module(media)


class MediaTests(unittest.TestCase):
    def test_input_limits(self):
        for value in [None, [], [{}], [{'prompt': 'x' * 501}], [{'prompt': 5}]]:
            with self.subTest(value=value), self.assertRaises(ValueError):
                media.validate_scenes(value)

    def test_svg_escapes_input(self):
        svg = media.make_svg('<script>alert("x")</script> & texto')
        self.assertNotIn('<script>', svg)
        self.assertIn('&lt;script&gt;', svg)
        self.assertIn('&amp;', svg)

    def test_http_image_download_and_invalid_input(self):
        with tempfile.TemporaryDirectory() as temp:
            previous = media.OUTPUT
            media.OUTPUT = pathlib.Path(temp)
            server = media.HTTPServer(('127.0.0.1', 0), media.Handler)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            base = f'http://127.0.0.1:{server.server_port}'
            try:
                request = urllib.request.Request(base + '/image', data=json.dumps({'prompt': '<hola>'}).encode(), headers={'Content-Type': 'application/json'})
                with urllib.request.urlopen(request) as response:
                    result = json.load(response)
                filename = result['url'].rsplit('/', 1)[-1]
                with urllib.request.urlopen(base + '/files/' + filename) as response:
                    self.assertIn(b'&lt;hola&gt;', response.read())
                bad = urllib.request.Request(base + '/render', data=b'{"storyboard":[]}', headers={'Content-Type': 'application/json'})
                with self.assertRaises(urllib.error.HTTPError) as error:
                    urllib.request.urlopen(bad)
                self.assertEqual(error.exception.code, 400)
                with self.assertRaises(urllib.error.HTTPError) as error:
                    urllib.request.urlopen(base + '/files/../../etc/passwd')
                self.assertEqual(error.exception.code, 404)
            finally:
                server.shutdown()
                server.server_close()
                thread.join()
                media.OUTPUT = previous

    @unittest.skipUnless(__import__('shutil').which('ffmpeg') and pathlib.Path(media.FONT).is_file(), 'Requiere FFmpeg y fuente Linux; ejecutar en el contenedor media-local')
    def test_real_mp4_has_no_audio(self):
        with tempfile.TemporaryDirectory() as temp:
            target = pathlib.Path(temp) / 'result.mp4'
            media.render([{'prompt': "Prueba: 100% 'texto' — español"}, {'prompt': 'Segundo plano'}], target)
            self.assertGreater(target.stat().st_size, 1000)
            result = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', str(target)], capture_output=True, text=True, check=True)
            self.assertEqual(result.stdout.strip(), 'video')


if __name__ == '__main__':
    unittest.main()
