# The contributor adventure

**The game is what your agent makes of it.**

You have a free evening, one orange scooter and an agent who says the build should work. Somewhere in Funchal a player is stuck. Your first quest is to leave that person with a better story.

## 01 · Pack light

Make a branch in a dedicated checkout. Follow [Getting started](docs/DEVELOPMENT.md#getting-started) and get the fixture running. Take one screenshot or write down the first wrong thing you see. If the bug lives in Madeira, load the full island first.

## 02 · Choose a class

| Class | First quest | Evidence to bring back |
| --- | --- | --- |
| Writer | Find one confusing fictional hint. Replace it with something a tired player understands. | The old and new line, tested where it appears. |
| World builder | Walk the last turn to the market. Find one place the ground breaks under a wheel. | Two views from the same camera and a repeatable route. |
| Mechanic | Follow a step from the phone to the objective that owns it. | A test that fails before the repair and passes afterwards. |
| Vibe coder | Pick any one of those problems. Give the agent a goal, limits and a way to prove it worked. | A small diff you can explain and a clean replay. |

Choose a real problem first. These are example missions. The [story](docs/W1-SCREENPLAY.md) describes what actually ships.

## 03 · Give the agent a quest

```text
I am playing the market route. I lose the next turn after collecting the coffee.
Trace the goal from the screen to its source. Show me what triggers it.
Propose one clearer hint in the fictional speaker's voice.
Keep cost, timing, route, protected lines and save IDs unchanged.
Make one edit, run the relevant test and show the result in context.
Tell me which parts you could not verify.
```

If your agent reports “all green”, ask which route it played. If the answer is “the compiler”, give it a map.

## 04 · Find the owner

Use the [editor](docs/CDE.md) to compare the scene draft with its live strings. Follow the [writing guide](docs/WRITING.md) for a voice change and [world guide](docs/WORLD.md) for a physical one.

For a code-only route, trace the gangway from `apps/web/src/world/layers/harbour.ts` to `harbour/boarding.ts`. The regression test takes a character from the quay to the stern and back.

```sh
corepack pnpm --filter @secsim/web exec vitest run ship-boarding
```

## 05 · Defeat the demo curse

Replay the same approach. Turn around. Reload. Try the other reply. A bridge needs to work from both banks. A line needs to fit on a phone. Run [verification](docs/DEVELOPMENT.md#verification) and read the diff, including generated files.

## 06 · Bring it home

Use a focused Conventional Commit with a Co-Authored-By trailer for collaborators. Open a draft pull request. Say where to stand, which button to press, what changed and what you verified. Include a screenshot for a visible change. Name any missing assets or checks. Leave the merge to a maintainer.

Your quest ends when another player can follow your steps and see the difference.
