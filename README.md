# Naruto Battle

Fight a friend, a dark copy of yourself, or one of three ninja, with hand signs. Your camera reads your hands, and your jutsu fly across the page.

**Play it: https://geminikiller.github.io/naruto-battle/**

## Play

Open the page in Chrome, Edge or Safari, choose a rival, press **Fight**, and allow the camera. Make a sign and hold it for about half a second.

To run it on your own computer, download this folder and double-click `index.html`. It needs the internet once per visit, to load the hand tracker.

New here? **How to play** shows you the game in six small steps, and your rival waits for you. **All signs** lets you practise every sign on a log. **Rules** explains what beats what and what saves you.

## Your rivals

| Rival | How it fights |
| --- | --- |
| Shadow | A dark copy of you, made from your own camera picture. It can do everything |
| Ember | Fireball after fireball, and power combos. Rarely defends |
| Tide | Gathers chakra behind a wall, then sends the Water dragon |
| Volt | Fast: Chidori, shuriken, and suddenly right behind you |

Each of them fights on Easy, Normal and Hard.

## Chakra

Every jutsu costs chakra, the blue bar. It comes back by itself, and almost three times as fast while you **hold up a fist**. Your other hand has to rest meanwhile, you get hurt more, and any hit breaks your focus.

**Out of chakra?** Push your fist at the camera, fast: that throws a **shuriken**. It costs nothing and does little harm, and every jutsu brushes it aside. But it breaks the focus of a rival who gathers chakra.

## Fight a friend

1. Press **Fight a friend** and allow the camera.
2. Send the link, or let your friend scan the code with a phone.
3. The fight starts by itself as soon as both of you are there.

There is no account and nothing to install. You see each other live, cut out of your rooms and put into the scene. If one of you switches to another tab, the fight waits. If one of you leaves, the same link brings you back together.

**You do not see your friend?** Reload the page on both sides, so that both have the newest version. When the video does not get through, the game sends single pictures instead, a few seconds later.

**It does not connect?** The two browsers talk directly, and some networks do not allow that, mostly in offices and on some mobile networks. Try the same Wi-Fi, or another network.

**It is slow?** Add `&speed` to the end of the address (`#speed` if there is no `#` yet) and reload: a line at the top shows how fast your device and the connection are, and whether your friend's video arrives.

## The four attacks

Each one beats the next, and the last one beats the first. When two attacks meet, the stronger one goes straight through. Any other two cancel out. The arrows between the cards show the order, and a short line in the corner tells you what just happened: what beat what, and how a hit was avoided.

**Water dragon → Fireball → Rasengan → Chidori → Water dragon**

| Attack | Sign | One hand, on a phone |
| --- | --- | --- |
| Water dragon | Three fingers up | same |
| Fireball | Two fingers of each hand, tips touching | One finger up |
| Rasengan | Open palm | same |
| Chidori | Index and little finger up | same |

## Two at once, and power combos

Each hand can make a sign of its own, and both jutsu start together: two attacks, or an attack from behind your wall. For a fireball with one hand, raise your index finger.

Seven pairs become one big attack. It goes through every single attack, and a wall or a toad only takes half of it, so dodge. Two power combos cancel out. A trick that goes into a combo is used up.

| Power combo | One hand | The other hand | What it does |
| --- | --- | --- | --- |
| Twin Rasengan | Open palm | Open palm | The easiest one |
| Storm Rasengan | Open palm | Index and little finger up | Cheap and quick |
| Blazing Rasengan | Open palm | One finger up | Hits hard |
| Wind star | Open palm | Two fingers, sideways | Cuts straight through a wall |
| Black fire | One finger up | Thumb and index make a ring | Goes on burning for five seconds |
| Toad fire | One finger up | Thumb and little finger out | The toad adds its oil to your fire |
| Thunder dragon | Index and little finger up | Three fingers up | The hardest hit of all |

## The seven tricks

| Trick | Sign | What it does |
| --- | --- | --- |
| Substitution | Thumbs up | Dodges whatever hits you in the next second, from behind too |
| Earth wall | Thumbs down | Stops everything from the front for three seconds |
| Shadow clone | Cross two fingers of each hand (phone: two fingers, sideways) | Your clones take the next two hits from the front. A dragon takes both at once |
| Teleport | Two fingers up | You are behind your rival, and only a dodge can stop your next attack |
| Sharingan | Thumb and index make a ring | You see the rival's next sign, and its attacks are slower |
| Toad | Thumb and little finger out | It swallows the next attack from the front and spits it back. It waits for three seconds |
| Nine tails | Hold up a fist | You hit harder and get hurt less. Only when your health is low, once a round. After that, a fist gathers chakra again |

A round lasts 60 seconds, and two rounds win the match.

No hands free? Tap a card, or press 1 to 9, 0 for the fist, T for the toad and the space bar for a shuriken. It takes just as long as the sign. A second card goes to the other hand, and two taps on Rasengan make the twin.

On a phone the cards are small and lie on the sides of your picture. The button under the X puts them below it, where they are bigger and show their cost, or hides them.

## Your camera

**Against your shadow or another ninja** the video stays on your device. Nothing is recorded or sent. The hand tracker (MediaPipe) is downloaded and runs in your browser. The copy your shadow is made of is thrown away when you close the page.

**Against a friend** your picture goes straight to their browser, encrypted, and only the part with you in it: your room is painted black before it leaves. Nobody sends sound. Three things to know:

- As in every direct call, your friend's browser learns your network address.
- To find each other, the browsers leave scrambled notes at public relays (the Nostr network) and ask Google and Cloudflare for their own network address. The relays see neither your picture nor your fight.
- Whoever has the link can join, so send it only to the person you want to fight. A third visitor is turned away. Every fight you start gets a new link.

## For developers

No build step: plain scripts in `js/`, loaded in order by `index.html`.

- `rules.js` is the fight itself, without any drawing. `bot.js` plays it.
- `camera.js` finds you and your hands. `seals.js` turns hands into signs.
- `mirror.js` is one fight on two devices: one browser runs the rules, the other repeats what it says. `online.js` is the line between them, `friend.js` the picture that goes across.
- `rivals.js` draws the three ninja, `shadow.js` moves the rival's body, `arena.js` the attacks between the panels, `effects.js` and `jutsu.js` everything inside a panel.
- `battle.js` ties it together.

`node test/balance.mjs 300 ember` plays thousands of matches against one rival and prints who wins at each level. `node test/mirror.mjs` plays fights over a pretend slow line, checks that both sides see the same, and throws broken messages at it.

## Fan project

A free fan project, not connected to the makers of Naruto. All drawings, effects and sounds here are made by code. The fonts are Dela Gothic One and M PLUS 1p, under the [Open Font License](css/OFL.txt). The connection is made with [Trystero](https://github.com/dmotz/trystero) and the QR code with [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator), both under the MIT licence ([texts](js/lib/LICENSES.txt)) and stored in `js/lib`.
