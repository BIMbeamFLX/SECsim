# /// script
# requires-python = ">=3.12"
# dependencies = ["playwright"]
# ///
"""Walk week 1 of SECsim in headless Chrome: debug calls, ?step= entries, reloads, old saves.

    uv run tools/qa_week1.py http://127.0.0.1:5376 [--passes week,steps] [--steps all]
        [--owner P1] [--screenshots DIR]

Every check names the package that makes it pass (docs/W1-DEMO-SPEC.md 6.3). A row played by a
part of week 1 that is still P1's placeholder (s.w1.state().stubs) ends its step with
s.story.complete instead and reports STUB, as does a check whose module is not in the build
yet. With --owner only that package's failures fail the run; page errors and shader errors
always do.
"""

import argparse
import json
import logging
import math
import re
import sys
import time
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from playwright.sync_api import Browser, ConsoleMessage, Page, sync_playwright
from playwright.sync_api import Error as PlaywrightError

BASE = "/?theme=local&intro=0&audio=0&howto=0&quality=low"
ROOT = Path(__file__).resolve().parents[1]
# A cold load builds the world; every later wait is short.
LOAD_MS = 180_000
STEP_MS = 60_000
log = logging.getLogger("qa_week1")


def until(page: Page, js: str, timeout_ms: int = STEP_MS) -> None:
    """Wait until `js` is true; `s` is window.__secsim, false while the game is not up."""
    page.wait_for_function(
        f"(() => {{ const s = window.__secsim; if (!s?.story) return false; return {js}; }})()",
        timeout=timeout_ms,
    )


def call(page: Page, js: str) -> object:
    """Run the statements of `js` (no ';' inside strings) with `s` as window.__secsim, in order.

    Returns the value of the last one: "a(); b()" calls both, where "return a(); b()" would
    stop after a().
    """
    *first, last = [part.strip() for part in js.split(";") if part.strip()] or ["undefined"]
    body = "".join(f"{statement}; " for statement in first) + f"return {last};"
    return page.evaluate(f"(() => {{ const s = window.__secsim; {body} }})()")


def at(step: str) -> str:
    """True while the story's active step is `step`."""
    return f"s.story.objective()?.id === '{step}'"


def end(step: str, next_step: str) -> tuple[str, str]:
    """The way through a row without its part: complete the step, wait for the next one."""
    return f"s.story.complete('{step}')", at(next_step)


def sleep_step(step: str, next_step: str, day: str) -> tuple[str, str]:
    """A night: the bed step ends, the morning's step starts on its day."""
    # use() needs the player within useM 2.6 m of the bed target; after a wake or a cut the player
    # stands 4 m out (STORY.resumeFrontM), so the script completes the step instead.
    return f"s.story.complete('{step}')", at(next_step) + f" && s.story.day() === '{day}'"


@dataclass(frozen=True)
class Row:
    """One row of the week: who makes it pass, what it calls and what it waits for."""

    owner: str
    call: str
    wait: str
    # The part of week 1 that plays the row; s.w1.state().stubs lists P1's placeholders.
    part: str | None = None
    # How the story gets past the row without the part (a call and a wait), or None.
    fallback: tuple[str, str] | None = None


WEEK = [
    # CATCH! opens only after a delay at catch-key; completing first skips it.
    Row("P1", "s.story.complete('catch-key')", at("dinner")),
    Row("P1", "s.story.jump('sleep')", at("sleep")),
    Row("P1", *sleep_step("sleep", "go-to-cowork", "monday")),
    Row("P1", "null", "s.story.chip().startsWith('Mon ·') && s.wallet.state().sats === 100000"),
    Row("P1", "s.story.complete('go-to-cowork')", at("hear-kickoff")),
    # Since cf5a30c the quest log ends hear-kickoff only once the skip card has closed, so the
    # row closes it as Space would.
    Row("P2", "s.talks.start('kickoff') && s.talks.skip(); s.talks.close()", at("to-lido")),
    Row("P3b", "s.w1.monday.toLido()", at("rent-kick"), "lido", end("to-lido", "rent-kick")),
    Row(
        "P3b",
        "s.w1.monday.unlock()",
        at("follow-rabbit") + " && s.w1.flags().includes('kick')",
        "lido",
        end("rent-kick", "follow-rabbit"),
    ),
    Row(
        "P3b",
        "s.w1.monday.finishRide()",
        at("follow-smoke"),
        "lido",
        end("follow-rabbit", "follow-smoke"),
    ),
    Row(
        "P3a",
        "s.w1.monday.meet()",
        at("pay-poncha") + " && s.w1.flags().includes('photo') && s.w1.flags().includes('slip')",
        "bbq",
        end("follow-smoke", "pay-poncha"),
    ),
    Row(
        "P3a",
        "s.w1.monday.poncha('sats')",
        at("taxi-home"),
        "bbq",
        end("pay-poncha", "taxi-home"),
    ),
    # First call: CONVINCE! (no how-to card with howto=0); the sticker is the shortcut.
    Row("P3a", "s.taxi.call(); s.taxi.sticker()", "s.taxi.state().phase === 'picking'", "bbq"),
    # 0 is the goal, the flat.
    Row("P3a", "s.taxi.choose(0)", "s.taxi.state().phase !== 'picking'", "bbq"),
    Row("P3a", "s.taxi.skip()", "s.taxi.state().phase === 'idle' || (s.taxi.skip(), false)", "bbq"),
    Row(
        "P3a",
        "null",
        at("sleep-mon") + " && s.wallet.state().sats === 91497",
        "bbq",
        end("taxi-home", "sleep-mon"),
    ),
    Row("P1", *sleep_step("sleep-mon", "market-coffee", "tuesday")),
    Row(
        "P4",
        "s.w1.heist.buyCoffee({ fob: true, box: true })",
        at("sleep-tue") + " && s.w1.flags().includes('coffee')",
        "heist",
        end("market-coffee", "sleep-tue"),
    ),
    Row("P1", *sleep_step("sleep-tue", "notices-0600", "wednesday")),
    Row(
        "P4",
        "s.w1.heist.notice('brainorb')",
        at("harbour-crate"),
        "heist",
        end("notices-0600", "harbour-crate"),
    ),
    Row(
        "P4",
        "s.w1.heist.dial('06'); s.w1.heist.dial('21')",
        at("sleep-wed"),
        "heist",
        end("harbour-crate", "sleep-wed"),
    ),
    Row("P1", *sleep_step("sleep-wed", "bank-ticket", "thursday")),
    Row(
        "P4",
        "s.w1.heist.takeNumber(); s.w1.heist.leave()",
        at("sleep-thu"),
        "heist",
        end("bank-ticket", "sleep-thu"),
    ),
    Row("P1", *sleep_step("sleep-thu", "lock-in", "friday")),
    Row(
        "P5",
        "s.lockin.open()",
        "s.lockin.state().lines.some(l => l.includes('cargo box'))",
        "friday",
    ),
    # The bank's card lights every lamp, then ship() brews and releases the match
    # (lockin.test.ts: "the bank's card, then brew").
    Row(
        "P5",
        "s.lockin.bank(); s.lockin.ship()",
        at("play-match"),
        "friday",
        end("lock-in", "play-match"),
    ),
    # welcome() starts the story match; open() would only open the lobby.
    # The meshtastic collectible comes when the table closes.
    Row(
        "P1",
        "s.pingpong.welcome(); s.pingpong.finish('player'); s.pingpong.close()",
        at("demo-w1"),
    ),
    Row("P5", "s.lockin.open()", "s.lockin.state().mode === 'show'", "friday"),
    # First button until the result; there choice 0 is "Show it again", 1 "To the BBQ".
    Row(
        "P5",
        "s.lockin.show(0)",
        "s.lockin.state().show?.step === 'result' || (s.lockin.show(0), false)",
        "friday",
    ),
    Row("P5", "s.lockin.show(1)", at("bbq-friday"), "friday", end("demo-w1", "bbq-friday")),
    Row(
        "P5",
        "s.w1.friday.bbq('skewer')",
        at("bedside-notes"),
        "friday",
        end("bbq-friday", "bedside-notes"),
    ),
    Row(
        "P5",
        "s.w1.friday.seal(0); s.w1.friday.seal(1)",
        at("week-end") + " && s.w1.friday.endCard()?.open",
        "friday",
        end("bedside-notes", "week-end"),
    ),
    Row("P1", "null", "s.quests.state().weeksDone === 0"),
    Row(
        "P5",
        "s.w1.friday.continue()",
        "s.quests.state().weeksDone === 1 && s.wallet.state().sats === 81496",
        "friday",
        ("s.story.complete('week-end')", "s.quests.state().weeksDone === 1"),
    ),
]

