"""Offline tests for the music manifest: stream URLs, holds, copies, the game's data, credits."""

import copy
import hashlib
import json
import re

import pytest

from tools.assets import credits, music

GUID = "85fa09aa-6f64-5b5f-b941-053a897ce648"
PUBKEY = "7caa9d8d9776c505ba08df9376ba81e78aa2b1e4b381bdbc3a48b5678bbf985d"
FEED_AUDIO = (
    f"https://stream.wavlake.com/v1/feed-audio/{PUBKEY}/"
    "NDhhNDZjODMtMWNhOC00OTFmLWE1MjYtYTJlNmNiMjM2ZDEw/"
    "OGY3NzJiN2ItZjBmMy00YjJiLWI0NGUtYTIxYTdmODE1YzA2.mp3"
)
# The Path: its track id (the media URL's last segment) and its page, an naddr of kind 36787
# with that id as d tag. Its feed item guid (6d034fed-...) leads to Wavlake's not-found page.
PATH_TRACK = "8f772b7b-f0f3-4b2b-b44e-a21a7f815c06"
PATH_PAGE = (
    "https://wavlake.com/track/naddr1qvzqqqy0kvpzql92nkxewak9qkaq3hunw6agreu252c7fvuphk7r5j94v7"
    "9mlxzaqqjrse3hxuexydmz94nrqe3n956xyvnz943rgdr994snyvtpxanrsvf4vvcrvqmy5rj"
)
PATH_FEED = (
    "https://feeds.wavlake.com/v1/album/naddr1qqjrgwrpxsmxxwpn95ckxcfc956rjvtx94sn2v3k94snyef"
    "kvd3ryvekvscnqq3q0j4fmrvhwmzstwsgm7fhdw5pu7929v0ykwqmm0p6fz6k0zalnpwsxpqqqzz4k33t3j9"
)


def track() -> dict:
    """The committed theme entry, as a fresh copy."""
    return copy.deepcopy(music.load_music()[0])


def feed_track(asset: str = "the-path", on_air: bool = True) -> dict:
    """A catalogue track in the feeds' form: stream.wavlake.com behind OP3 without a scheme."""
    entry = {
        **track(),
        "asset": asset,
        "title": "The Path",
        "album": "The Path",
        "album_tracks": 1,
        "page_url": PATH_PAGE,
        "feed_url": PATH_FEED,
        "feed_guid": GUID,
        "media_url": FEED_AUDIO,
        "stream_url": f"{music.OP3_PREFIX}{GUID}/{FEED_AUDIO.removeprefix('https://')}",
        "source_lufs": -12.9,
        "on_air": on_air,
        "hold": "" if on_air else "Held until Felix decides.",
        "weeks": [1, 2, 3, 4, 5, 6] if on_air else [],
        "night": on_air,
        "screen": {
            "date": "2026-12-10",
            "verdict": "on-air" if on_air else "ask-felix",
            "themes": "Freedom as a habit kept together.",
            "by": "a test",
        },
        "outputs": [],
    }
    if on_air:
        entry["outputs"] = [
            {
                "path": f"apps/web/public/assets/audio/soundtrack/{asset}.ogg",
                "codec": "libopus",
                "bitrate_kbps": 64,
                "bytes": 2_000_000,
                "sha256": "0" * 64,
            }
        ]
    return entry


def test_committed_manifest_is_valid_and_pinned() -> None:
    """Theme first, both its copies pinned; on-air tracks have copies, held tracks none."""
    entries = music.load_music()
    assert music.validate_music(entries) == []
    theme = entries[0]
    assert theme["asset"] == music.THEME_ASSET and theme["on_air"] is True
    assert theme["title"] == "WEBFIVEFOURTHREETWOONE" and theme["artist"] == "Zazawowow"
    assert theme["stream_url"] in music.stream_urls(theme["feed_guid"], theme["media_url"])
    assert {out["codec"] for out in theme["outputs"]} == {"libopus", "libmp3lame"}
    for entry in entries:
        assert bool(entry["outputs"]) is entry["on_air"], entry["asset"]
        assert bool(entry["hold"]) is not entry["on_air"], entry["asset"]


