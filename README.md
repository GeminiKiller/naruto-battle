# Naruto Battle

Fight a dark copy of yourself with hand signs. Your camera reads your hands, and your jutsu fly across the page.

## Play

Open the page in Chrome, Edge or Safari, press **Fight**, and allow the camera. Hold still for a moment while your shadow copies you, then make a sign and hold it for about half a second.

To run it on your own computer, download this folder and double-click `index.html`. It needs the internet once per visit, to load the hand tracker.

New to the signs? Press **Practise the signs** and hit a log until you know all nine.

## The four attacks

Each one beats the next, and the last one beats the first. When two attacks meet, the stronger one goes straight through.

**Water dragon → Fireball → Rasengan → Chidori → Water dragon**

| Attack | Sign | One hand, on a phone |
| --- | --- | --- |
| Water dragon | Three fingers up | same |
| Fireball | Two fingers of each hand, tips touching | One finger up |
| Rasengan | Open palm | same |
| Chidori | Index and little finger up | same |

## The five tricks

| Trick | Sign | What it does |
| --- | --- | --- |
| Substitution | Thumbs up | Dodges whatever hits you in the next second |
| Shadow clone | Cross two fingers of each hand (phone: two fingers, sideways) | Your clones take the next two hits |
| Teleport | Two fingers up | You are behind your rival, and only a dodge can stop your next attack |
| Sharingan | Thumb and index make a ring | You see the rival's next sign, and its attacks are slower |
| Nine tails | Raise a fist | You hit harder and get hurt less. Only when your health is low, once a round |

Attacks and most tricks cost chakra, the blue bar. It comes back by itself. A round lasts 60 seconds, and two rounds win the match.

No hands free? Tap a card, or press 1 to 9. It takes just as long as the sign.

## Your camera

The video stays on your device. Nothing is recorded or sent. The hand tracker (MediaPipe) is downloaded and runs in your browser. The copy your shadow is made of is thrown away when you close the page.

## Coming next

Fighting a friend through a link. See [PLAN.md](PLAN.md).

## For developers

No build step: plain scripts in `js/`, loaded in order by `index.html`.

- `rules.js` is the fight itself, without any drawing. `bot.js` plays it.
- `camera.js` finds you and your hands. `seals.js` turns hands into signs.
- `shadow.js` is the rival's body, `arena.js` the attacks between the panels, `effects.js` and `jutsu.js` everything inside a panel.
- `battle.js` ties it together.

`node test/balance.mjs 300` plays thousands of matches and prints who wins at each level.

## Fan project

A free fan project, not connected to the makers of Naruto. All drawings, effects and sounds here are made by code. The fonts are Dela Gothic One and M PLUS 1p, under the [Open Font License](css/OFL.txt).
