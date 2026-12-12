"""Offline tests for the credits document: used assets only, licences, stable output."""

import json
import re

import pytest

from tools.assets import art2d, catalog, credits, fetch, sketchfab


def sketchfab_record(
    name: str, license_url: str = "http://creativecommons.org/licenses/by/4.0/"
) -> dict:
    """Build a Sketchfab credit record as the download step stores it."""
    return {
        "name": name,
        "title": f"Title {name}",
        "author": f"Author {name}",
        "author_url": f"https://sketchfab.com/{name}",
        "license": "CC Attribution",
        "license_url": license_url,
        "source": f"https://sketchfab.com/3d-models/{name}",
    }


def texture_entry(asset: str, name: str, source: str = "polyhaven") -> dict:
    """Build a fetch manifest entry for one texture file."""
    return {
        "asset": asset,
        "kind": "texture",
        "source": source,
        "page_url": f"https://example.invalid/{asset}",
        "license": "CC0-1.0",
        "path": f"apps/web/public/assets/textures/{name}/diff.jpg",
    }


USED = [sketchfab_record(name) for name in credits.USED_SKETCHFAB]


def test_asset_title_reads_both_naming_schemes() -> None:
    """Poly Haven ids use underscores, ambientCG ids glue the number to the name."""
    assert credits.asset_title("dark_rock_02") == "Dark Rock 02"
    assert credits.asset_title("Grass004") == "Grass 004"
    assert credits.asset_title("Ground095A") == "Ground 095A"


def test_only_used_models_are_credited() -> None:
    """A downloaded but unused model does not appear; every used one does, as CC BY 4.0."""
    entries = credits.sketchfab_entries([*USED, sketchfab_record("banana_a")])
    assert len(entries) == len(credits.USED_SKETCHFAB)
    assert all(entry["license"] == "CC BY 4.0" for entry in entries)
    assert all(entry["license_url"] == credits.CC_BY_URL for entry in entries)
    assert "Title banana_a" not in {entry["title"] for entry in entries}
    assert all(entry["changes"] and entry["author"] and entry["source"] for entry in entries)


def test_missing_or_wrongly_licensed_model_is_an_error() -> None:
    """A used model without a record, or under another licence, must not pass silently."""
    with pytest.raises(KeyError):
        credits.sketchfab_entries(USED[1:])
    other = sketchfab_record("sailboat", "http://creativecommons.org/licenses/by-nc/4.0/")
    with pytest.raises(ValueError, match="sailboat"):
        credits.sketchfab_entries([*[r for r in USED if r["name"] != "sailboat"], other])


def test_cc0_entries_group_files_and_skip_unused_sets() -> None:
    """Three files of one asset are one credit; the unused foam set is left out."""
    manifest = [
        texture_entry("dark_rock_02", "basalt_rock"),
        texture_entry("dark_rock_02", "basalt_rock"),
        texture_entry("Foam003", "foam", "ambientcg"),
        texture_entry("Grass004", "grass_lawn", "ambientcg"),
    ]
    entries = credits.cc0_entries(manifest)
    assert [entry["title"] for entry in entries] == ["Dark Rock 02", "Grass 004"]
    assert entries[1]["author"] == "ambientCG"
    assert entries[1]["changes"].startswith(credits.PACKED_CHANGES)


def test_document_lists_map_data_first() -> None:
    """OpenStreetMap and the height source are part of the credits."""
    document = credits.build_credits([texture_entry("dark_rock_02", "basalt_rock")], USED)
    assert document["data"][0]["attribution"] == "© OpenStreetMap contributors"
    assert "Terrain" in document["data"][1]["title"]
    assert json.loads(credits.render(document)) == document


def test_committed_credits_cover_the_fetch_manifest() -> None:
    """The committed file credits every used CC0 asset of the fetch manifest."""
    committed = json.loads(credits.OUTPUT.read_text(encoding="utf-8"))
    titles = {entry["title"] for entry in committed["assets"]}
    for entry in credits.cc0_entries(fetch.load_manifest()):
        assert entry["title"] in titles
    by_cc = [entry for entry in committed["assets"] if entry["license"] == "CC BY 4.0"]
    assert len(by_cc) == len(credits.USED_SKETCHFAB)


