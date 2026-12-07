[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/competitions/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/bagusin03/riverside-cup/rank.svg)](https://make.fun/competitions/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/bagusin03/riverside-cup/reward.svg)](https://make.fun/competitions/best-soccer-game-20261207-1600)

# Riverside Cup — Five-a-Side Football

An original five-a-side football game that plays offline in a desktop browser:
RED vs BLU under the lights, on a striped pitch with two goals, a reacting crowd,
and a cup to win in 2 minutes or first to 3 goals.

- **Pitch:** striped grass, halfway line and centre circle, penalty and six-yard
  boxes, corner arcs, and two goals with netting, between two stands of supporters.
- **Match:** kickoff, 2:00 clock, first to 3 wins the cup, goal celebrations with
  confetti and a jumping crowd, and a full-time screen with the final score,
  shot counts and restart.
- **Play:** move with WASD or arrows, pass with J or a mouse click (toward the
  cursor), hold K to charge a lofted shot, sprint with Shift. Your controlled
  player is ringed in gold; stamina drains when you sprint and recovers when you
  don't. Teammates make forward runs, opponents press in pairs and cut the lane,
  and both keepers track the ball, dive at shots and rush out in the box.
- **Sound:** everything is synthesised in code with WebAudio — kick thumps,
  referee whistles, pass ticks and a crowd roar after every goal. No samples.
- **Entrypoint:** `main.ts` (Node 22, stdlib only) copies `game/` and
  `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored
  make.fun library.
- **Screenshots:** `screenshots/` holds 4 real renders of the game's own code —
  kickoff, open play, a goal celebration and full time — staged with
  `?shot=start|play|goal|end&seed=1` and captured in desktop Chrome.

Everything in the game is original: the teams, the stadium, the rules and the
sounds were all made for this entry. No real players, no stock art, no borrowed
music or characters.

See the competition page on
[make.fun](https://make.fun/competitions/best-soccer-game-20261207-1600).