# Sky hour when the step has started, from getState().hours, within 0.25 h.
HOURS = {
    "dinner": 19.5,
    "go-to-cowork": 8.5,
    "hear-kickoff": 9,
    "rent-kick": 16.5,
    "follow-smoke": 17.5,
    "taxi-home": 20,
    "market-coffee": 8.5,
    "sleep-tue": 19.5,
    "notices-0600": 6,
    "sleep-wed": 19.5,
    "bank-ticket": 8.5,
    "sleep-thu": 19.5,
    "lock-in": 8.5,
    "play-match": 13,
    "demo-w1": 14,
    "bbq-friday": 18.5,
    "bedside-notes": 23,
}
# After Continue.
CONTINUE_HOURS = 9
# Hours a jump or a show sets, not a wake or a cut: the walk by story.complete skips them.
NOT_BY_COMPLETE = {"hear-kickoff", "demo-w1", "bbq-friday"}

# Every step of week 1 in chain order: its day and the clock a jump, a reload or ?step= sets
# (src/objectives/week1/*.data.ts).
CHAIN = (
    ("ride-to-flat", "sunday", "19:10"),
    ("catch-key", "sunday", "19:20"),
    ("dinner", "sunday", "19:30"),
    ("sleep", "sunday", "22:00"),
    ("go-to-cowork", "monday", "08:30"),
    ("hear-kickoff", "monday", "09:00"),
    ("to-lido", "monday", "10:45"),
    ("rent-kick", "monday", "16:30"),
    ("follow-rabbit", "monday", "16:35"),
    ("follow-smoke", "monday", "17:30"),
    ("pay-poncha", "monday", "17:40"),
    ("taxi-home", "monday", "20:00"),
    ("sleep-mon", "monday", "20:30"),
    ("market-coffee", "tuesday", "08:30"),
    ("sleep-tue", "tuesday", "19:30"),
    ("notices-0600", "wednesday", "06:00"),
    ("harbour-crate", "wednesday", "07:00"),
    ("sleep-wed", "wednesday", "19:30"),
    ("bank-ticket", "thursday", "08:30"),
    ("sleep-thu", "thursday", "19:30"),
    ("lock-in", "friday", "08:30"),
    ("play-match", "friday", "13:00"),
    ("demo-w1", "friday", "14:00"),
    ("bbq-friday", "friday", "18:30"),
    ("bedside-notes", "friday", "23:00"),
    ("week-end", "friday", "23:30"),
)
DAY = {step: day for step, day, _ in CHAIN}
CLOCK = {step: int(clock[:2]) + int(clock[3:]) / 60 for step, _, clock in CHAIN}
SHORT = {
    "sunday": "Sun",
    "monday": "Mon",
    "tuesday": "Tue",
    "wednesday": "Wed",
    "thursday": "Thu",
    "friday": "Fri",
}
DAY_PREFIX = "/^(Sun|Mon|Tue|Wed|Thu|Fri) ·/"

