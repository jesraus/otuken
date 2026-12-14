# Aevum performance review

Base commit `c110c9c57155e72f2c744bda3a2cfb9ca309a6a6` on codex-opt.

**The 10? frame-time goal remains unverified and is unlikely from these changes alone.** At the supplied 25 and 23 FPS, it would mean taking roughly 40 and 43.5 ms down to 4 and 4.35 ms. These edits reduce specific CPU costs. They do not reduce draw calls, triangles, shadow passes, or texture upload size.

## Measurements

Times below are milliseconds per operation, measured locally in Node 24.22.1 without CPU throttling. They compare the original methods with the edited methods on synthetic inputs. Machine load varied, so the medians are indicative. Do not add them together or extrapolate them to throttled Chrome FPS.

| Operation | Before | After | Change |
| --- | ---: | ---: | ---: |
| Fog, 32?32 changing on 256? map | 1.084 | 0.056 | 19.4? faster |
| Fog, 32?32 changing on 320? map | 1.890 | 0.0725 | 26.1? faster |
| Fog, all 256? tiles changing | 1.948 | 2.405 | 23% slower |
| Fog, all 320? tiles changing | 3.209 | 3.275 | 2% slower |
| Grid rebuild, 320?, 120 land units | 0.076 | 0.029 | 2.6? faster |
| Grid rebuild, 320?, 200 land units | 0.086 | 0.056 | 1.5? faster |
| Grid rebuild, 320?, 150 land units and 50 ships | 0.075 | 0.050 | 1.5? faster |
| Pose batch, 2,400 segment writes | 0.335 | 0.192 | 43% less time |

### Fog texture in src/render/renderer.js

Track changed byte spans per row and expand them by two tiles per axis in each pass. Cache the two horizontal sums and the first rounded image. Preserve the two integer divisions, edge clamps, fade steps and upload timing. At 1/16 or more active tiles, skip bookkeeping and refresh the whole cache.

The benchmark ran the actual fog update with a stub texture at 1/60 s, toggling a corner square between 0 and 2 every five frames. It alternated old and new order, dropped the first pair and took the median of 11 batches of 50 frames. Across 640 seeded frames at widths 7, 127, 256 and 320, including corner changes and dense resets, the blurred output matched byte for byte.

Risk is higher cost during widespread fades, including the regressions above. Widely separated changes in one row can invalidate the entire span. Extra storage is 3 bytes per tile plus 16 bytes per row, about 305 KiB at 320?. Stable fog still skips the blur.

### Ship separation in src/sim/game.js

Clear old ship ranges when clearing previously occupied cells. Build slices using the existing list of occupied cells. At 320? this avoids scanning 6,400 cells every simulation tick. Queries retain their row order and each slice retains unit order, so separation arithmetic stays in the same sequence.

The grid benchmark includes clearing, rebuilding the coarse unit grid and collecting ship slices. It excludes unit AI and movement. Timings are medians of 11 batches of 300 iterations. Compared ordered ship IDs for every cell after each of 40 movement and removal steps in each of six cases across 256? and 320? maps. All matched.

Risk is stale ranges if a future change bypasses the occupied-cell list. No path budget, math, AI decisions or save format changed.

### Instance matrices in src/render/entities.js

Both batch writers now copy the 16 entries of a Three.js matrix directly into the existing Float32Array. This avoids the general array-like conversion in TypedArray.set for ordinary JS arrays. A synthetic 200-unit workload with 12 posed segments each used the actual pushP method with preallocated buffers. The median covers 11 batches of 100 iterations. Float matrix and pose buffers matched exactly.

Risk is engine-dependent performance. This assumes the same fixed 16-element Matrix4 layout as the existing batch buffer. It does not affect the shaders or animation calculations.

## Profile and limits

A Node CPU sample of 900 ticks at 30 Hz on a 256 map with normal AI used 120 extra villagers and 23 extra houses, then a separate 100 vs 100 spearman attack-move. These were synthetic fixtures. With profiling, the edited simulation averaged 1.41 and 1.73 ms per tick respectively. In the city, _findPath took 185 of 1,831 self samples and _updateFog took 101. In battle, _findPath took 34 of 2,293, _updateUnit 179 and _updateFog 110. Multiple functions share the name update, so those samples cannot isolate AI. Existing route caching and path budgets were left intact.

The browser benchmark needs a local Three.js 0.160.0 distribution that was unavailable to the harness. No dependency was installed. There is no GPU profile, screenshot comparison, 7,500-tree measurement or end-to-end FPS result here. Trees already use instanced chunks and camera/shadow culling. I left geometry, lighting, shadows, materials and resolution unchanged to avoid unverified visual changes.

## Checks

All four required scripts passed on the baseline and after each optimization. The tutorial hash stayed **3688285170**. sim-smoke also printed its baseline warning that no quest completed.

- node test/determinism-test.mjs
- node test/tutorial-test.mjs
- node test/sim-smoke.mjs
- node test/data-check.mjs

