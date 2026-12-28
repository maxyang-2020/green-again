# Green Again

[繁體中文](README.md)

**Drive an excavator, dig the garbage away one scoop at a time, and bring a whole mountain back to life.**

### [▶ Play in your browser](https://maxyang-2020.github.io/green-again/?lang=en)

Works on computers, phones and tablets. Free, with nothing to install.

![The title screen of Green Again](docs/images/title-en.jpg)

## The game

A mountain lies buried under garbage. Clear it with your excavator, sell each load at the recycling station, and upgrade your machine to work your way up. Where the ground is clean, grass, flowers and trees grow back, the stream runs clear, and animals return.

| Before | After |
| --- | --- |
| ![The foot of the mountain, covered in garbage](docs/images/before-en.jpg) | ![The same place with grass and trees](docs/images/after-en.jpg) |

Along the way you dig up 15 treasures and meet companions such as an otter, a macaque and bees. At the top, a giant garbage monster is waiting.

## What you learn

The game is built around three questions: **where garbage goes, how things are recycled, and why animals need a mountain that is connected.**

### A fact with every treasure

Everything you find goes to the Mountain Museum. Each piece has a short story and a fact you can use in daily life.

![A pendulum clock in the museum, with its fact](docs/images/museum-en.jpg)

| Topic | What the game tells you |
| --- | --- |
| Old appliances | In Taiwan, a shop that sells you a new TV must take the old one for free. Never take an old fridge apart: its cooling gas pollutes. |
| Battery safety | A lithium battery crushed in a garbage truck can start a fire. Recycle batteries separately. |
| Saving energy | Making things from recycled aluminum takes about 90% less energy than starting from ore. |
| Electronic waste | The world threw away 62 million tonnes of electronics in 2022. Only 22.3% is documented as properly recycled. |
| Plastic | "A plastic bottle takes 450 years to break down" is an estimate. Nobody has measured it. |

### Six animals to meet

Dig open a wildlife way, and animals cut off by the garbage can cross with their young. You can read about every animal you have met again in the museum.

| Leopard cat | Formosan black bear | Formosan serow |
| --- | --- | --- |
| ![Leopard cats on a wildlife way](docs/images/cat-en.jpg) | ![Black bears on a wildlife way](docs/images/bear-en.jpg) | ![Serows on a wildlife way](docs/images/serow-en.jpg) |
| An endangered wild cat of the low hills. Roads cut its home apart, and crossing them is dangerous. | Over 80% of its food is plants. It spreads seeds through the forest as it walks. | The only wild member of the cattle family in Taiwan. It can walk on steep rock. |

The other three are the Eurasian otter, the Formosan macaque and bees.

![The museum collection and its animals](docs/images/album-en.jpg)

### Questions to talk about afterwards

For families and classrooms:

1. What did you throw away lately that could have been repaired, given away or recycled?
2. If a road cuts through an animal's home, how could we help it cross?
3. Which area changed the most once it was clean? Why were the animals not there from the start?

> Sources are listed in [docs/FACTS.md](docs/FACTS.md). The facts were compiled from search summaries of public sources, and a few are general knowledge. No expert has reviewed them yet, so please check them before using the game for formal teaching.

## Controls

| Computer | Action |
| --- | --- |
| `W` `A` `S` `D` | Drive |
| `Q` `E` | Turn the cab |
| `Space` | Dig (hold) |
| `F` | Unload at a station |
| `U` | Upgrades |
| `B` | Mountain Museum |
| Scroll | Zoom |

On phones and tablets: drag to drive, use the buttons at the bottom right to dig and unload, and pinch to zoom.

You can switch between Chinese and English on the title screen or in the menu. Your progress is saved in your browser.

## For developers

Built with Three.js, TypeScript and Vite. All models and sounds are made by code, with no outside assets.

```sh
npm install
npm run dev      # http://127.0.0.1:5188, add ?debug for the debug functions in window.__tm
npm test
npm run build    # makes dist/還山.html, a single file you can open with a double click
```

`dist` is build output and is not in this repository: run `npm run build` to create it. `sh tools/pages.sh` builds the game and updates the online version.

| Folder | Contents |
| --- | --- |
| `src/contracts` | Shared interfaces between game rules and rendering |
| `src/game`, `src/input`, `src/storage`, `src/audio` | Game rules, numbers (`tuning.ts`), controls, saves, sound |
| `src/levels`, `src/render`, `src/ui` | Level, 3D scene, interface |
| `src/i18n.ts` | All Chinese and English texts |
| `tools` | Screenshots, performance checks, publishing |
| `docs` | [Design](docs/DESIGN_RICHNESS.md) (Chinese), [sources](docs/FACTS.md) and other notes |