def test_theme_sums_stay_as_pinned_on_2026_11_26() -> None:
    """Growing the catalogue never rebuilds the theme: its source and copies keep their sums."""
    theme = track()
    assert theme["source_sha256"].startswith("18e4657597454a9c")
    assert [out["sha256"][:16] for out in theme["outputs"]] == [
        "26cfa6c6cd72fa28",
        "3b26c2a96eae05cf",
    ]
    assert [out["bytes"] for out in theme["outputs"]] == [4293937, 4994900]


def test_stream_must_go_through_the_play_counter() -> None:
    """A stream URL without OP3, or for another file, would not count the play."""
    entry = track()
    entry["stream_url"] = entry["media_url"]
    assert any("OP3" in error for error in music.validate_music([entry]))
    entry = track()
    entry["stream_url"] = entry["stream_url"].replace(".mp3", "-other.mp3")
    assert music.validate_music([entry])


def test_op3_counts_for_the_album_feed() -> None:
    """pg= must be the album feed's guid; both OP3 forms of the media URL count."""
    entry = feed_track()
    assert music.validate_music([track(), entry]) == []
    with_scheme = {**entry, "stream_url": f"{music.OP3_PREFIX}{GUID}/{FEED_AUDIO}"}
    assert music.validate_music([track(), with_scheme]) == []
    other = "e992eb44-062e-5450-a122-f11aa36918ea"
    wrong_guid = {**entry, "stream_url": entry["stream_url"].replace(GUID, other)}
    assert any("feed guid" in error for error in music.validate_music([track(), wrong_guid]))
    not_a_guid = {**entry, "feed_guid": "WEBFIVE"}
    assert music.validate_music([track(), not_a_guid])


def test_consent_and_hosts_are_required() -> None:
    """The note records the artist's consent; pages, feeds and media stay on Wavlake's hosts."""
    entry = track()
    entry["license"] = "CC BY 4.0"
    assert any("consent" in error for error in music.validate_music([entry]))
    entry = track()
    entry["page_url"] = "https://example.invalid/track"
    assert any("page_url" in error for error in music.validate_music([entry]))
    entry = feed_track()
    entry["feed_url"] = "http://feeds.wavlake.com/v1/album/x"
    assert any("feed_url" in error for error in music.validate_music([track(), entry]))
    entry = feed_track()
    entry["media_url"] = FEED_AUDIO.replace("stream.wavlake.com", "stream.example.invalid")
    entry["stream_url"] = f"{music.OP3_PREFIX}{GUID}/{entry['media_url']}"
    assert any("media host" in error for error in music.validate_music([track(), entry]))


def test_urls_with_user_info_or_a_port_are_refused() -> None:
    """A host check that a user name or a port could slip past would not be a host check."""
    for key, value in (
        ("page_url", PATH_PAGE.replace("https://", "https://user@")),
        ("page_url", PATH_PAGE.replace("wavlake.com/", "wavlake.com:8443/", 1)),
        ("feed_url", PATH_FEED.replace("https://", "https://a:b@")),
    ):
        entry = {**feed_track(), key: value}
        assert any(key in error for error in music.validate_music([track(), entry])), value
    media = FEED_AUDIO.replace("stream.wavlake.com", "stream.wavlake.com:443")
    entry = {**feed_track(), "media_url": media, "stream_url": f"{music.OP3_PREFIX}{GUID}/{media}"}
    assert any("media host" in error for error in music.validate_music([track(), entry]))


def test_naddr_fields_need_a_valid_checksum() -> None:
    """The page naddr decodes to Wavlake's track kind, the owner and the track id."""
    fields = music.naddr_fields(PATH_PAGE.rsplit("/", 1)[1])
    assert fields == {"kind": music.TRACK_KIND, "pubkey": PUBKEY, "d": PATH_TRACK}
    naddr = PATH_PAGE.rsplit("/", 1)[1]
    broken = naddr[:-1] + ("q" if naddr[-1] != "q" else "p")
    assert music.naddr_fields(broken) is None
    assert music.naddr_fields("npub1" + naddr[6:]) is None
    feed = music.naddr_fields(PATH_FEED.rsplit("/", 1)[1])
    assert feed is not None and feed["kind"] == music.ALBUM_KIND


