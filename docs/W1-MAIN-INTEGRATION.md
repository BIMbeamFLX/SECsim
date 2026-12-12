# Week 1 integration record

Commit IDs below refer to the full local integration history archived in the Git bundle.
The GitHub pull request carries its final tree as one commit on the published base.
Use the bundle to inspect intermediate branches and compare their ancestry.

The local snapshot on 2026-12-12 contained 111 branch references at 103 distinct tips, including cached remote references. The last cached upstream main was 735bcd7 (PR #17). The follow-up fetch at 11:20 CET supplied PR #18 (51793f3) and PR #16 (4419692). Both are ancestors of the updated candidate. The candidate preserves existing commit IDs. It does not rewrite the published base.

## Which versions run

| Source | Resolution |
| --- | --- |
| Week 1 through a5b325b | Calendar, kick-off, walk, grill, heist, music and Friday integration |
| 92fe50c and 40d51f4 | Ground and rental branches integrated in cc46b95 and 45506f0 |
| 2c1a754 | Playable courtyard, upgraded rental and route, Friday match and clock, corrected saves |
| 7bcdb4a | CDE files already integrated and extended in 913fdb8 |
| d03f526 | Use the later Riga audio player and release guards. The initial player corresponds to 6bfd8ce |
| 050d221 | Use the rebased intro models from 0a5aef8 and subsequent changes |
| 7022e96 and afad6d4 | Use the later terrain, flight and radio work in aedf0f3, 4b8235f and bd85f30 |
| c8500da and 563e255 | Keep the implemented stage and heist. The early prototypes and draft remain in history |
| 00a4e4f | Preserve the offline capture experiment in history. The demo uses the real-time intro |
| 6e4f7e2 | Include CI, pre-commit configuration and clean-checkout handling for the optional world bake locally |

The reconciliation commits c461540, a9845d8 and cb9eb11 record ancestry only. Their trees match 2c1a754. The separate CI integration d0b3e97 changes the tree. The pre-CI checkpoint is cb9eb11. Neither action changes a remote PR.

## Follow-up

Integrating the two upstream merge commits produced no further changes to the game tree. The December 10 German review in 8993057 covers the older 3836a57 snapshot. Its proposal to skip the weekday investigation predates the full playthrough. The original stays in history for comparison. The first thirty seconds and the first rental remain useful playtest checkpoints.

## Verification

Compare the source tips against the proposed head with Git rev-list. The count of source commits outside the candidate must be zero. Check the PR diff against a freshly fetched upstream main before publication. Keep caches, local game assets, Blender studies, player saves and demo archives outside the Git history. Follow the release checks in DEVELOPMENT.md and the performance caveat in W1-INTEGRATION-AUDIT.md.
