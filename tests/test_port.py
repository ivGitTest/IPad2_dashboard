"""Port configuration tests. Run: python3 -m unittest -v tests.test_port."""
import errno
import runpy
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

import server


class PortTests(unittest.TestCase):
    def test_environment_port_is_used_at_import(self):
        with patch("os.getenv", return_value="8080"):
            module = runpy.run_path(str(Path(server.__file__)))
        self.assertEqual(module["PORT"], 8080)

    def test_default_and_valid_boundaries(self):
        for value, expected in ((None, 80), ("1", 1), ("65535", 65535), ("8080", 8080)):
            with self.subTest(value=value), patch("os.getenv", return_value=value):
                self.assertEqual(server.load_port(), expected)

    def test_invalid_port_is_rejected_without_logging_value(self):
        for value in ("", "0", "-1", "65536", "8.5", "not-a-port"):
            with self.subTest(value=value), patch("os.getenv", return_value=value):
                with self.assertRaisesRegex(ValueError, r"^PORT must be an integer between 1 and 65535$"):
                    server.load_port()

    def test_startup_uses_configured_port_including_bind_fallback(self):
        for fallback in (False, True):
            http_server = MagicMock()
            outcomes = [OSError(errno.EADDRNOTAVAIL, "unavailable"), http_server] if fallback else [http_server]
            with self.subTest(fallback=fallback), \
                    patch("os.getenv", return_value="8080"), \
                    patch.object(Path, "read_text", return_value='{"server_ip": "127.0.0.1"}'), \
                    patch("urllib.request.urlopen", side_effect=OSError("offline")), \
                    patch("threading.Thread"), \
                    patch("builtins.print"), \
                    patch("http.server.ThreadingHTTPServer", side_effect=outcomes) as factory:
                runpy.run_path(str(Path(server.__file__)), run_name="__main__")
                self.assertEqual(factory.call_args_list[0].args[0], ("127.0.0.1", 8080))
                if fallback:
                    self.assertEqual(factory.call_args_list[1].args[0], ("0.0.0.0", 8080))
                http_server.serve_forever.assert_called_once_with()


if __name__ == "__main__":
    unittest.main()