def test_page_and_feed_belong_to_the_media_track() -> None:
    """The page names the media's track (by id or naddr), the feed its album (naddr d tag)."""
    assert music.media_ids(FEED_AUDIO) == {
        "pubkey": PUBKEY,
        "album": "48a46c83-1ca8-491f-a526-a2e6cb236d10",
        "track": PATH_TRACK,
    }
    assert music.media_ids(track()["media_url"]) == {"track": track()["page_url"][-36:]}
    assert music.page_track(PATH_PAGE, PUBKEY) == PATH_TRACK
    assert music.page_track(PATH_PAGE, "0" * 64) is None
    assert music.page_track(f"https://wavlake.com/track/{PATH_TRACK}") == PATH_TRACK
    # The feed item guid is not the track id: Wavlake sends that page to not-found.
    guid_page = {**feed_track(), "page_url": "https://wavlake.com/track/" + GUID}
    assert any("page of the media's track" in e for e in music.validate_music([track(), guid_page]))
    other = music.load_music()[1]
    wrong_feed = {**feed_track(), "feed_url": other["feed_url"]}
    errors = music.validate_music([track(), wrong_feed])
    assert any("feed of the media's album" in error for error in errors)
    # The album's naddr (kind 34139) is no track page, even with the right d tag owner.
    album_naddr = PATH_FEED.rsplit("/", 1)[1]
    album_page = {**feed_track(), "page_url": f"https://wavlake.com/track/{album_naddr}"}
    assert music.validate_music([track(), album_page])


def test_tracks_of_one_release_agree_on_it() -> None:
    """Tracks with one feed guid share album, feed and size; a release has no more tracks."""
    entries = music.load_music()
    pair = [entry for entry in entries if entry["album"] == "The Antonym"]
    assert [entry["album_tracks"] for entry in pair] == [2, 2]
    assert sum(entry["album_tracks"] == 1 for entry in entries) == len(entries) - 2
    shrunk = [track(), {**feed_track(), "album_tracks": 0}]
    assert any("album_tracks" in error for error in music.validate_music(shrunk))
    twice = [track(), feed_track(), feed_track("the-path-again")]
    assert any("more tracks than" in error for error in music.validate_music(twice))
    renamed = [track(), feed_track(), {**feed_track("the-path-again"), "album": "Other"}]
    assert any("different albums" in error for error in music.validate_music(renamed))


def test_held_tracks_get_no_copy_and_need_a_reason() -> None:
    """A held track has a hold reason and no output; an on-air track has outputs and no hold."""
    held = feed_track("held-song", on_air=False)
    assert music.validate_music([track(), held]) == []
    with_copy = {**held, "outputs": feed_track("held-song")["outputs"]}
    assert any("held track gets no copy" in e for e in music.validate_music([track(), with_copy]))
    silent = {**held, "hold": " "}
    assert any("hold reason" in e for e in music.validate_music([track(), silent]))
    loud = {**feed_track(), "hold": "why not"}
    assert any("carries a hold" in e for e in music.validate_music([track(), loud]))
    unsure = {**feed_track(), "on_air": "yes"}
    assert any("true or false" in e for e in music.validate_music([track(), unsure]))


def screened(entry: dict, **screen: object) -> dict:
    """The entry with its screen changed."""
    return {**entry, "screen": {**entry["screen"], **screen}}


def test_an_on_air_track_needs_a_dated_on_air_screen() -> None:
    """On air only with a screen that has a real date, the verdict on-air, themes and a name."""
    assert music.validate_music([track(), feed_track()]) == []
    for verdict in ("ask-felix", "hold", "maybe"):
        errors = music.validate_music([track(), screened(feed_track(), verdict=verdict)])
        assert any("verdict on-air" in e for e in errors), verdict
    for date in ("10.12.2026", "2026-13-01", "", None):
        errors = music.validate_music([track(), screened(feed_track(), date=date)])
        assert any("screen date" in e for e in errors), date
    for key in ("themes", "by"):
        errors = music.validate_music([track(), screened(feed_track(), **{key: " "})])
        assert any(f"screen {key}" in e for e in errors), key
    unscreened = {**feed_track(), "screen": {"date": "2026-12-10", "verdict": "on-air"}}
    assert any("screen without keys" in e for e in music.validate_music([track(), unscreened]))
    bare = feed_track()
    del bare["screen"]
    assert any("missing keys" in e for e in music.validate_music([track(), bare]))


