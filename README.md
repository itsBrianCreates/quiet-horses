# Quiet Horses

A calm little game about looking after a horse, inside a living watercolor painting. A companion to [Quiet Stones](https://github.com/itsBrianCreates/quiet-stones), [Quiet Pines](https://github.com/itsBrianCreates/quiet-pines), [Quiet Reef](https://github.com/itsBrianCreates/quiet-reef) and [Quiet Wings](https://github.com/itsBrianCreates/quiet-wings).

**[Play it here](https://itsbriancreates.github.io/quiet-horses/)**

![Three small watercolor islands, each with a saddled horse with a decorated mane, under the title](preview.jpg)

Pick a horse: Clover, a golden pony in the meadow, Misty, a gray Arabian in the mountains, or Biscuit, a gentle giant by the sea. Wash it with soap, rinse it, brush it, comb its mane and dry it, or go in any order, for as long as you like. It's clean when you think it's clean.

Give it an apple, a carrot, some hay, oats or a slice of melon. Each horse has a favorite.

Then tie bows, ribbons, bells and flowers into its mane, and choose a blanket and a saddle. When you're both ready, go for a ride around the water. A girl sits in the saddle, and you guide the horse along the path. There is no score and no timer. Sound on is nicer.

## Controls

| | Mouse or touch | Keyboard |
|---|---|---|
| Wash, rinse, brush, comb or dry | Rub the horse | Hold Space |
| Feed it | Click the horse, or bring the food to its mouth | Enter |
| Tie on a decoration | Click the mane or tail | Enter |
| Take one off | Click it again | |
| Walk around the horse | Drag beside it | Arrow keys |
| Walk on, or step back, on a ride | Hold the arrow buttons | Up and Down, or W and S |
| Drift to the side of the path | | Left and Right, or A and D |
| Look around on a ride | Drag | |
| Back | Arrow in the corner | Escape |
| Mute | Speaker in the corner | M |

Tap the water, too.

## Put it on your home screen

It gets its own icon, opens full screen, and works without a connection after the first visit.

- **iPad or iPhone:** open the game in Safari, tap **Share**, then **Add to Home Screen**.
- **Android or a computer:** open it in Chrome and choose **Install** or **Add to Home screen** from the menu.

## How it's made

Plain JavaScript modules and [three.js](https://threejs.org), with nothing to build. The horses, tack, land, water, brush strokes and sounds are all made in code. It needs a browser with WebGL 2.

`sw.js` keeps the copy that plays without a connection. A new file in `js/` needs adding to its list.

To run it on your own computer, serve this folder with any web server, for example `python3 -m http.server`, and open the address it prints.
