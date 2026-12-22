"""Exécuter avec python -B tests/domaines-formateurs.py, sans réseau ni droits root."""
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch, call


path = Path(__file__).resolve().parents[1] / "deploy/domaines-formateurs.py"
spec = importlib.util.spec_from_file_location("domaines", path)
dom = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dom)


class Domaines(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        dom.STATE = dom.NGINX = Path(directory.name)

    def test_names(self):
        for slug in ["", "www", "formation", "api", "autoconfig", "autodiscover",
                     "x" * 64, "../a", "a.b", "-evil", "a\n", "x;return 301;"]:
            with self.assertRaises(ValueError):
                dom.config(slug)
        text = dom.config("ecole-2")
        self.assertIn("server_name ecole-2.aidarasa.com;", text)
        self.assertIn("https://aidarasa.com/ecole-2$uri$is_args$args", text)

    def test_sync(self):
        def response(req, **opts):
            body = io.BytesIO(json.dumps({"organizations": [
                {"slug": n} for n in ["ok", "inactif", "www", "ok", "ko"]
            ]}).encode())
            body.url = req.full_url
            return body

        def provision(slug):
            if slug == "ko":
                raise RuntimeError("certificat indisponible (test)")

        with patch.object(dom, "urlopen", response), patch.object(dom, "provision", side_effect=provision) as p:
            dom.sync()
            dom.sync()
            self.assertEqual(p.call_args_list, [call("inactif"), call("ko"), call("ok")])
            self.assertEqual((dom.STATE / "actifs").read_text(), "inactif\nok\n")

    @patch.object(dom.socket, "gethostbyname_ex", return_value=("host", [], [dom.IP]))
    @patch.object(dom, "run", return_value="server_name level-up-dermo-solution.aidarasa.com;")
    @patch.object(dom, "verified")
    def test_manual_domain_unchanged(self, verify, run, dns):
        dom.provision("level-up-dermo-solution")
        run.assert_called_once_with("nginx", "-T")
        verify.assert_called_once_with("level-up-dermo-solution")

    @patch.object(dom.socket, "gethostbyname_ex", return_value=("host", [], [dom.IP]))
    @patch.object(dom.time, "sleep")
    @patch.object(dom, "run", return_value="")
    @patch.object(dom, "verified")
    def test_create_once(self, verify, run, sleep, dns):
        dom.provision("test-2")
        dom.provision("test-2")
        self.assertEqual([c.args[0] for c in run.call_args_list], ["nginx", "certbot", "nginx", "systemctl"])
        self.assertEqual(verify.call_count, 2)

    def test_rollback(self):
        conf = dom.NGINX / "test.conf"
        with patch.object(dom, "run", side_effect=RuntimeError("nginx")):
            with self.assertRaises(RuntimeError):
                dom.install_conf(conf, "test")
        self.assertFalse(conf.exists())


if __name__ == "__main__":
    unittest.main()
