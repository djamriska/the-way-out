# The Way Out

A team trivia race through first-person tunnels. The TV shows the race, and everyone plays on their phone.
It is all static files: no server code, no build step, no accounts.

## Put it on GitHub Pages (easiest for guests)
1. Make a new public repository and upload everything in this folder. Keep the folders `js` and `vendor`.
2. In the repository, go to Settings, then Pages. Under "Deploy from a branch", choose `main` and `/ (root)`, then Save.
3. After a minute or so, open the address it shows on the computer connected to your TV.

## Or run it at home
In this folder, run `python3 -m http.server 8080`, then open `http://<that computer's home network address>:8080`.
Don't use `localhost` or a Tailscale address: guests' phones can't open those.

## Playing
Open the page on the TV computer. Phones scan their team's code. Each player locks a subject. Press Start.
Players take turns: one person has control for each question, then the next person. In a fight, control passes on every few hits.
Keep the game tab in front on the TV computer, because the race runs inside that tab.

## Changing things
- Questions: edit `questions.csv`. A new name in the first column becomes a new subject. Keep all six columns filled.
  On a public repository, anyone can read this file, so leave out anything private about your friends.
- Timers, money, bandits: the `SETTINGS` block at the top of `js/game.js`.

## How phones connect
Phones link directly to the TV's browser using PeerJS. Its free public server introduces them, so you need internet.
Some guest wifi networks block devices from seeing each other. If phones can't connect, use the main wifi.
To use your own PeerServer, add `?broker=host:port` to the address.

Uses three.js, PeerJS, and qrcode-generator, all MIT licensed.