def test_a_held_track_needs_a_hold_or_ask_felix_screen_and_a_reason() -> None:
    """Held only with the verdict hold or ask-felix and a hold reason; never screened on-air."""
    held = feed_track("held-song", on_air=False)
    for verdict in ("hold", "ask-felix"):
        assert music.validate_music([track(), screened(held, verdict=verdict)]) == [], verdict
    for verdict in ("on-air", "maybe", None):
        errors = music.validate_music([track(), screened(held, verdict=verdict)])
        assert any("hold or ask-felix" in e for e in errors), verdict
    errors = music.validate_music([track(), screened({**held, "hold": ""}, verdict="hold")])
    assert any("hold reason" in e for e in errors)


def test_weeks_and_night_place_on_air_tracks_only() -> None:
    """An on-air track plays in some weeks; a held one in none, never at night; theme in all."""
    assert music.validate_music([track(), {**feed_track(), "weeks": [1], "night": False}]) == []
    for weeks in ([], [0], [7], [2, 1], [1, 1], ["1"], [True], "1", None):
        errors = music.validate_music([track(), {**feed_track(), "weeks": weeks}])
        assert any("weeks" in e or "at least one week" in e for e in errors), weeks
    assert any("night" in e for e in music.validate_music([track(), {**feed_track(), "night": 1}]))
    held = feed_track("held-song", on_air=False)
    for change in ({"weeks": [1]}, {"night": True}):
        errors = music.validate_music([track(), {**held, **change}])
        assert any("no weeks and no night" in e for e in errors), change
    for change in ({"weeks": [1, 2, 3]}, {"night": False}):
        errors = music.validate_music([{**track(), **change}])
        assert any("every week, day and night" in e for e in errors), change


def test_committed_screens_and_slots_follow_the_radio_plan_of_2026_12_10() -> None:
    """17 tracks on air and 11 held (Caveat Emptor too); per week the lore's day and night sets."""
    entries = music.load_music()
    on_air = [entry for entry in entries if entry["on_air"]]
    held = [entry for entry in entries if not entry["on_air"]]
    assert (len(on_air), len(held)) == (17, 11)
    held_by = {entry["asset"]: entry["screen"]["verdict"] for entry in held}
    assert held_by["caveat-emptor"] == "ask-felix"
    assert held_by["fuck-the-fucking-fuckers-inspired-by-chiefmonkey"] == "hold"
    assert sorted(held_by.values()).count("ask-felix") == 10
    # SOUNDTRACK-LORE.md §5.2: tracks by day and by night in each week, the theme included.
    day = [sum(week in entry["weeks"] for entry in on_air) for week in music.WEEKS]
    night = [sum(week in e["weeks"] and e["night"] for e in on_air) for week in music.WEEKS]
    assert day == [11, 11, 9, 12, 8, 17]
    assert night == [5, 7, 5, 7, 6, 9]
    week1 = {entry["asset"] for entry in on_air if 1 in entry["weeks"]}
    assert week1 == {
        "webfivefourthreetwoone",
        "neo-morality",
        "hootcoiner",
        "architects-of-tomorrow",
        "stacks-or-shackles",
        "its-the-only-way-through",
        "smri",
        "max-says-build",
        "chaos-reigns",
        "the-path",
        "proof-of-fear",
    }
    assert {entry["asset"] for entry in on_air if 1 in entry["weeks"] and entry["night"]} == {
        "webfivefourthreetwoone",
        "neo-morality",
        "smri",
        "the-path",
        "proof-of-fear",
    }


def test_theme_first_unique_ids_and_the_budget() -> None:
    """The theme opens the manifest; ids are unique slugs; all copies fit the budget."""
    assert any("comes first" in e for e in music.validate_music([feed_track(), track()]))
    twice = [track(), feed_track(), feed_track()]
    assert any("duplicate asset" in e for e in music.validate_music(twice))
    assert any("bad asset id" in e for e in music.validate_music([track(), feed_track("The Path")]))
    big = feed_track()
    big["outputs"][0]["bytes"] = music.BUDGET_BYTES
    assert any("budget" in error for error in music.validate_music([track(), big]))


