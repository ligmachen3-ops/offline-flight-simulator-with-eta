# Offline flight simulator with ETA

Type your flight number and see where your plane is on a 3D Earth, what you're flying over, and when you'll land. No internet needed.

## Use it

1. Open `index.html` in a browser.
2. Type your flight number, like `BA 117`.
3. Check the route, then add the departure time from your ticket.
4. Press **Start flight**.

Your position is an estimate from your departure time and the straightest route. **We just took off**, your ticket's arrival time and **Use GPS** make it more accurate.

## Change it

The code is in `src/`. After a change, run `python3 src/build.py` to rebuild `index.html`, then `node tests/test.mjs`. If the app is already on phones, also raise the number in `NAME` in `sw.js` so they pick up the new version.

## Credits

- Flight numbers, airlines and airports: [Virtual Radar Server standing data](https://github.com/vradarserver/standing-data) (CC0)
- Map shapes and cities: [Natural Earth](https://www.naturalearthdata.com/) (public domain)
- Earth images: NASA, via [three-globe](https://github.com/vasturiano/three-globe)
- Typeface: B612 (SIL Open Font License, in `src/assets/B612-LICENSE.txt`)