def test_cc0_authors_and_uses_are_named() -> None:
    """Poly Haven credits name the people; texture credits say what the set is used for."""
    entries = credits.cc0_entries([texture_entry("dark_rock_02", "basalt_rock")])
    assert entries[0]["author"] == "Amal Kumar (Poly Haven)"
    assert entries[0]["used_as"] == credits.TEXTURE_USES["basalt_rock"]
    assert all(asset in catalog.POLYHAVEN_AUTHORS for asset in catalog.POLYHAVEN_TEXTURES)
    assert all(asset in catalog.POLYHAVEN_AUTHORS for asset in catalog.POLYHAVEN_MODELS)
    assert set(catalog.POLYHAVEN_TEXTURES.values()) <= set(credits.TEXTURE_USES)


def test_data_sources_link_their_licence() -> None:
    """The map data credits carry a clickable licence link, ODbL for OpenStreetMap."""
    document = credits.build_credits([], USED)
    assert document["data"][0]["license_url"] == "https://opendatacommons.org/licenses/odbl/1-0/"
    assert all(entry["license_url"].startswith("https://") for entry in document["data"])


def test_bundled_models_name_scooter_source_and_the_host() -> None:
    """Scooter: Meshy community, CC0, open points named; Pablo is the dressed MakeHuman host."""
    scooter, figures, host = credits.BUNDLED
    assert scooter["license"] == "CC0 1.0" and "Alex" in scooter["author"]
    assert "to be added by Felix" in scooter["changes"]
    assert "without the brand reference" in scooter["changes"]
    # The Builder file no longer stands in for him (F23): he ships as models/story/pablo.glb.
    assert "Pablo" not in figures["used_as"] + figures["changes"]
    assert "models/story/pablo.glb" in host["title"] and "Pablo" in host["used_as"]
    assert "no likeness" in host["used_as"]
    assert host["license"] == "CC0 1.0" and host["license_url"] == credits.CC0_URL
    assert "MakeHuman" in host["author"] and "Quaternius" in host["author"]
    assert host["source"].startswith("https://static.makehumancommunity.org/")
    assert "tools/assets/pablo_host.py" in host["changes"]
    committed = json.loads(credits.OUTPUT.read_text(encoding="utf-8"))
    assert figures in committed["assets"] and host in committed["assets"]


def test_seal_stone_names_its_source_without_affiliate_link() -> None:
    """The seal stone is drawn in code; the credits link 600.wtf as the object's source."""
    (stone,) = credits.DRAWN_AFTER
    assert stone["source"] == "https://www.600.wtf"
    assert "600 000 000 000" in stone["title"]
    assert "?" not in stone["source"]
    # Gigi has no part in the intro since arrival v3: the stone stands by the airport sign.
    assert "Gigi" not in stone["used_as"] and "the intro's airport sign" in stone["used_as"]
    committed = json.loads(credits.OUTPUT.read_text(encoding="utf-8"))
    assert stone in committed["assets"]


QUOTES_TS = fetch.ROOT / "apps/web/src/cinematic/script/quotes.ts"
FILLED_QUOTE = re.compile(
    r"status: 'filled',[\s\S]*?author: (['\"])(.+?)\1,[\s\S]*?sourceUrl: '(.+?)'"
)


def test_every_quoted_author_of_the_intro_is_credited() -> None:
    """Each author of a filled quote slot is credited once, with the slot's own source (F06)."""
    filled = {(match[1], match[2]) for match in FILLED_QUOTE.findall(QUOTES_TS.read_text("utf-8"))}
    assert filled == {
        ("Michael Ende", "https://de.wikiquote.org/wiki/Michael_Ende"),
        ("Eric Hughes", "https://www.activism.net/cypherpunk/manifesto.html"),
    }
    assert {(entry["author"], entry["source"]) for entry in credits.QUOTED} == filled
    titles = {entry["author"]: entry["title"] for entry in credits.QUOTED}
    assert titles == {
        "Eric Hughes": "A Cypherpunk's Manifesto (1993)",
        "Michael Ende": "Momo (1973)",
    }
    momo = next(entry for entry in credits.QUOTED if entry["author"] == "Michael Ende")
    assert "own translation" in momo["license"] and "own English translation" in momo["changes"]
    committed = json.loads(credits.OUTPUT.read_text(encoding="utf-8"))
    for entry in credits.QUOTED:
        # Texts share the kick-off's group in the credits; the entries quote no words themselves.
        assert entry["kind"] == "text" and "with credit" in entry["license"]
        assert entry in committed["assets"]
    # The kick-off's group stays whole: its Riga entry is still there.
    assert all(entry in committed["assets"] for entry in credits.TEXTS)