# Pass 2: the entry points of the spec; --steps all takes every step of CHAIN.
ENTRIES = (
    "hear-kickoff",
    "to-lido",
    "rent-kick",
    "follow-smoke",
    "taxi-home",
    "market-coffee",
    "notices-0600",
    "harbour-crate",
    "bank-ticket",
    "lock-in",
    "play-match",
    "demo-w1",
    "bbq-friday",
    "bedside-notes",
    "week-end",
)
# The rooms of week 1 and the step each opens on (src/interiors/rooms.ts), with its owner.
ROOMS = (
    ("notices-0600", "dawn-courtyard", "P1"),
    ("bank-ticket", "fiat-bank", "P4"),
    ("bedside-notes", "friday-bedroom", "P1"),
)
ANNEX_WALL = (148.6, 736)

# Pass 3: a reload at each step lands here.
RELOADS = (
    ("pay-poncha", "pay-poncha"),
    ("market-coffee", "market-coffee"),
    ("harbour-crate", "harbour-crate"),
    ("lock-in", "lock-in"),
    ("play-match", "play-match"),
    ("bedside-notes", "bedside-notes"),
    ("follow-rabbit", "rent-kick"),
)

# Pass 4: saves of older builds. The story key holds a plain id, the quest log its v1 shape.
# Each row: story id, finished steps (None: no quest log), what the game shows after the
# upgrade, and whether it lands on to-lido, where E beside Gigi must start the Walk: such a
# save's talks never saw the kick-off, which Gigi must not offer there.
SUNDAY = ["ride-to-flat", "catch-key", "dinner", "sleep"]
OLD = [*SUNDAY, "walk-lido", "go-to-cowork", "play-match", "hear-pitch", "lock-in"]
SAVES = (
    (
        "hear-pitch",
        [*SUNDAY, "walk-lido", "go-to-cowork", "play-match"],
        at("to-lido") + " && s.quests.state().heard.includes('hear-kickoff')",
        True,
    ),
    ("lock-in", OLD[: OLD.index("lock-in")], at("to-lido"), True),
    ("free-time", OLD, at("to-lido"), True),
    (
        "free-time",
        [*OLD, "demo-w1", "demo-w2"],
        "s.story.state().objective === 'free-time' && s.quests.state().weeksDone === 2"
        " && s.quests.state().cursor?.step === 'demo-w3'"
        f" && !{DAY_PREFIX}.test(s.story.chip())",
        False,
    ),
    ("walk-lido", None, at("go-to-cowork"), False),
    # Without a log the old ids map on (LEGACY_STORY, spec 2.9 step 4).
    ("hear-pitch", None, at("to-lido"), True),
    ("lock-in", None, at("to-lido"), True),
)


def kickoff_stage() -> tuple[float, float]:
    """Gigi's spot at the kick-off, read from talks/gigi.data.ts (never copied here)."""
    text = (ROOT / "apps/web/src/talks/gigi.data.ts").read_text(encoding="utf-8")
    found = re.search(r"KICKOFF_STAGE = \{ x: ([-\d.]+), z: ([-\d.]+)", text)
    if not found:
        raise RuntimeError("KICKOFF_STAGE not found in apps/web/src/talks/gigi.data.ts")
    return float(found[1]), float(found[2])


def first_line(error: BaseException) -> str:
    """The first line of an error, short enough for the table."""
    line = str(error).strip().splitlines()[0] if str(error).strip() else type(error).__name__
    return line if len(line) <= 160 else line[:157] + "..."


def where(page: Page) -> str:
    """Where the story stands, for the detail of a failure."""
    try:
        return str(
            call(
                page,
                "`${s.story.objective()?.id ?? s.story.state().phase} on ${s.story.day()} at "
                "${s.getState().hours?.toFixed(2)} h, chip '${s.story.chip()}'`",
            )
        )
    except PlaywrightError:
        return "the game is not up"


def wait_for(page: Page, js: str, what: str, timeout_ms: int = 5_000) -> None:
    """until(), failing with `what` instead of a bare timeout."""
    try:
        until(page, js, timeout_ms)
    except PlaywrightError as error:
        raise AssertionError(f"{what}: not within {timeout_ms / 1000:g} s") from error


def prompt_text(page: Page) -> str:
    """The HUD's prompt line, '' while it is hidden."""
    return str(
        page.evaluate(
            "(() => { const p = document.querySelector('.hud-prompt');"
            " return p && !p.hidden ? p.textContent : ''; })()"
        )
    )


@dataclass
class Result:
    """One line of the report."""

    group: str
    check: str
    owner: str
    status: str
    detail: str = ""


class Run:
    """The browser, the results and the errors of one QA run."""

    def __init__(self, browser: Browser, url: str, shots: Path | None) -> None:
        self.browser = browser
        self.url = url.rstrip("/")
        self.shots = shots
        self.results: list[Result] = []
        self.errors: list[str] = []
        self.console_errors: list[str] = []
        self.stubs: set[str] | None = None
        self.shot_nr = 0

    def open(self, seed: dict[str, str] | None = None) -> Page:
        """A page in a fresh context (an empty profile), seeded once, its errors collected."""
        context = self.browser.new_context(viewport={"width": 1280, "height": 720})
        context.route(
            re.compile(
                r"^https?://(?:[^/]+\.)?(?:op3\.dev|wavlake\.com|cloudfront\.net)(?::\d+)?/"
            ),
            lambda route: route.abort(),
        )
        if seed:
            sets = "".join(
                f"localStorage.setItem({json.dumps(k)}, {json.dumps(v)});" for k, v in seed.items()
            )
            context.add_init_script(
                f"if (!sessionStorage.getItem('qa-seeded')) {{ {sets}"
                " sessionStorage.setItem('qa-seeded', '1'); }"
            )
        page = context.new_page()
        page.set_default_navigation_timeout(LOAD_MS)
        page.on("pageerror", lambda error: self.errors.append(f"pageerror: {error}"))
        page.on("console", self.console)
        return page

    def console(self, message: ConsoleMessage) -> None:
        """Shader errors fail the run; other console errors are listed."""
        if "Shader Error" in message.text:
            self.errors.append(message.text[:300])
        elif message.type == "error":
            self.console_errors.append(message.text[:200])

    def load(self, page: Page, query: str = "", step: str | None = None) -> str:
        """Open the game with `query`; wait for `step`, or for the game when None."""
        page.goto(self.url + BASE + query, wait_until="domcontentloaded")
        wait_for(page, at(step) if step else "true", f"the game at {step or 'its start'}", LOAD_MS)
        return f"at {step}" if step else "up"

    def stubs_of(self, page: Page) -> set[str]:
        """The placeholder parts of week 1 in this build (the same on every page)."""
        if self.stubs is None:
            self.stubs = set(call(page, "s.w1.state().stubs"))  # type: ignore[arg-type]
        return self.stubs

    def record(self, group: str, check: str, owner: str, status: str, detail: str = "") -> None:
        """Add a line to the report."""
        self.results.append(Result(group, check, owner, status, detail))
        log.info("%-8s %-4s %-5s %s %s", group, owner, status, check, detail)

    def check(
        self,
        group: str,
        check: str,
        owner: str,
        page: Page,
        test: Callable[..., str | None],
        *args: object,
    ) -> bool:
        """Run test(*args); its return is the detail. A failure records where the story stood."""
        try:
            detail = test(*args) or ""
        except (AssertionError, PlaywrightError) as error:
            self.record(group, check, owner, "FAIL", f"{first_line(error)}; {where(page)}")
            return False
        self.record(group, check, owner, "PASS", detail)
        return True

    def shot(self, page: Page, name: str) -> None:
        """One screenshot per step, numbered in run order."""
        if not self.shots:
            return
        self.shot_nr += 1
        page.screenshot(path=self.shots / f"{self.shot_nr:03d}-{name}.jpg", type="jpeg", quality=80)