def test_outputs_stay_in_the_audio_folder_with_matching_codec() -> None:
    """Copies land in a copy folder, an .ogg is Opus, a duplicate path is an error."""
    entry = track()
    entry["outputs"][0]["path"] = "apps/web/public/theme.ogg"
    assert any("bad output path" in error for error in music.validate_music([entry]))
    # Another tool's folder is no copy folder: the stray check would never see the copy.
    entry["outputs"][0]["path"] = f"{music.MUSIC_PREFIX}voice/theme.ogg"
    assert any("bad output path" in error for error in music.validate_music([entry]))
    entry["outputs"][0]["path"] = f"{music.COPY_DIRS[1]}/sub/theme.ogg"
    assert any("bad output path" in error for error in music.validate_music([entry]))
    entry = track()
    entry["outputs"][0]["codec"] = "libmp3lame"
    assert any("does not fit" in error for error in music.validate_music([entry]))
    entry = track()
    entry["outputs"][1] = dict(entry["outputs"][0])
    assert any("duplicate" in error for error in music.validate_music([entry]))


def test_unpinned_outputs_pass_only_before_pinning() -> None:
    """A fresh entry may lack sizes, sums and its loudness while --pin builds it, never after."""
    entry = feed_track()
    entry["source_lufs"] = None
    for out in entry["outputs"]:
        out["bytes"], out["sha256"] = 0, ""
    assert music.validate_music([track(), entry], pinned=False) == []
    errors = music.validate_music([track(), entry])
    assert any("not pinned" in error for error in errors)
    assert any("source_lufs" in error for error in errors)


def test_only_missing_or_changed_copies_are_built(tmp_path) -> None:
    """A copy that matches its pin is kept (the theme stays byte-identical), others are built."""
    data = b"opus"
    entry = feed_track()
    out = entry["outputs"][0]
    out["bytes"], out["sha256"] = len(data), hashlib.sha256(data).hexdigest()
    assert music.needs_build(entry, tmp_path)
    target = tmp_path / out["path"]
    target.parent.mkdir(parents=True)
    target.write_bytes(data)
    assert not music.needs_build(entry, tmp_path)
    assert music.needs_build({**entry, "source_lufs": None}, tmp_path)
    target.write_bytes(b"changed")
    assert music.needs_build(entry, tmp_path)
    held = feed_track("held-song", on_air=False)
    assert not music.needs_build(held, tmp_path)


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
    expected = [f"missing or changed: {out['path']}" for e in entries for out in e["outputs"]]
    assert music.check(entries, tmp_path) == expected


def in_place(entries: list[dict], root) -> None:
    """Pin every copy of the entries to a few bytes of its own and write it below root."""
    for entry in entries:
        for out in entry["outputs"]:
            data = out["path"].encode()
            out["bytes"], out["sha256"] = len(data), hashlib.sha256(data).hexdigest()
            target = root / out["path"]
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)


def test_a_file_no_on_air_track_names_fails_the_check_and_prune_removes_it(
    tmp_path, monkeypatch
) -> None:
    """A held track's old copy in the hosted folders fails the check; --prune removes only it."""
    on_air, held = feed_track(), feed_track("held-song", on_air=False)
    on_air["album_tracks"] = held["album_tracks"] = 2
    entries = [track(), on_air, held]
    in_place(entries, tmp_path)
    assert music.check(entries, tmp_path) == []
    soundtrack = tmp_path / music.COPY_DIRS[1]
    (soundtrack / "held-song.ogg").write_bytes(b"built before the hold")
    (soundtrack / ".the-path.part.ogg").write_bytes(b"a broken build")
    (soundtrack / "old").mkdir()
    (soundtrack / "old" / "held-song.ogg").write_bytes(b"moved aside")
    voice = tmp_path / music.MUSIC_PREFIX / "voice" / "clip.ogg"
    voice.parent.mkdir(parents=True)
    voice.write_bytes(b"another tool's file")
    strays = [
        f"{music.COPY_DIRS[1]}/.the-path.part.ogg",
        f"{music.COPY_DIRS[1]}/held-song.ogg",
        f"{music.COPY_DIRS[1]}/old/held-song.ogg",
    ]
    assert music.strays(entries, tmp_path) == strays
    assert music.check(entries, tmp_path) == [
        f"no on-air track names it (--prune): {name}" for name in strays
    ]
    # The command line: --check fails, --prune removes the three, then --check passes.
    monkeypatch.setattr(music, "load_music", lambda: entries)
    monkeypatch.setattr(music, "data_current", lambda _entries: True)
    assert music.main(["--check", "--root", str(tmp_path)]) == 1
    assert music.main(["--prune", "--root", str(tmp_path)]) == 0
    assert music.strays(entries, tmp_path) == []
    assert music.check(entries, tmp_path) == []
    assert music.main(["--check", "--root", str(tmp_path)]) == 0
    # The pinned copies and the other tool's folder stay untouched.
    assert all((tmp_path / out["path"]).is_file() for e in entries for out in e["outputs"])
    assert voice.is_file()
    with pytest.raises(SystemExit):
        music.main(["--check", "--prune", "--root", str(tmp_path)])