def test_every_bundled_recording_is_credited_with_its_voice_licence() -> None:
    """Each sound file in the web source has a credit; the pitch names its voice's licence (F09)."""
    bundled = sorted(path.name for path in (fetch.ROOT / "apps/web/src").rglob("*.ogg"))
    assert bundled, "no recording found below apps/web/src"
    for name in bundled:
        assert [entry for entry in credits.RECORDINGS if f"/{name})" in entry["title"]], name
    (pitch,) = credits.RECORDINGS
    assert "wepeace-pitch.ogg" in pitch["title"]
    assert "Piper" in pitch["author"] and "ru_RU-denis-medium" in pitch["author"]
    # The voice model's own terms: its repository's MIT, the model card's CC0 dataset and base.
    assert pitch["license"].startswith("Voice model MIT (rhasspy/piper-voices)")
    assert "dataset and its rdh base model CC0" in pitch["license"]
    voices = "https://huggingface.co/rhasspy/piper-voices/tree/main/"
    assert pitch["source"] == voices + "ru/ru_RU/denis/medium"
    # The engine and the model file checked against the published one; the render's Piper was
    # not logged, and the entry says so instead of guessing.
    assert "https://github.com/OHF-voice/piper1-gpl" in pitch["changes"]
    assert "byte-equal" in pitch["changes"] and "879bc365" in pitch["changes"]
    assert "records 1.5.0" in pitch["changes"] and "was not logged" in pitch["changes"]
    assert "apps/web/tests/fixtures/pitch-captions.tsv" in pitch["changes"]
    committed = json.loads(credits.OUTPUT.read_text(encoding="utf-8"))
    assert pitch in committed["assets"]


def test_kickoff_texts_are_credited_share_alike() -> None:
    """The Riga talk Gigi's kick-off cuts is credited, text and voice clips CC BY-SA 4.0."""
    sources = [entry["source"] for entry in credits.TEXTS]
    assert sources == ["https://dergigi.com/2022/09/10/cryptography-is-not-enough/"]
    committed = json.loads(credits.OUTPUT.read_text(encoding="utf-8"))
    for entry in credits.TEXTS:
        assert entry["kind"] == "text" and entry["author"] == "Gigi"
        assert entry["license"] == "CC BY-SA 4.0"
        assert entry["license_url"] == "https://creativecommons.org/licenses/by-sa/4.0/"
        assert "voice clips cut from his reading" in entry["used_as"]
        assert "clips are an adaptation under CC BY-SA 4.0" in entry["changes"]
        assert "the talk's text is shared under CC BY-SA 4.0" in entry["changes"]
        assert entry in committed["assets"]


def test_committed_sketchfab_records_cover_used_models() -> None:
    """The committed record list has an entry with a CC BY 4.0 link for every used model."""
    records = sketchfab.load_records()
    assert {record["name"] for record in records} == set(credits.USED_SKETCHFAB)
    assert credits.sketchfab_entries(records)


def test_polypizza_models_credit_author_model_and_pack() -> None:
    """Poly Pizza figures and cars name Quaternius, the model, the pack and our set."""
    item = catalog.POLYPIZZA_MODELS["crowd_tee_m"]
    entry = {
        "asset": "crowd_tee_m",
        "kind": "model",
        "source": "polypizza",
        "page_url": "https://poly.pizza/m/" + str(item["id"]),
        "url": str(item["url"]),
        "license": "CC0-1.0",
        "path": f"assets-incoming/polypizza/{item['id']}/model.glb",
        "bytes": int(item["bytes"]),
        "sha256": str(item["sha256"]),
    }
    [credit] = credits.cc0_entries([entry])
    assert credit["author"] == "Quaternius (Poly Pizza)"
    assert credit["title"] == "Casual Character (Ultimate Modular Men Pack, tee_m)"
    assert credit["source"] == "https://poly.pizza/m/kZ3DmIoGip"
    taxi = credits.cc0_entries([{**entry, "asset": "vehicles_taxi"}])[0]
    assert taxi["title"] == "Taxi (Cars Pack, taxi)" and "Taxis" in taxi["used_as"]


def test_every_catalog_model_is_credited() -> None:
    """Each Poly Haven and Poly Pizza model of the catalog has a note on what the game does."""
    assert set(catalog.POLYHAVEN_MODELS) <= set(credits.MODEL_NOTES)
    assert set(catalog.POLYPIZZA_MODELS) <= set(credits.MODEL_NOTES)
    assert all(item["author"] for item in catalog.POLYPIZZA_MODELS.values())
    titles = [entry["title"] for entry in credits.MANUAL_CC0]
    assert len(titles) == len(set(titles))


