"""Offline tests for the voice clip manifest: sources, licence, release note, clips, outputs."""

import copy
from pathlib import Path

import pytest

from tools.assets import voice

SHA = "a" * 64


def manifest() -> dict:
    """A small valid, pinned manifest: one source, one clip with Opus and MP3."""
    return copy.deepcopy(
        {
            "sources": [
                {
                    "source": "gigi-riga-reading",
                    "speaker": "gigi",
                    "title": "Cryptography is Not Enough (reading)",
                    "author": "Gigi",
                    "page_url": "https://dergigi.com/cryptography",
                    "media_url": "https://dergigi.com/assets/audio/cryptography-is-not-enough.ogg",
                    "license": "CC BY-SA 4.0",
                    "license_url": "https://creativecommons.org/licenses/by-sa/4.0/",
                    "release": "released by Gigi for lines of his original talk",
                    "source_path": "assets-incoming/gigi-riga/cryptography-is-not-enough.ogg",
                    "source_bytes": 28226185,
                    "source_sha256": SHA,
                    "source_lufs": -18.2,
                    "target_lufs": -16.0,
                }
            ],
            "clips": [
                {
                    "clip": "gigi-not-steal",
                    "source": "gigi-riga-reading",
                    "text": "In short, you shall not steal.",
                    "start_s": 86.325,
                    "end_s": 88.95,
                    "gain_db": 2.2,
                    "outputs": [
                        {
                            "path": "apps/web/public/assets/audio/voice/gigi/not-steal.ogg",
                            "codec": "libopus",
                            "bitrate_kbps": 48,
                            "bytes": 15618,
                            "sha256": SHA,
                        },
                        {
                            "path": "apps/web/public/assets/audio/voice/gigi/not-steal.mp3",
                            "codec": "libmp3lame",
                            "bitrate_kbps": 64,
                            "bytes": 21524,
                            "sha256": SHA,
                        },
                    ],
                }
            ],
        }
    )


def test_a_pinned_manifest_is_valid() -> None:
    """The fixture passes as it would be committed."""
    assert voice.validate_voice(manifest()) == []


def test_the_committed_manifest_is_valid() -> None:
    """tools/assets/voice.json names Gigi's reading, its licence and his release."""
    data = voice.load_voice()
    assert voice.validate_voice(data) == []
    reading = {src["source"]: src for src in data["sources"]}["gigi-riga-reading"]
    assert reading["speaker"] == "gigi"
    assert reading["license"] == "CC BY-SA 4.0"
    assert reading["source_path"].startswith(voice.INBOX)


def test_a_source_may_stand_without_clips() -> None:
    """Clips are cut once the lines they voice exist; clips must still be a list."""
    data = manifest()
    data["clips"] = []
    assert voice.validate_voice(data) == []
    data["clips"] = None
    assert voice.validate_voice(data) == ["manifest is not {sources, clips}"]