def test_a_build_that_still_holds_a_held_copy_fails_the_check_and_is_never_pruned(
    tmp_path, monkeypatch
) -> None:
    """Vite copies public/ into apps/web/dist: a build made before a hold still holds the copy.

    --check fails on it; --prune leaves the build alone (build the app again or delete it), and
    the build's other files belong to other tools.
    """
    on_air, held = feed_track(), feed_track("held-song", on_air=False)
    on_air["album_tracks"] = held["album_tracks"] = 2
    entries = [track(), on_air, held]
    in_place(entries, tmp_path)
    assert music.DIST_DIR == "apps/web/dist"
    assert music.BUILD_COPY_DIRS == ("assets/audio/theme", "assets/audio/soundtrack")
    dist = tmp_path / music.DIST_DIR
    # The build as Vite writes it: the copies from public/, the app's chunks, the voice clips.
    built = [
        dist / out["path"].removeprefix(music.PUBLIC_PREFIX)
        for entry in entries
        for out in entry["outputs"]
    ]
    built += [dist / "_app" / "index-abc123.js", dist / "assets" / "audio" / "voice" / "clip.ogg"]
    for path in built:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"built")
    assert music.check(entries, tmp_path) == []
    stale = dist / music.BUILD_COPY_DIRS[1] / "held-song.ogg"
    stale.write_bytes(b"built before the hold")
    name = f"{music.DIST_DIR}/{music.BUILD_COPY_DIRS[1]}/held-song.ogg"
    assert music.strays(entries, tmp_path) == []
    assert music.strays(entries, tmp_path, dist) == [f"{music.BUILD_COPY_DIRS[1]}/held-song.ogg"]
    assert music.check(entries, tmp_path) == [
        f"no on-air track names it (build the app again or delete apps/web/dist): {name}"
    ]
    monkeypatch.setattr(music, "load_music", lambda: entries)
    monkeypatch.setattr(music, "data_current", lambda _entries: True)
    assert music.main(["--check", "--root", str(tmp_path)]) == 1
    assert music.main(["--prune", "--root", str(tmp_path)]) == 0
    assert stale.is_file()
    assert music.main(["--check", "--root", str(tmp_path)]) == 1
    # The app built again: Vite empties dist/ and copies public/, which holds no held copy.
    stale.unlink()
    assert music.main(["--check", "--root", str(tmp_path)]) == 0
    assert all(path.is_file() for path in built)


def test_dist_checks_a_review_build_anywhere_on_the_disk(tmp_path, monkeypatch) -> None:
    """--dist reaches a build outside the checkout: its held copies fail the check, as at home.

    A review build of 2026-12-10 carried nine held tracks' copies where --check could not see
    them. A named build must hold an index.html, so a typo never passes as a clean build, and
    --dist goes only with --check or the plain run: no mode changes a build.
    """
    on_air, held = feed_track(), feed_track("held-song", on_air=False)
    on_air["album_tracks"] = held["album_tracks"] = 2
    entries = [track(), on_air, held]
    root = tmp_path / "checkout"
    in_place(entries, root)
    review = tmp_path / "review" / "dist"
    for path in (review / "index.html", review / music.BUILD_COPY_DIRS[1] / "the-path.ogg"):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"built")
    stale = review / music.BUILD_COPY_DIRS[1] / "held-song.ogg"
    stale.write_bytes(b"built before the hold")
    label = review.resolve().as_posix()
    expected = [
        f"no on-air track names it (build the app again or delete {label}): "
        f"{label}/{music.BUILD_COPY_DIRS[1]}/held-song.ogg"
    ]
    assert music.check(entries, root) == []
    assert music.check(entries, root, [review, review / ".." / "dist"]) == expected
    not_a_build = (tmp_path / "review").resolve().as_posix()
    assert music.check(entries, root, [tmp_path / "review"]) == [
        f"not a production build, no index.html (--dist): {not_a_build}"
    ]
    assert music.check(entries, root, [root / music.DIST_DIR]) == [
        "not a production build, no index.html (--dist): apps/web/dist"
    ]
    # One segment short of the build: the source folder's index.html is Vite's entry.
    source = root / "apps" / "web"
    source.mkdir(parents=True, exist_ok=True)
    (source / "index.html").write_text("<!doctype html>")
    (source / "vite.config.ts").write_text("export default {}")
    assert music.check(entries, root, [source]) == [
        "not a production build, the app's sources (--dist): apps/web"
    ]
    monkeypatch.setattr(music, "load_music", lambda: entries)
    monkeypatch.setattr(music, "data_current", lambda _entries: True)
    named = ["--root", str(root), "--dist", str(review)]
    assert music.main(["--check", "--root", str(root)]) == 0
    assert music.main(["--check", *named]) == 1
    # Should the guard regress, the modes write here, never to the real manifest or data.
    monkeypatch.setattr(music, "MANIFEST", tmp_path / "music.json")
    monkeypatch.setattr(music, "write_data", lambda built: None)
    for mode in ("--prune", "--pin", "--data"):
        with pytest.raises(SystemExit) as excinfo:
            music.main([mode, *named])
        assert excinfo.value.code == 2
    assert stale.is_file()
    stale.unlink()
    assert music.main(["--check", *named]) == 0


