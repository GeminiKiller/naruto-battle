# Naruto Battle: the plan

Fight with hand signs. Your camera reads your hands, you cast jutsu, and they fly at your rival.
It grows out of [Naruto Jutsu](https://github.com/GeminiKiller/naruto), which already reads nine signs.

## A fight

- A round lasts 60 seconds. The first to win two rounds wins the match.
- Each fighter has health and chakra. Every jutsu costs chakra, and chakra comes back by itself,
  or faster while you hold up a fist. A shuriken, thrown by pushing a fist forward, costs nothing.
- An attack takes one to two seconds to land. That is enough time to read it and answer.

**Attacks beat each other in a circle:** Water dragon > Fireball > Rasengan > Chidori > Water dragon.
When two attacks meet, the stronger one goes through and hits harder. Any other pair cancels out.
Each hand can make its own sign, so two jutsu can start at once. Three pairs of attacks become a
power combo: Blazing Rasengan, Thunder dragon and Storm Rasengan.

| Jutsu | What it does in a fight |
|---|---|
| Chidori, Rasengan, Fireball, Water dragon | Attacks, from quick and light to slow and heavy |
| Substitution | Dodges whatever lands in the next second, from behind too |
| Earth wall | Stops everything from the front for three seconds |
| Shadow clone | Two hits land on clones instead of you |
| Teleport | Dodges, and your next attack comes from behind: no counter, no clones |
| Sharingan | Shows your rival's next sign early and slows their attacks |
| Nine-tails cloak | Only at low health, once a round: hit harder, take less |

## Build order

1. **Fight a bot.** Done. A dark clone, made from your own camera picture, and three
   ninja with their own look and style. Easy, normal and hard. An introduction shows the game in six steps.
2. **Speed test** with live video from a second player, on phones. Open: it needs real devices. Add `&speed`
   to the address to see the numbers.
3. **Fight a friend by link.** Done. Two browsers connect directly with
   [Trystero](https://github.com/dmotz/trystero): free, no account, and it works from GitHub Pages.
   The video has a line of its own; where it does not arrive, single pictures go over the line of the fight.
4. **A small server on Cloudflare**, only if too many pairs cannot connect. It would relay the video
   and could match you with other players.

## Rules for the code

- `js/rules.js` knows the fight and nothing about cameras or drawing. In an online
  fight one player's browser runs it for both, and the other one repeats what it says.
- Everything runs in the browser. Against the bot, the video never leaves the device.
- Online play works with invite links only: your opponent sees you, cut out of your room.
- Whatever arrives from the other browser is checked before it is used.
- No clips or pictures from the series. Effects and sounds are drawn and made in code.

This is a fan project. It is free, and it is not connected to the makers of Naruto.