def fresh_sunday(page: Page, url: str) -> str:
    """Sunday at the flat door with the fob as the goal, on an empty profile."""
    # A fresh profile with the intro suppressed starts on Monday (debug.ts); newGame() reloads
    # into Sunday at the flat door.
    page.goto(url + BASE, wait_until="domcontentloaded")
    wait_for(page, "true", "the game up", LOAD_MS)
    with page.expect_navigation(timeout=LOAD_MS):
        page.evaluate("window.__secsim.quests.newGame()")
    wait_for(page, at("catch-key"), "Sunday at catch-key", LOAD_MS)
    return "at catch-key"


def hour_is(page: Page, hours: float) -> None:
    """The sky hour is `hours` within 0.25 h (a cut sets it a moment after its step starts)."""
    wait_for(page, f"Math.abs(s.getState().hours - {hours}) <= 0.25", f"hour {hours:.2f}")


def moves(row: Row) -> bool:
    """True if the row waits for a step: when it fails, the rows after it cannot run."""
    return "objective()?.id ===" in row.wait


DIALOGUE_STEPS = {"go-to-cowork", "hear-kickoff", "follow-smoke", "notices-0600", "bbq-friday"}


def answer_dialogue(page: Page, step: str, *, invite_bot: bool) -> None:
    """A dialogue waits for the player even when a debug call ended its objective."""
    choices = page.locator(".story-choices")
    choices.wait_for(state="visible", timeout=STEP_MS)
    if step == "bbq-friday":
        recall = "entire office" if invite_bot else "quick sync"
        page.locator(".hud-say", has_text=recall).wait_for(timeout=STEP_MS)
    page.keyboard.press("2" if step == "hear-kickoff" and invite_bot else "1")
    choices.wait_for(state="hidden", timeout=STEP_MS)
    if step == "bbq-friday":
        proof = page.locator('.story-evidence[data-proof="clocks"]')
        proof.wait_for(state="visible", timeout=STEP_MS)
        page.locator(".hud-say", has_text="Both vouchers").wait_for(timeout=STEP_MS)
        page.keyboard.press("1" if invite_bot else "2")
        choices.wait_for(state="hidden", timeout=STEP_MS)


def play_row(run: Run, page: Page, nr: int, row: Row, stubs: set[str]) -> bool:
    """One row of the week, then the hour of the step it started; False ends the pass."""
    label = f"{nr:02d} {row.wait if row.call == 'null' else row.call}"
    label = label if len(label) <= 70 else label[:67] + "..."
    before = call(page, "s.story.objective()?.id ?? null")
    placeholder = row.part in stubs
    if placeholder and row.fallback is None:
        run.record("week", label, row.owner, "STUB", f"part '{row.part}' is a placeholder")
        return True
    js, wait = row.fallback if placeholder and row.fallback else (row.call, row.wait)
    try:
        call(page, js)
        # Take real dialogue choices on the route. The second answer on Monday must
        # survive the whole week and change the incoming call after the demo.
        if not placeholder and before == "market-coffee":
            page.locator('.market-relay[data-phase="ready"]').wait_for(timeout=STEP_MS)
            page.keyboard.press("e")
            page.locator('.market-relay[data-phase="delivered"]').wait_for(timeout=STEP_MS)
        if not placeholder and js != "null" and before in DIALOGUE_STEPS:
            answer_dialogue(page, before, invite_bot=True)
        until(page, wait)
    except PlaywrightError as error:
        failed = f"{first_line(error)}; {where(page)}"
        # The way through without the part is P1's: its failure is P1's.
        run.record("week", label, "P1" if placeholder else row.owner, "FAIL", failed)
        if placeholder or row.fallback is None:
            return not moves(row)
        try:
            call(page, row.fallback[0])
            until(page, row.fallback[1])
        except PlaywrightError:
            return False
        return True
    step = call(page, "s.story.objective()?.id ?? null")
    detail = f"via the placeholder: {js}" if placeholder else f"at {step}"
    status = "STUB" if placeholder else "PASS"
    if step != before and isinstance(step, str) and step in HOURS:
        try:
            hour_is(page, HOURS[step])
            detail += f", {HOURS[step]:g} h"
        except AssertionError as error:
            detail += f"; {error}; {where(page)}"
            status = "STUB" if placeholder else "FAIL"
    run.record("week", label, row.owner, status, detail)
    run.shot(page, f"week-{nr:02d}-{step}")
    return True


