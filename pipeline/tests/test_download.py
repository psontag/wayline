import os
import sys
import urllib.error

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import download  # noqa: E402


def answers(monkeypatch, *results):
    """Downloads that give these results in turn: an error, or None for a file."""
    left = list(results)

    def retrieve(url, path):
        error = left.pop(0)
        if error:
            raise error
        with open(path, "w") as f:
            f.write("data")

    monkeypatch.setattr(download.urllib.request, "urlretrieve", retrieve)
    monkeypatch.setattr(download.time, "sleep", lambda s: None)
    return left


def http_error(code):
    return urllib.error.HTTPError("u", code, "", None, None)


def test_tries_again_after_network_and_server_errors(tmp_path, monkeypatch):
    answers(monkeypatch, urllib.error.URLError("unreachable"), http_error(503), None)
    download.fetch("u", str(tmp_path / "f"))
    assert (tmp_path / "f").read_text() == "data"


def test_skips_a_missing_file(tmp_path, monkeypatch):
    left = answers(monkeypatch, http_error(404), None)
    download.fetch("u", str(tmp_path / "f"))
    assert not (tmp_path / "f").exists()
    assert len(left) == 1


def test_gives_up_in_the_end(tmp_path, monkeypatch):
    answers(monkeypatch, *[http_error(503)] * 4)
    with pytest.raises(urllib.error.HTTPError):
        download.fetch("u", str(tmp_path / "f"))
