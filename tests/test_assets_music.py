"""Offline tests for the music manifest: stream URLs, consent note, copies, credits."""

import copy
import json

import pytest

from tools.assets import credits, music


def track() -> dict:
    """The committed theme entry, as a fresh copy."""
    return copy.deepcopy(music.load_music()[0])


def test_committed_manifest_is_valid_and_pinned() -> None:
    """The theme streams from Wavlake through OP3 and both copies carry size and sum."""
    entries = music.load_music()
    assert music.validate_music(entries) == []
    [theme] = entries
    assert theme["title"] == "WEBFIVEFOURTHREETWOONE" and theme["artist"] == "Zazawowow"
    assert theme["stream_url"].startswith(music.OP3_PREFIX)
    assert theme["stream_url"].endswith(theme["media_url"])
    assert {out["codec"] for out in theme["outputs"]} == {"libopus", "libmp3lame"}


def test_stream_must_go_through_the_play_counter() -> None:
    """A stream URL without OP3, or for another file, would not count the play."""
    entry = track()
    entry["stream_url"] = entry["media_url"]
    assert any("OP3" in error for error in music.validate_music([entry]))
    entry = track()
    entry["stream_url"] = entry["stream_url"].replace(".mp3", "-other.mp3")
    assert music.validate_music([entry])


def test_consent_and_hosts_are_required() -> None:
    """The note records the artist's consent; pages and media stay on Wavlake's hosts."""
    entry = track()
    entry["license"] = "CC BY 4.0"
    assert any("consent" in error for error in music.validate_music([entry]))
    entry = track()
    entry["page_url"] = "https://example.invalid/track"
    assert any("page_url" in error for error in music.validate_music([entry]))


def test_outputs_stay_in_the_audio_folder_with_matching_codec() -> None:
    """Copies land under public/assets/audio, an .ogg is Opus, a duplicate path is an error."""
    entry = track()
    entry["outputs"][0]["path"] = "apps/web/public/theme.ogg"
    assert any("bad output path" in error for error in music.validate_music([entry]))
    entry = track()
    entry["outputs"][0]["codec"] = "libmp3lame"
    assert any("does not fit" in error for error in music.validate_music([entry]))
    entry = track()
    entry["outputs"][1] = dict(entry["outputs"][0])
    assert any("duplicate" in error for error in music.validate_music([entry]))


def test_unpinned_outputs_pass_only_before_pinning() -> None:
    """A fresh entry may lack sizes and sums while --pin builds it, never after."""
    entry = track()
    for out in entry["outputs"]:
        out["bytes"], out["sha256"] = 0, ""
    assert music.validate_music([entry], pinned=False) == []
    assert any("not pinned" in error for error in music.validate_music([entry]))


def test_encode_strips_cover_and_tags_and_normalises() -> None:
    """Audio stream only, no metadata, linear loudnorm with the measured values, bit-exact."""
    measured = {
        "input_i": "-13.40",
        "input_tp": "0.00",
        "input_lra": "2.90",
        "input_thresh": "-23.6",
        "target_offset": "0.1",
    }
    entry = track()
    out = entry["outputs"][0]
    audio_filter = music.loudnorm_filter(entry["target_lufs"], measured)
    args = music.encode_args(music.ROOT / "in.mp3", music.ROOT / "out.ogg", out, audio_filter)
    assert args[args.index("-map") + 1] == "0:a:0"
    assert "-vn" in args and args[args.index("-map_metadata") + 1] == "-1"
    assert "I=-16:" in audio_filter and "measured_I=-13.40" in audio_filter
    assert audio_filter.endswith("linear=true")
    assert args[args.index("-c:a") + 1] == "libopus" and "+bitexact" in args


def test_loudnorm_measurement_is_read_from_ffmpeg_output() -> None:
    """The JSON block of the first pass is found in the middle of ffmpeg's log."""
    block = {"input_i": "-13.41", "input_tp": "-0.02", "target_offset": "0.04"}
    text = "size=N/A time=00:04:09\n[Parsed_loudnorm_0 @ 0x1]\n" + json.dumps(block) + "\n"
    assert music.parse_loudnorm(text)["input_i"] == "-13.41"
    with pytest.raises(ValueError):
        music.parse_loudnorm("no numbers here")


def test_check_reports_missing_copies(tmp_path) -> None:
    """An empty checkout has none of the copies."""
    entries = music.load_music()
    assert music.check(entries, tmp_path) == [out["path"] for out in entries[0]["outputs"]]


def test_music_credit_names_track_artist_and_wavlake() -> None:
    """Credits show the track by Zazawowow with a link to listen and support on Wavlake."""
    [entry] = credits.music_entries(music.load_music())
    assert entry["kind"] == "music"
    assert entry["title"] == "WEBFIVEFOURTHREETWOONE" and entry["author"] == "Zazawowow"
    assert entry["support_url"].startswith("https://wavlake.com/track/")
    assert entry["support_label"] == "Listen and support on Wavlake"
    assert "consent" in entry["changes"] and "WEBFIVE" in entry["changes"]
    with pytest.raises(KeyError):
        credits.music_entries([{**track(), "asset": "unknown_track"}])


def test_committed_credits_list_the_theme_first() -> None:
    """The committed credits.json opens its assets with the theme."""
    committed = json.loads(credits.OUTPUT.read_text(encoding="utf-8"))
    first = committed["assets"][0]
    assert first["kind"] == "music" and first["author"] == "Zazawowow"