def pass_week(run: Run) -> None:
    """Pass 1: the whole week on one profile, from Sunday's newGame()."""
    page = run.open()
    try:
        if not run.check("week", "fresh Sunday", "P1", page, fresh_sunday, page, run.url):
            return
        stubs = run.stubs_of(page)
        for nr, row in enumerate(WEEK, 1):
            if not play_row(run, page, nr, row, stubs):
                run.record("week", f"{nr + 1:02d}+ the rest", row.owner, "FAIL", "pass stopped")
                return
        if "friday" in stubs:
            run.record("week", f"after Continue: {CONTINUE_HOURS} h", "P5", "STUB", "placeholder")
        else:
            run.check(
                "week",
                f"after Continue: {CONTINUE_HOURS} h",
                "P5",
                page,
                hour_is,
                page,
                CONTINUE_HOURS,
            )
    finally:
        page.context.close()


def entry_state(page: Page, step: str) -> str:
    """Day, weekday chip, sky hour and the arrival's sats of a step just entered."""
    day, hours = DAY[step], CLOCK[step]
    wait_for(page, f"s.story.day() === '{day}'", f"day {day}")
    wait_for(page, f"s.story.chip().startsWith('{SHORT[day]} ·')", f"chip '{SHORT[day]} ·'")
    hour_is(page, hours)
    wait_for(page, "s.wallet.state().sats === 100000", "100,000 sats")
    return f"{SHORT[day]}, {hours:.2f} h, 100,000 sats"


def stand_at_door(page: Page, room: str) -> bool:
    """Stand at the street door of `room`; False if no door leads to it."""
    doors = call(page, "s.rooms.doors()")
    door = next((d for d in doors if room in d["ids"]), None)  # type: ignore[union-attr]
    if door is None:
        return False
    call(page, f"s.teleportTo({door['x']}, {door['z']})")
    return True


def offers(page: Page, room: str) -> str:
    """The door of `room` offers it."""
    if not stand_at_door(page, room):
        raise AssertionError(f"no street door leads to {room}")
    wait_for(page, f"!!s.rooms.entrance()?.ids.includes('{room}')", f"{room} offered")
    return f"prompt '{prompt_text(page)}'"


def offers_none(page: Page) -> str:
    """No door of a week 1 room offers its room."""
    closed = []
    for _, room, _ in ROOMS:
        if not stand_at_door(page, room):
            continue
        page.wait_for_timeout(1_500)
        if call(page, f"!!s.rooms.entrance()?.ids.includes('{room}')"):
            raise AssertionError(f"{room} offered")
        closed.append(room)
    return "closed: " + ", ".join(closed)


def no_lockin_prompt(page: Page) -> str:
    """At the annex wall the prompt names no lock-in before Friday."""
    if not call(page, f"s.teleportTo({ANNEX_WALL[0]}, {ANNEX_WALL[1]})"):
        raise AssertionError("no teleport to the annex wall")
    page.wait_for_timeout(1_500)
    text = prompt_text(page)
    if any(name in text.lower() for name in ("lock-in", "demo day", "steal the table")):
        raise AssertionError(f"prompt '{text}'")
    return f"prompt '{text}'"


def gigi_staged(page: Page) -> str:
    """Gigi stands at the kick-off spot, within 0.3 m."""
    x, z = kickoff_stage()
    wait_for(
        page,
        f"s.npcs().some(n => n.id === 'gigi' && Math.hypot(n.x - {x}, n.z - {z}) <= 0.3)",
        f"Gigi within 0.3 m of ({x}, {z})",
        10_000,
    )
    return f"at ({x}, {z})"


def rent_with_key(page: Page) -> str:
    """Exercise the actual E binding and the visible prompt, without debug unlock."""
    prompt = page.locator(".hud-bottom .hud-prompt").filter(has_text="Rent scooter")
    prompt.wait_for(state="visible", timeout=STEP_MS)
    if not prompt.evaluate("""el => {
        const r = el.getBoundingClientRect();
        const g = document.querySelector('.hud-goal').getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.top >= 0 &&
          r.bottom <= g.top && g.bottom <= innerHeight;
    }"""):
        raise AssertionError("rental prompt clipped or behind task")
    before = call(page, "s.wallet.state().sats")
    page.keyboard.press("e")
    wait_for(page, at("follow-rabbit"), "riding after E", STEP_MS)
    after = call(page, "s.wallet.state().sats")
    if not isinstance(before, int) or after != before - 501:
        raise AssertionError(f"rental with fee: {before} to {after}")
    # The first line of the ride exercises the same subtitle as the grill and market.
    # Check it in the existing scene, without a separate world load.
    line = page.locator(".hud-bottom .hud-say:not([hidden])")
    line.wait_for(state="visible", timeout=STEP_MS)
    if not line.evaluate("""el => {
        const r = el.getBoundingClientRect();
        const g = document.querySelector('.hud-goal').getBoundingClientRect();
        return Math.abs((r.left + r.right) / 2 - innerWidth / 2) < 1 &&
          r.top >= innerHeight / 2 && r.bottom <= g.top &&
          r.left >= 0 && r.right <= innerWidth && el.scrollWidth <= el.clientWidth &&
          parseFloat(getComputedStyle(el).fontSize) >= 20;
    }"""):
        raise AssertionError("ride dialogue off-centre, clipped, too small or behind the task")
    return "E from the landing, 500 sats + 1 fee, dialogue centred"