def test_check_passes_without_clips_and_without_the_source(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    """CI has no source recording: with no clips there is no file to miss."""
    data = manifest()
    data["clips"] = []
    monkeypatch.setattr(voice, "load_voice", lambda: data)
    assert not (tmp_path / data["sources"][0]["source_path"]).exists()
    assert voice.main(["--check", "--root", str(tmp_path)]) == 0


def test_check_finds_a_missing_clip_file(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    """A pinned clip whose file is not installed fails the check."""
    data = manifest()
    monkeypatch.setattr(voice, "load_voice", lambda: data)
    assert voice.main(["--check", "--root", str(tmp_path)]) == 1


def test_unpinned_outputs_pass_only_before_pinning() -> None:
    """Before --pin an output has no size, sum or gain yet; after it, all three are required."""
    data = manifest()
    clip = data["clips"][0]
    clip["gain_db"] = None
    for out in clip["outputs"]:
        out["bytes"], out["sha256"] = 0, ""
    assert voice.validate_voice(data, pinned=False) == []
    errors = voice.validate_voice(data)
    assert any("not pinned (bytes)" in e for e in errors)
    assert any("not pinned (sha256)" in e for e in errors)
    assert any("gain not pinned" in e for e in errors)


def test_the_source_stays_in_the_gitignored_inbox() -> None:
    """A real person's recording is a build input, never a committed or served file."""
    data = manifest()
    data["sources"][0]["source_path"] = "apps/web/public/gigi.ogg"
    assert any("inbox" in e for e in voice.validate_voice(data))


def test_licence_and_release_note_are_required() -> None:
    """Only a known licence with its URL, and every source records its owner's release."""
    data = manifest()
    data["sources"][0]["license"] = "All rights reserved"
    assert any("licence" in e for e in voice.validate_voice(data))
    data = manifest()
    data["sources"][0]["license_url"] = "https://example.invalid/"
    assert any("licence" in e for e in voice.validate_voice(data))
    data = manifest()
    data["sources"][0]["release"] = " "
    assert any("release" in e for e in voice.validate_voice(data))


def test_clip_ids_name_their_speaker_and_are_unique() -> None:
    """An id starts with the source's speaker; a second clip with the same id is an error."""
    data = manifest()
    data["clips"][0]["clip"] = "mapsky-not-steal"
    assert any("speaker" in e for e in voice.validate_voice(data))
    data = manifest()
    twin = copy.deepcopy(data["clips"][0])
    for out in twin["outputs"]:
        out["path"] = out["path"].replace("not-steal", "not-steal-2")
    data["clips"].append(twin)
    assert any("duplicate id" in e for e in voice.validate_voice(data))


@pytest.mark.parametrize(("start", "end"), [(5.0, 5.0), (6.0, 5.0), (-1.0, 2.0), (0.0, 12.5)])
def test_a_clip_span_is_forward_and_short(start: float, end: float) -> None:
    """Start before end, inside the file, at most MAX_CLIP_S long."""
    data = manifest()
    data["clips"][0]["start_s"], data["clips"][0]["end_s"] = start, end
    assert any("bad span" in e for e in voice.validate_voice(data))


def test_outputs_stay_in_the_voice_folder_with_matching_codec() -> None:
    """Files land under public/assets/audio/voice, .ogg is Opus, a duplicate path is an error."""
    data = manifest()
    data["clips"][0]["outputs"][0]["path"] = "apps/web/public/assets/audio/theme/x.ogg"
    assert any("bad output path" in e for e in voice.validate_voice(data))
    data = manifest()
    data["clips"][0]["outputs"][0]["codec"] = "libmp3lame"
    assert any("does not fit" in e for e in voice.validate_voice(data))
    data = manifest()
    data["clips"][0]["outputs"][1] = copy.deepcopy(data["clips"][0]["outputs"][0])
    assert any("duplicate output" in e for e in voice.validate_voice(data))
    data = manifest()
    data["clips"][0]["outputs"][0]["bitrate_kbps"] = 320
    assert any("bad bitrate" in e for e in voice.validate_voice(data))


def test_gain_reaches_the_target_unless_the_peak_would_pass_the_limit() -> None:
    """+2.2 dB lifts the source to -16 LUFS; a loud clip gets only what its peak allows."""
    src = manifest()["sources"][0]
    assert voice.gain_for(src, -6.0) == pytest.approx(2.2)
    assert voice.gain_for(src, -3.0) == pytest.approx(voice.TRUE_PEAK_DB + 3.0)
    assert voice.gain_for(src, -3.0) < 2.2


def test_the_filter_fades_both_ends_of_the_span() -> None:
    """Gain first, a short fade in at 0 and a fade out that ends with the clip."""
    clip = manifest()["clips"][0]
    span = clip["end_s"] - clip["start_s"]
    text = voice.clip_filter(clip, 2.2)
    assert text.startswith("volume=2.20dB,")
    assert f"afade=t=in:st=0:d={voice.FADE_IN_S:g}" in text
    assert f"afade=t=out:st={span - voice.FADE_OUT_S:.3f}:d={voice.FADE_OUT_S:g}" in text


def test_encode_reads_exactly_the_span_and_writes_bit_exact_mono() -> None:
    """Input seek to the start for the span's length; mono 48 kHz; no tags; bit-exact flags."""
    data = manifest()
    clip, out = data["clips"][0], data["clips"][0]["outputs"][0]
    args = voice.encode_args(Path("src.ogg"), Path("out.ogg"), clip, out, 2.2)
    assert args[args.index("-ss") + 1] == "86.325"
    assert args[args.index("-t") + 1] == "2.625"
    assert args.index("-ss") < args.index("-i")
    assert args[args.index("-ac") + 1] == "1" and args[args.index("-ar") + 1] == "48000"
    assert args[args.index("-c:a") + 1] == "libopus" and args[args.index("-b:a") + 1] == "48k"
    assert "-map_metadata" in args and "+bitexact" in args


def test_the_game_table_is_written_from_the_committed_manifest() -> None:
    """VOICE_CLIPS in voice.data.ts is what --pin writes: one entry per clip, nothing by hand."""
    data = voice.load_voice()
    assert voice.table_in() == voice.table(data)
    assert len(data["clips"]) == 38


def test_the_table_gives_each_clip_its_speaker_file_length_and_words() -> None:
    """One row per clip: its id, then clip(speaker, file name, end_s minus start_s, words)."""
    rows = voice.table(manifest())
    assert rows[0].startswith(voice.TABLE_START) and rows[-1] == voice.TABLE_END
    assert (
        "  'gigi-not-steal': clip('gigi', 'not-steal', 2.625, 'In short, you shall not steal.'),"
        in rows
    )
    empty = manifest()
    empty["clips"] = []
    assert voice.table(empty)[2].endswith("= {};")


def test_the_table_keeps_its_rows_short_and_its_quotes_right() -> None:
    """A long line breaks into chunks of at most 100 characters, each a quoted string."""
    data = manifest()
    clip = data["clips"][0]
    clip["text"] = "That's why " + "the words of a long line go on " * 5 + "until the end."
    rows = voice.table(data)
    assert all(len(row) <= voice.TABLE_WIDTH for row in rows)
    head = next(i for i, row in enumerate(rows) if row.endswith(": clip("))
    parts = [row.strip().removesuffix(" +").removesuffix(",") for row in rows[head + 4 : -3]]
    # The chunk with the apostrophe is in double quotes, the others in single quotes.
    assert len(parts) > 1 and parts[0].startswith('"That') and parts[1].startswith("'")
    assert "".join(part[1:-1] for part in parts) == clip["text"]


def test_the_table_refuses_files_its_helper_cannot_name() -> None:
    """clip() names the Opus file and its MP3 by one name in the speaker's folder."""
    data = manifest()
    data["clips"][0]["outputs"].reverse()
    with pytest.raises(ValueError, match="the table writes"):
        voice.table(data)
    data = manifest()
    data["clips"][0]["outputs"][1]["path"] = "apps/web/public/assets/audio/voice/gigi/other.mp3"
    with pytest.raises(ValueError, match="the table writes"):
        voice.table(data)


def test_write_table_replaces_only_the_block_and_keeps_the_line_ends(tmp_path: Path) -> None:
    """The rows around the markers stay; CRLF stays CRLF; a second write changes nothing."""
    path = tmp_path / "voice.data.ts"
    before = ["import x;", "", voice.TABLE_START, "old", voice.TABLE_END, "", "export const y = 1;"]
    path.write_bytes("\r\n".join(before).encode("utf-8"))
    voice.write_table(manifest(), path)
    text = path.read_bytes().decode("utf-8")
    assert text.split("\r\n")[:2] == ["import x;", ""]
    assert text.endswith(f"{voice.TABLE_END}\r\n\r\nexport const y = 1;")
    assert "old" not in text and "\n" not in text.replace("\r\n", "")
    voice.write_table(manifest(), path)
    assert path.read_bytes().decode("utf-8") == text
    assert voice.table_in(path) == voice.table(manifest())


def test_a_table_without_its_markers_is_an_error(tmp_path: Path) -> None:
    """Both markers stand once, start first; otherwise nothing is written."""
    path = tmp_path / "voice.data.ts"
    path.write_text(f"{voice.TABLE_END}\n{voice.TABLE_START}\n", encoding="utf-8")
    with pytest.raises(ValueError, match="one"):
        voice.write_table(manifest(), path)
    assert path.read_text(encoding="utf-8") == f"{voice.TABLE_END}\n{voice.TABLE_START}\n"