def icon_manifest() -> dict:
    """Build a small icon manifest: two libraries, three icons and a favicon."""
    library = {
        "author": "Someone",
        "author_url": "https://example.invalid/someone",
        "license": "MIT",
        "license_url": "https://example.invalid/LICENSE",
        "source": "https://example.invalid",
        "used_as": "Interface icons",
        "version": "1.0.0",
    }
    return {
        "libraries": {
            "ui": {**library, "title": "Ui Icons", "notice": "Parts derive from Feather."},
            "tech": {**library, "title": "Tech Icons", "license": "ISC"},
        },
        "icons": {
            "menu": {"lib": "ui", "src": "menu"},
            "close": {"lib": "ui", "src": "x"},
            "radio": {"lib": "tech", "src": "radio-duotone"},
        },
        "favicon": {"lib": "ui", "src": "sailboat"},
    }


def test_icon_libraries_are_credited_with_their_icons() -> None:
    """Each icon library is one credit: version, licence, the icons taken, its notice."""
    ui, tech = credits.icon_entries(icon_manifest())
    assert ui["kind"] == "icons" and ui["title"] == "Ui Icons 1.0.0" and ui["license"] == "MIT"
    assert "3 icons" in ui["changes"] and "menu, sailboat, x." in ui["changes"]
    assert ui["changes"].endswith("Parts derive from Feather.")
    assert tech["license"] == "ISC" and "radio-duotone" in tech["changes"]


def test_unused_or_unknown_icon_library_is_an_error() -> None:
    """A library without icons, or an icon from an unlisted library, must not pass silently."""
    unused = icon_manifest()
    del unused["icons"]["radio"]
    with pytest.raises(ValueError, match="tech"):
        credits.icon_entries(unused)
    unknown = icon_manifest()
    unknown["icons"]["bolt"] = {"lib": "other", "src": "bolt"}
    with pytest.raises(ValueError, match="other"):
        credits.icon_entries(unknown)


def test_own_icons_need_no_library_credit() -> None:
    """The game's own drawings (lib "own") are project art: no credit, no error."""
    icons = icon_manifest()
    icons["icons"]["parrot"] = {"lib": "own", "src": "parrot"}
    entries = credits.icon_entries(icons)
    assert len(entries) == 2
    assert all("parrot" not in entry["changes"] for entry in entries)


def test_committed_credits_cover_the_icon_manifest() -> None:
    """The committed file credits every icon library of the web client's manifest."""
    committed = json.loads(credits.OUTPUT.read_text(encoding="utf-8"))
    icons = [entry for entry in committed["assets"] if entry["kind"] == "icons"]
    assert icons == credits.icon_entries(credits.load_icon_manifest())
    assert {entry["license"] for entry in icons} == {"ISC", "MIT"}


def test_2d_art_is_credited_per_batch_with_every_picture() -> None:
    rows = art2d.load_art()
    entries = credits.art_entries(rows)
    titles = [entry["title"] for entry in entries]
    assert titles == [f"2D art, batch {n}" for n in (1, 2, 3, 4, 5, 6, 8, 9, 10)]
    assert all(entry["kind"] == "art" for entry in entries)
    counts = [f"{n} pictures," for n in (36, 84, 84, 65, 2, 6)] + [
        "1 picture,",
        "2 pictures,",
        "10 pictures,",
    ]
    assert all(entry["changes"].startswith(n) for n, entry in zip(counts, entries, strict=True))
    by_title = {entry["title"]: entry for entry in entries}
    for row in rows:
        assert row["title"] in by_title[f"2D art, batch {row['batch']}"]["changes"]
    mixed = [rows[0], {**rows[1], "license": "CC0-1.0"}]
    with pytest.raises(ValueError, match="licences"):
        credits.art_entries(mixed)
    with pytest.raises(ValueError, match="ART_USED_AS"):
        credits.art_entries([{**rows[0], "batch": 99}])


def test_committed_credits_cover_the_2d_art_manifest() -> None:
    committed = json.loads(credits.OUTPUT.read_text(encoding="utf-8"))
    art = [entry for entry in committed["assets"] if entry["kind"] == "art"]
    assert art == credits.art_entries(art2d.load_art())