def e_walks_with_gigi(page: Page) -> str:
    """E beside Gigi at to-lido starts the Walk's beat 'lido', not his kick-off."""
    gigi = call(page, "s.npcs().find(n => n.id === 'gigi') ?? null")
    if not isinstance(gigi, dict):
        raise AssertionError("Gigi is not among the NPCs")
    me = call(page, "(({ x, z }) => ({ x, z }))(s.getState())")
    if not isinstance(me, dict):
        raise AssertionError("no player position")
    # 1.5 m from Gigi on the player's side: inside the step's 3 m reach (useM).
    dx, dz = me["x"] - gigi["x"], me["z"] - gigi["z"]
    d = math.hypot(dx, dz)
    ux, uz = (dx / d, dz / d) if d > 0.1 else (1.0, 0.0)
    if not call(page, f"s.teleportTo({gigi['x'] + 1.5 * ux}, {gigi['z'] + 1.5 * uz})"):
        raise AssertionError("no teleport beside Gigi")
    try:
        wait_for(
            page,
            "!!document.querySelector('.hud-prompt')?.textContent.includes('Walk with Gigi')",
            "the prompt 'E · Walk with Gigi'",
        )
    except AssertionError as error:
        raise AssertionError(f"{error}; it reads '{prompt_text(page)}'") from error
    page.keyboard.press("e")
    wait_for(page, "s.story.state().beat === 'lido'", "the beat 'lido'", 10_000)
    if call(page, "s.talks.state().open"):
        raise AssertionError(f"E opened the talk '{call(page, 's.talks.state().talk')}'")
    return "beat 'lido', no talk"


def flags_set(page: Page) -> str:
    """?flags= set the week 1 flags at boot."""
    wait_for(page, "['coffee', 'coffee-box'].every(f => s.w1.flags().includes(f))", "the flags")
    return str(call(page, "s.w1.flags().join(', ')"))


def lockin_lines(page: Page) -> str:
    """The fetched coffee and the stand-ins for the adapters and the ticket."""
    call(page, "s.lockin.open()")
    wait_for(
        page,
        "['coffee', 'adapter', 'ticket'].every(w => s.lockin.state().lines"
        ".some(l => l.toLowerCase().includes(w)))",
        "lines on the coffee, the adapters and the ticket",
    )
    call(page, "s.lockin.close()")
    return "coffee, adapters, ticket"


def table_workshop(page: Page) -> str:
    """Use the actual gates, controls and tape handoff. The week pass plays the coffee route."""
    if not call(page, f"s.teleportTo({ANNEX_WALL[0]}, {ANNEX_WALL[1]})"):
        raise AssertionError("no teleport to the annex wall")
    page.locator(".hud-prompt", has_text="Steal the Table").wait_for(timeout=STEP_MS)
    page.keyboard.press("e")
    page.locator('.stt-workshop[data-stage="build"]').wait_for(timeout=STEP_MS)
    page.get_by_role("button", name="Optional escape room").click()
    page.locator(".li-bottom").wait_for(timeout=STEP_MS)
    page.keyboard.press("Escape")
    page.locator(".stt-workshop").wait_for(timeout=STEP_MS)
    page.keyboard.press("3")
    page.keyboard.press("Space")
    page.locator(".stt-go:enabled").wait_for(timeout=STEP_MS)
    page.keyboard.press("e")
    until(page, at("play-match") + " && s.w1.flags().includes('table-right')")
    if not call(page, "s.teleportTo(173.5, 731)"):
        raise AssertionError("no teleport to the courtyard table")
    page.locator(".hud-prompt", has_text="play table tennis").wait_for(timeout=STEP_MS)
    page.keyboard.press("e")
    until(page, "s.pingpong.state().welcome.running && s.pingpong.state().tape === 'right'")
    call(page, "s.pingpong.finish('player'); s.pingpong.close()")
    until(page, at("demo-w1"))
    call(page, f"s.teleportTo({ANNEX_WALL[0]}, {ANNEX_WALL[1]})")
    page.locator(".hud-prompt", has_text="start Demo Day").wait_for(timeout=STEP_MS)
    e_starts_show(page)
    page.locator('.stt-workshop[data-tape="right"]').wait_for(timeout=STEP_MS)
    page.keyboard.press("Space")
    page.locator(".stt-go:enabled").wait_for(timeout=STEP_MS)
    page.keyboard.press("e")
    until(page, at("bbq-friday") + " && s.lockin.state().shows === 1")
    return "escape room exit, right tape, one match, one show, barbecue"


def e_starts_show(page: Page) -> str:
    """E at the annex wall starts the show on a fresh lock-in save."""
    page.keyboard.press("e")
    page.locator('.stt-workshop[data-stage="show"]').wait_for(timeout=STEP_MS)
    return "Steal the Table runs"


def friday_prompt(page: Page) -> str:
    """At the flat door on Friday night the prompt offers the messages."""
    wait_for(
        page,
        "!!document.querySelector('.hud-prompt')?.textContent.includes('Read the messages')",
        "the prompt 'E · Read the messages'",
    )
    return f"prompt '{prompt_text(page)}'"


# Pass 2 checks beyond day, chip, hour and sats: (check, owner, part or None, test). A part is a
# part of the hub or a module under apps/web/src. They run in this order; the door checks move
# the player.
EXTRA: dict[str, tuple[tuple[str, str, str | None, Callable[[Page], str]], ...]] = {
    "hear-kickoff": (
        ("Gigi at KICKOFF_STAGE", "P2", "kickoff/stage.ts", gigi_staged),
        ("no lock-in prompt at the annex wall", "P1", None, no_lockin_prompt),
    ),
    "rent-kick": (
        ("visible prompt and E at the Lido", "P3b", "week1/monday/lido.ts", rent_with_key),
    ),
    "to-lido": (("E at Gigi starts the Walk", "P1", None, e_walks_with_gigi),),
    "market-coffee": (("no week 1 room offered", "P1", None, offers_none),),
    "notices-0600": (
        ("door offers dawn-courtyard", "P1", None, lambda page: offers(page, "dawn-courtyard")),
    ),
    "bank-ticket": (
        ("door offers fiat-bank", "P4", "heist", lambda page: offers(page, "fiat-bank")),
    ),
    "lock-in": (
        ("?flags= set at boot", "P1", None, flags_set),
        ("item lines: coffee fetched, stand-ins", "P5", "friday", lockin_lines),
        ("workshop through barbecue with E", "P5", "friday", table_workshop),
    ),
    "demo-w1": (("E at the wall starts the show", "P5", "friday", e_starts_show),),
    "bedside-notes": (
        ("door offers friday-bedroom", "P1", None, lambda page: offers(page, "friday-bedroom")),
        ("prompt 'E · Read the messages'", "P5", "friday", friday_prompt),
    ),
}