def test_a_held_track_loses_its_copy_when_pinned(tmp_path, monkeypatch) -> None:
    """--pin removes the copy of a track that went on hold, next to writing pins and data."""
    entries = [track(), feed_track()]
    in_place(entries, tmp_path)
    held = {**feed_track(), "on_air": False, "hold": "Held until Felix decides.", "outputs": []}
    held.update(weeks=[], night=False, screen={**held["screen"], "verdict": "ask-felix"})
    written: list[str] = []
    monkeypatch.setattr(music, "load_music", lambda: [entries[0], held])
    monkeypatch.setattr(music, "write_data", lambda built: written.append("data"))
    monkeypatch.setattr(music, "MANIFEST", tmp_path / "music.json")
    assert music.main(["--pin", "--root", str(tmp_path)]) == 0
    assert written == ["data"]
    assert not (tmp_path / feed_track()["outputs"][0]["path"]).exists()
    assert all((tmp_path / out["path"]).is_file() for out in entries[0]["outputs"])


def test_game_data_holds_only_on_air_tracks() -> None:
    """The soundtrack data drops held tracks and source details, and trims the stream."""
    held = feed_track("michael-michael-saylor", on_air=False)
    held["title"] = "Michael Michael Saylor"
    night_off = {**feed_track(), "weeks": [1, 4], "night": False}
    tracks = music.soundtrack([track(), night_off, held])
    assert [item["id"] for item in tracks] == [music.THEME_ASSET, "the-path"]
    theme, path = tracks
    assert theme["streamGainDb"] == -2.6
    assert path["streamGainDb"] == -3.1
    # The radio's slot goes along; the screen stays in the manifest.
    assert (theme["weeks"], theme["night"]) == ([1, 2, 3, 4, 5, 6], True)
    assert (path["weeks"], path["night"]) == ([1, 4], False)
    assert "screen" not in path and "    weeks: [1, 4]," in music.render_soundtrack(
        [track(), night_off]
    )
    assert path["fallback"] == [
        {"path": "assets/audio/soundtrack/the-path.ogg", "type": "audio/ogg; codecs=opus"}
    ]
    assert theme["fallback"][1]["type"] == "audio/mpeg"
    text = music.render_soundtrack([track(), feed_track(), held])
    assert "Saylor" not in text and "michael" not in text
    assert all(len(line) <= music.DATA_WIDTH for line in text.splitlines())
    assert "'https://op3.dev/e,pg=85fa09aa-6f64-5b5f-b941-053a897ce648/" in text


def test_long_urls_and_apostrophes_render_as_typescript() -> None:
    """A long stream URL is cut after slashes and joins back; an apostrophe gets double quotes."""
    entry = feed_track("its-the-only-way-through")
    entry["title"] = "It's the only way through"
    text = music.render_soundtrack([track(), entry])
    assert 'title: "It\'s the only way through",' in text
    lines = text.splitlines()
    start = lines.index("    streamUrl:", lines.index("    id: 'its-the-only-way-through',"))
    pieces = []
    for line in lines[start + 1 :]:
        pieces.append(line.strip().removesuffix(" +").removesuffix(",").strip("'"))
        if line.endswith(","):
            break
    assert "".join(pieces) == entry["stream_url"]


