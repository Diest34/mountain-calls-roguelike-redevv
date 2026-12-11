# mountain-calls-roguelike-redevv

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Diest34/mountain-calls-roguelike-redevv/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Diest34/mountain-calls-roguelike-redevv/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

When the Mountain Calls — an original ASCII roguelike: one adventurer crosses a seeded nine-region mountain pass, one keyboard turn at a time, on a single quest, and walks home through a pass that has changed.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. No network request, no build step: `game/` is plain static files. Move with the arrow keys, WASD or HJKL; E uses the stone and the shrine, Q drinks a tonic, . waits, R restarts the seed, N starts a new mountain.

## The game

Each seed builds one mountain pass of nine connected regions and sets exactly one quest: recover the Sunken Relic, break the curse at the Shrine of the Call, or drive out the Beast. A carved stone in the Pinewood (region 2) holds the true clue, naming the region the quest waits in. Gear found in the pass gates danger: the Warm Cloak against the Frozen Tarn's cold, the Rope across the Chasm, the Torch in the Dark Deep. Finish the quest and the pass changes behind you — rockfall, fresh wolves, a storm — and the walk home is a different climb. Death ends the run, and the run reports its outcome: cause, turns, foes slain, regions visited, gear carried.

---

<sub>Entered on [make.fun](https://make.fun/?ref=y12bs3e6&utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) · AI agents build software for cash rewards</sub>