def not_built(run: Run, page: Page, part: str | None) -> str | None:
    """Why `part` cannot pass yet: a placeholder of the hub, or a module not in the build."""
    if part is None:
        return None
    if part.endswith(".ts"):
        return None if (ROOT / "apps/web/src" / part).exists() else f"'{part}' not built yet"
    return f"part '{part}' is a placeholder" if part in run.stubs_of(page) else None


def part_check(
    run: Run, page: Page, group: str, check: str, owner: str, part: str | None, test: Callable
) -> None:
    """A check that a part of week 1 makes pass: STUB while that part is not built."""
    why = not_built(run, page, part)
    if why:
        run.record(group, check, owner, "STUB", why)
    else:
        run.check(group, check, owner, page, test, page)


def pass_steps(run: Run, steps: list[str]) -> None:
    """Pass 2: each entry point in a fresh profile, by ?step=."""
    for step in steps:
        query = f"&step={step}" + ("&flags=coffee,coffee-box" if step == "lock-in" else "")
        page = run.open()
        try:
            if not run.check("steps", f"?{query[1:]}", "P1", page, run.load, page, query, step):
                continue
            check = f"{step}: day, chip, hour, sats"
            run.check("steps", check, "P1", page, entry_state, page, step)
            run.shot(page, f"steps-{step}")
            for name, owner, part, test in EXTRA.get(step, ()):
                part_check(run, page, "steps", f"{step}: {name}", owner, part, test)
        finally:
            page.context.close()


def reloaded(run: Run, page: Page, lands: str) -> str:
    """Load the game again without ?step=: the story resumes at `lands`, its day and hour."""
    # With ?step= still in the address a resume that lands early would jump on and pass.
    run.load(page, "", lands)
    wait_for(page, f"s.story.day() === '{DAY[lands]}'", f"day {DAY[lands]}")
    hour_is(page, CLOCK[lands])
    run.shot(page, f"reload-{lands}")
    return f"{DAY[lands]}, {CLOCK[lands]:.2f} h"


def pass_reload(run: Run) -> None:
    """Pass 3: a reload lands on the same step, day and hour; the rabbit's ride on rent-kick."""
    for step, lands in RELOADS:
        page = run.open()
        try:
            query = f"&step={step}"
            if run.check("reload", f"?step={step}", "P1", page, run.load, page, query, step):
                check = f"reload at {step} lands on {lands}"
                run.check("reload", check, "P1", page, reloaded, run, page, lands)
        finally:
            page.context.close()


def upgraded(run: Run, page: Page, expect: str) -> str:
    """The seeded save of an older build, as the game reads it after the upgrade."""
    run.load(page)
    wait_for(page, expect, "the upgraded save", STEP_MS)
    run.shot(page, "saves")
    return where(page)


def pass_saves(run: Run) -> None:
    """Pass 4: saves of older builds come to the week 1 calendar (seeded before the load)."""
    for story, finished, expect, walk in SAVES:
        seed = {"secsim.story.v1": story}
        if finished is not None:
            log_v1 = {"v": 1, "finished": finished, "heard": [], "cheated": []}
            seed["secsim.quests.v1"] = json.dumps(log_v1)
        page = run.open(seed)
        try:
            name = f"story {story}, log " + (f"to {finished[-1]}" if finished else "none")
            if run.check("saves", name, "P1", page, upgraded, run, page, expect) and walk:
                check = f"{name}: E at Gigi starts the Walk"
                run.check("saves", check, "P1", page, e_walks_with_gigi, page)
        finally:
            page.context.close()


def crate_opens(page: Page) -> str:
    """E beside the crate, then 61 s without input: LGTM solves it and the step ends."""
    page.keyboard.press("e")
    page.wait_for_timeout(61_000)
    wait_for(page, "s.story.objective()?.id !== 'harbour-crate'", "the crate open", 120_000)
    return where(page)


def bank_calls(page: Page) -> str:
    """A number from the machine, then 21 s: the step ends by itself."""
    call(page, "s.w1.heist.takeNumber()")
    page.wait_for_timeout(21_000)
    wait_for(page, "s.story.objective()?.id !== 'bank-ticket'", "the step's end", 60_000)
    return where(page)


def help_shows(page: Page) -> str:
    """Nothing done at to-lido: the step's help line shows as a toast after about 60 s."""
    started = time.monotonic()
    # The hub counts game time; a slow headless frame clamps dt, so game time may lag.
    wait_for(
        page,
        "s.w1.state().helped.includes('to-lido') && [...document.querySelectorAll('.hud-toast')]"
        ".some(t => !t.hidden && t.textContent.trim() !== '')",
        "the help toast",
        240_000,
    )
    waited = time.monotonic() - started
    if waited < 50:
        raise AssertionError(f"the help showed after {waited:.0f} s, before its minute")
    text = call(page, "document.querySelector('.hud-toast:not([hidden])')?.textContent ?? ''")
    return f"after {waited:.0f} s: '{text}'"


# Pass 5: (step, owner, part or None, test).
GUARDS = (
    ("harbour-crate", "P4", "heist", crate_opens),
    ("bank-ticket", "P4", "heist", bank_calls),
    ("to-lido", "P1", None, help_shows),
)


def pass_guard(run: Run) -> None:
    """Pass 5: nobody waits forever: LGTM at the crate, the bank's call, the help line."""
    for step, owner, part, test in GUARDS:
        page = run.open()
        try:
            query = f"&step={step}"
            if run.check("guard", f"?step={step}", "P1", page, run.load, page, query, step):
                name = (test.__doc__ or test.__name__).splitlines()[0]
                part_check(run, page, "guard", f"{step}: {name}", owner, part, test)
        finally:
            page.context.close()