def test_an_naddr_page_is_cut_inside_the_line_width() -> None:
    """An naddr has no slash to cut after: it fills its piece and goes on in the next one."""
    text = music.render_soundtrack([track(), feed_track()])
    assert all(len(line) <= music.DATA_WIDTH for line in text.splitlines())
    lines = text.splitlines()
    start = lines.index("    pageUrl:", lines.index("    id: 'the-path',"))
    pieces = []
    for line in lines[start + 1 :]:
        pieces.append(line.strip().removesuffix(" +").removesuffix(",").strip("'"))
        if line.endswith(","):
            break
    assert "".join(pieces) == PATH_PAGE


def test_long_copy_paths_stay_inside_the_line_width() -> None:
    """A copy object too long for one line is written over several lines."""
    entry = feed_track("winning-is-invisible-shadrap")
    text = music.render_soundtrack([track(), entry])
    assert all(len(line) <= music.DATA_WIDTH for line in text.splitlines())
    assert "        path: 'assets/audio/soundtrack/winning-is-invisible-shadrap.ogg'," in text


def test_committed_game_data_is_current() -> None:
    """apps/web/src/audio/soundtrack.data.ts is what the manifest renders (run --data)."""
    assert music.data_current(music.load_music())


def test_music_credit_names_track_artist_and_wavlake() -> None:
    """Credits show the theme by Zazawowow with a link to listen and support on Wavlake."""
    [entry] = credits.music_entries([track()])
    assert entry["kind"] == "music"
    assert entry["title"] == "WEBFIVEFOURTHREETWOONE" and entry["author"] == "Zazawowow"
    assert entry["support_url"].startswith("https://wavlake.com/track/")
    assert entry["support_label"] == "Listen and support on Wavlake"
    assert "consent" in entry["changes"] and "WEBFIVE" in entry["changes"]


def test_credits_skip_held_tracks_and_name_the_copy_formats() -> None:
    """A held track gets no credit; a radio track's copy is Opus only, the theme's has MP3 too."""
    held = feed_track("held-song", on_air=False)
    theme, radio = credits.music_entries([track(), feed_track(), held])
    assert "Opus with an MP3 fallback." in theme["changes"]
    assert radio["changes"].endswith("Opus.") and "MP3" not in radio["changes"]
    assert radio["used_as"] == credits.RADIO_USE and radio["album"] == "The Path"
    assert radio["support_url"] == radio["source"] == feed_track()["page_url"]
    # The release's number of tracks goes along: the credits call a one-track release a single.
    assert radio["album_tracks"] == 1 and theme["album_tracks"] == 1


def test_committed_credits_hold_every_on_air_track_and_no_held_one() -> None:
    """credits.json credits exactly the on-air tracks, in the manifest's order."""
    entries = music.load_music()
    committed = json.loads(credits.OUTPUT.read_text(encoding="utf-8"))
    titles = [asset["title"] for asset in committed["assets"] if asset["kind"] == "music"]
    assert titles == [entry["title"] for entry in entries if entry["on_air"]]
    text = credits.OUTPUT.read_text(encoding="utf-8")
    # A held title in whole words, and only in the music credits: other credits use plain words
    # and numbers ("EP" sits inside "3DEP", a terrain source; "110" counts a model's triangles).
    music_text = json.dumps(
        [asset for asset in committed["assets"] if asset["kind"] == "music"], ensure_ascii=False
    )
    names = {asset.get(key) for asset in committed["assets"] for key in ("title", "album")}
    for entry in entries:
        if not entry["on_air"]:
            title = re.compile(rf"(?<!\w){re.escape(entry['title'])}(?!\w)")
            assert not title.search(music_text), entry["title"]
            assert entry["title"] not in names, entry["title"]
            assert entry["page_url"] not in text, entry["asset"]


def test_committed_credits_list_the_theme_first() -> None:
    """The committed credits.json opens its assets with the theme."""
    committed = json.loads(credits.OUTPUT.read_text(encoding="utf-8"))
    first = committed["assets"][0]
    assert first["kind"] == "music" and first["author"] == "Zazawowow"
    assert first["title"] == "WEBFIVEFOURTHREETWOONE"