Two additional checks failed on both the original and edited simulation. naval-transport-test.mjs line 29 dereferences a null shore position and naval-test.mjs line 112 dereferences a null water position. The latter passed its earlier fishing, transport, combat and save/load checks. Neither fixture was changed.

## Round 2

### Chrome A/B results

I ran the supplied `abtest.mjs` on port 9333 with the CPU throttled 4×. Each scene alternated the untouched server (5197) and this worktree (5198) twice. Each sample counts animation frames over 12 seconds. The last column divides the mean worktree FPS by the mean baseline FPS.

| Scene | 5197 FPS | 5198 FPS | Mean FPS before → after | Speedup |
| --- | ---: | ---: | ---: | ---: |
| City | 19.5 / 18.4 | 50.7 / 55.1 | 18.95 → 52.90 | 2.79× |
| Battle | 18.1 / 19.1 | 41.8 / 46.8 | 18.60 → 44.30 | 2.38× |

These are live game runs with seed 9131 and the original adaptive resolution. They are sensitive to browser load and to how far combat progresses. City ended with 122 units in every sample. Battle ended with 189 / 189 units on 5197 and 175 / 176 on 5198. The harness leaves the game's frame delta clamp in place, so a slower run can finish with more units alive.

### What changed

The first city CPU profile put 1,749 of 3,872 samples under the Three.js shadow pass. One frame made 570 render submissions across both passes, including 328 for shadows. The scene repeatedly switched shader variants and rebound instance attributes between chunks. Three's default `info.render` counters reset after the shadow pass, so I counted both passes separately with `renderBufferDirect` during profiling.

- `renderer.js` and `world-batches.js` keep editable tree and ground-cover chunks, then pack the visible instances by geometry separately for the camera and sun. The city went from 179 to 6 shadow submissions for those objects, with the same triangle totals. Changes in camera, lighting frustum, tree growth or felling, terrain, model loading and building footprints invalidate the relevant lists. Wind and fog still run every frame.
- Fixed scenery outside the map now uses a hierarchy of bounds over contiguous ranges. Only ranges entirely outside the camera are dropped. The remaining triangles and instances keep their source order.
- `static-batch.js` combines the world-space positions of opaque static shadow casters after their groups settle. Membership changes immediately restore the original casters. The camera keeps the original materials. Shadow resolution, filtering, light direction and update frequency are unchanged.
- `entities.js` stores human pivot data per vertex and submits both leg angles with the rest of each pose. This replaces repeated matrices for individual body parts with one instance per body. Tools, carried items, mounted units and unsupported rigs keep their separate paths.

### Verification and limits

In separate same-frame checks, the city camera pass went from 242 calls and 1,121,202 triangles to 120 and 588,598. Battle went from 197 and 935,460 to 74 and 391,076. These counters exclude shadows. I compared WebGL readbacks at fixed animation time with the original chunks, full scenery, original casters and separate unit segments restored. Both benchmark viewpoints matched byte for byte. Three tree tilt and scale states also matched. For the 84-unit parity scene from `test/render-bench.mjs`, a first comparison that called the full game renderer again between draws showed a larger discrepancy. I repeated it without another scene update, repacking all unit segments in the same order, with high and low quality at three camera angles. The largest difference in that controlled check was one level in an 8-bit color channel. Even repeated draws of the same path varied by that much. No visible difference was apparent from the measurements. These spot checks cannot guarantee pixel identity for every possible scene.

The tradeoff is extra memory for packed instances, source scenery buffers, merged body geometry and shadow positions. A combined shadow group can submit extra offscreen triangles near the shadow boundary. The benchmark measures settled scenes, so it does not establish the same speedup while panning, loading models or rebuilding a town. No simulation code, benchmark settings, dependencies, audio or UI files changed in this round.

All four required checks passed with Node 24.22.1. The tutorial hash stayed `3688285170`. The smoke test printed its existing no-quest warning.

- `node test/tutorial-test.mjs`
- `node test/determinism-test.mjs`
- `node test/sim-smoke.mjs`
- `node test/data-check.mjs`

## Round 3

Final `abtest.mjs` runs on Chrome port 9333 at 4× CPU throttling, with two 12-second samples per server per scene.

| Scene | 5197 FPS | 5198 FPS | 5198 mean | Speedup vs 5197 |
| --- | ---: | ---: | ---: | ---: |
| City | 15.0 / 16.3 | 30.7 / 40.8 | 35.75 | 2.28× |
| Battle | 14.7 / 16.8 | 40.9 / 41.5 | 41.20 | 2.62× |

Battle cleared 40 FPS in both samples. City cleared it in the second sample only. The first city pair overlapped with the Node checks, so the impact of background load is uncertain.

Kept terrain and settled static batching, empty-draw skipping, separate instanced shadow materials and scenery culling improvements. Restored Round 2 unit updates and animation. Same-frame checks preserved triangle totals at six viewpoints. Small pixel differences also occurred on repeat draws. All four required tests passed, with tutorial hash `3688285170` and the existing smoke-test warning about no completed quest.