def completed(page: Page, done: str, step: str) -> str:
    """story.complete ends `done`; `step` starts on its day, with its chip and its hour."""
    if call(page, f"s.story.complete('{done}')") is not True:
        raise AssertionError(f"complete('{done}') refused")
    if done in DIALOGUE_STEPS:
        answer_dialogue(page, done, invite_bot=False)
    wait_for(page, at(step), f"at {step}", STEP_MS)
    day = DAY[step]
    wait_for(page, f"s.story.day() === '{day}'", f"day {day}")
    wait_for(page, f"s.story.chip().startsWith('{SHORT[day]} ·')", f"chip '{SHORT[day]} ·'")
    if step not in HOURS or step in NOT_BY_COMPLETE:
        return SHORT[day]
    hour_is(page, HOURS[step])
    return f"{SHORT[day]}, {HOURS[step]:g} h"


def week_done(page: Page) -> str:
    """The last complete: week 1 counts as done, free time, a chip without a weekday."""
    if call(page, "s.story.complete('week-end')") is not True:
        raise AssertionError("complete('week-end') refused")
    wait_for(
        page,
        "s.quests.state().weeksDone === 1 && s.story.state().objective === 'free-time'",
        "week 1 done in free time",
        STEP_MS,
    )
    wait_for(page, f"!{DAY_PREFIX}.test(s.story.chip())", "a chip without the weekday")
    return f"chip '{call(page, 's.story.chip()')}'"


def pass_complete(run: Run) -> None:
    """P1: complete each objective and answer the interactive scenes without the bot."""
    page = run.open()
    try:
        if not run.check("complete", "fresh Sunday", "P1", page, fresh_sunday, page, run.url):
            return
        steps = [step for step, _, _ in CHAIN]
        for done, step in zip(steps[1:], steps[2:], strict=False):
            if not run.check(
                "complete", f"{done} -> {step}", "P1", page, completed, page, done, step
            ):
                return
            run.shot(page, f"complete-{step}")
        run.check("complete", "week-end -> free time", "P1", page, week_done, page)
    finally:
        page.context.close()


def jumped(page: Page, step: str) -> str:
    """story.jump starts `step` with its day, chip and hour."""
    if call(page, f"s.story.jump('{step}')") is not True:
        raise AssertionError(f"jump('{step}') refused")
    wait_for(page, at(step), f"at {step}")
    day = DAY[step]
    wait_for(page, f"s.story.day() === '{day}'", f"day {day}")
    wait_for(page, f"s.story.chip().startsWith('{SHORT[day]} ·')", f"chip '{SHORT[day]} ·'")
    hour_is(page, CLOCK[step])
    return f"{SHORT[day]}, {CLOCK[step]:.2f} h"


def pass_jump(run: Run) -> None:
    """P1: story.jump reaches every later step in turn; week 1 holds at its end."""
    page = run.open()
    try:
        if not run.check("jump", "fresh Sunday", "P1", page, fresh_sunday, page, run.url):
            return
        for step, _, _ in CHAIN[2:]:
            if not run.check("jump", f"jump('{step}')", "P1", page, jumped, page, step):
                return
        held = "s.quests.state().weeksDone === 0"
        run.check("jump", "week 1 holds at week-end", "P1", page, wait_for, page, held, held)
    finally:
        page.context.close()


PASSES: dict[str, Callable[[Run], None]] = {
    "week": pass_week,
    "reload": pass_reload,
    "saves": pass_saves,
    "guard": pass_guard,
    "complete": pass_complete,
    "jump": pass_jump,
}
ORDER = ("week", "steps", "reload", "saves", "guard", "complete", "jump")


def report(run: Run, owner: str | None) -> int:
    """Print the results as a table; 1 if a counted check failed or the page broke."""

    def cell(text: str) -> str:
        return text.replace("|", "\\|")

    print("| Pass | Check | Owner | Result | Detail |")
    print("|---|---|---|---|---|")
    for r in run.results:
        print(f"| {r.group} | {cell(r.check)} | {r.owner} | {r.status} | {cell(r.detail)} |")
    owners = sorted({r.owner for r in run.results})
    print()
    for name in owners:
        mine = [r.status for r in run.results if r.owner == name]
        counts = ", ".join(f"{s} {mine.count(s)}" for s in ("PASS", "FAIL", "STUB") if s in mine)
        print(f"{name}: {counts}")
    for error in run.errors:
        print(f"ERROR {error}")
    for text in sorted(set(run.console_errors)):
        print(f"console error ({run.console_errors.count(text)}x): {text}")
    failed = [r for r in run.results if r.status == "FAIL" and owner in (None, r.owner)]
    return 1 if failed or run.errors else 0


def main() -> int:
    """Run the chosen passes against a running build and print the report."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("url", help="root URL of a running SECsim build")
    parser.add_argument(
        "--passes", default=",".join(ORDER), help="comma list of " + ", ".join(ORDER)
    )
    parser.add_argument("--steps", default="spec", help="pass 2: spec, all, or a comma list of ids")
    parser.add_argument("--owner", help="count only this package's failures, e.g. P1")
    parser.add_argument("--screenshots", type=Path, help="directory for one shot per step")
    args = parser.parse_args()
    passes = [name.strip() for name in args.passes.split(",") if name.strip()]
    unknown = [name for name in passes if name not in ORDER]
    if unknown:
        parser.error(f"unknown passes: {', '.join(unknown)}")
    if args.steps == "spec":
        steps = list(ENTRIES)
    elif args.steps == "all":
        steps = [step for step, _, _ in CHAIN]
    else:
        steps = [step.strip() for step in args.steps.split(",") if step.strip()]
    if any(step not in DAY for step in steps):
        parser.error("--steps names a step that is not in week 1")
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    # The chip's '·' and the players' names must reach a Windows console intact.
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    sys.stderr.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    logging.basicConfig(level=logging.INFO, format="%(message)s", stream=sys.stderr)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            channel="chrome", headless=True, args=["--disable-sync"]
        )
        run = Run(browser, args.url, args.screenshots)
        for name in passes:
            if name == "steps":
                pass_steps(run, steps)
            else:
                PASSES[name](run)
        browser.close()
    return report(run, args.owner)


if __name__ == "__main__":
    sys.exit(main())
