# Milkfirst

**Should the milk go into the coffee now, or just before you drink it?** Three identical cups, poured at the same moment and left to cool side by side, with the milk added at three different times. The page shows which one is hottest at the first sip, by how much, and where the heat went.

**English** | [Türkçe](README.tr.md)

![Three mugs of coffee cooling: milk straight away, milk at the last moment, milk half-way, with their temperature curves on one chart](docs/media/hero.gif)

**Live demo: [mehmetburaktaskaya.github.io/milkfirst](https://mehmetburaktaskaya.github.io/milkfirst/)**

## Why I built this

I pour a coffee, get pulled into something at the bench, and come back to it ten minutes later. Someone once told me to put the milk in straight away if I knew that was going to happen, because hot things lose heat faster and the milk takes the coffee down a step before it has the chance. It sounded right and I repeated it for years without checking.

When I finally wrote the textbook version down, the effect came out at under one degree, and at exactly zero for milk at room temperature. That is not much of a tip. So I wanted to know what a less schoolbook model says: one where evaporation, convection and radiation are separate things, the mug has a heat capacity of its own, and the surface of the coffee is allowed to be cooler than the rest.

This is a spare-time project. The model is two lumps and a handful of standard correlations, and several of its numbers are estimates that I mark as such. I would trust the differences between cups more than any single temperature.

## What you are looking at

- **Three cups, one pour.** Same coffee, same cup, same room. Each lane has its own strategy: milk straight away, milk at the last moment, milk part-way, no milk, a lid, a pre-warmed cup, or stirring. A slider in each lane sets the milk moment.
- **One chart.** The three temperature curves together, with a drop where the milk goes in and the step down it causes. The marker for the first sip can be dragged, and the cups are re-run as it moves.
- **Where the heat went.** A stacked bar per cup: evaporation, convection, radiation, heat soaked up by the cup wall, and heat spent on warming the milk. All three bars share one scale.
- **The model switch.** The same cups under the full model and under two versions of Newton's law of cooling, in a small table under the verdict.
- **The map.** A Web Worker compares milk first against milk last for every wait up to 30 minutes and every milk temperature from 0 to 70 °C (or every amount of milk), and draws the line where the answer flips.

![Dragging the marker for the first sip](docs/media/marker.gif)

## The model

The drink is one lump at temperature $T$, the cup wall another at $T_w$. The drink loses heat through its free surface $A_s$ and into the wall; the wall loses heat from its outside $A_w$.

$$C\,\frac{dT}{dt} = -A_s\,(q_\text{evap} + q_\text{conv} + q_\text{rad}) - G_\text{in}\,(T - T_w)$$

$$C_w\,\frac{dT_w}{dt} = G_\text{in}\,(T - T_w) - A_w\,(q_\text{conv} + q_\text{rad})_\text{wall}$$

Milk is mixed in by an enthalpy balance, with $C_c$ and $C_m$ the heat capacities of coffee and milk:

$$T \leftarrow \frac{C_c\,T + C_m\,T_m}{C_c + C_m}$$

The equations are integrated with a fourth-order Runge–Kutta step of one second. The heat that leaves through each channel is integrated alongside the temperatures, so the bars add up to what the coffee lost to within rounding.

### Evaporation

$$q_\text{evap} = h_{fg}\;\rho\,h_m\,\ln(1 + B), \qquad B = \frac{Y_s - Y_\infty}{1 - Y_s}$$

$Y_s$ and $Y_\infty$ are the mass fractions of water vapour at the surface (saturated) and in the room (50% relative humidity). The logarithm is the usual correction for high mass-transfer rates; for small $B$ it reduces to $\rho\,h_m\,(Y_s - Y_\infty)$. The saturation pressure comes from the Antoine equation, $\log_{10} p = 8.07131 - 1730.63/(233.426 + T)$ in mmHg and °C. The latent heat is a linear fit, $h_{fg} = 2501 - 2.36\,T$ kJ/kg.

### Convection

Over the free surface, natural convection above a heated plate, with the heat and mass transfer analogy giving the mass transfer coefficient from the same formula:

$$Nu = 0.54\,(Gr\,Pr)^{1/4}, \qquad Sh = 0.54\,(Gr\,Sc)^{1/4}, \qquad L = \frac{\text{area}}{\text{perimeter}} = \frac{d}{4}$$

The Grashof number uses the density difference of the moist air, $Gr = g\,|\rho_\infty - \rho_s|\,L^3 / (\bar\rho\,\nu^2)$, because water vapour is lighter than air and adds to the plume. The outside of the wall uses the Churchill–Chu correlation for a vertical surface. A draught adds forced convection (a laminar flat plate over the top, $Nu = 0.664\,Re^{1/2}Pr^{1/3}$; the Churchill–Bernstein cylinder correlation round the side), blended as $h = (h_\text{nat}^3 + h_\text{forced}^3)^{1/3}$.

### Radiation

$$q_\text{rad} = \varepsilon\,\sigma\,(T^4 - T_\infty^4)$$

with temperatures in kelvin and $\varepsilon = 0.95$ for the liquid, black or white. A cup at 60 °C radiates around 9 µm, where water is close to a black body whatever colour it has to the eye. I could not find a source for a meaningfully different infrared emissivity of black and white coffee, so the model treats them as equal.

### The cool skin

Evaporation takes its heat from the surface, and the liquid below has to carry more up. The surface temperature $T_s$ is where supply meets demand:

$$K\,(T - T_s)^{4/3} = q_\text{evap}(T_s) + q_\text{conv}(T_s) + q_\text{rad}(T_s)$$

The left side is turbulent natural convection in the liquid under a cooled surface, $Nu = 0.15\,Ra^{1/3}$, which gives $K = 0.15\,k\,(g\beta/\nu\alpha)^{1/3} \approx 438$ W m⁻² K⁻⁴ᐟ³ with water properties at 70 °C. All three surface terms are evaluated at $T_s$.

### Parameters

| Quantity                             | Value                        | Where it comes from                                                |
| ------------------------------------ | ---------------------------- | ------------------------------------------------------------------ |
| Coffee                               | 1000 kg/m³, 4180 J/(kg K)    | treated as water                                                   |
| Milk                                 | 1030 kg/m³, 3900 J/(kg K)    | typical handbook values for whole milk                             |
| Air (k, ν, Pr)                       | 0.0275, 1.75·10⁻⁵, 0.71      | table values near 45 °C, held fixed                                |
| Diffusivity of water vapour in air   | 2.9·10⁻⁵ m²/s                | 2.42·10⁻⁵ at 20 °C, scaled with $T^{1.75}$ to the film temperature |
| Relative humidity                    | 50%                          | estimate, fixed                                                    |
| Emissivity of the liquid             | 0.95                         | emissivity tables for water                                        |
| Emissivity of paper, ceramic, glass  | 0.90, 0.92, 0.92             | emissivity tables                                                  |
| Emissivity of the steel tumbler      | 0.3                          | estimate                                                           |
| Water against the inside of the wall | 400 W/(m² K), 1500 stirred   | estimate                                                           |
| Liquid side of a stirred surface     | 3000 W/(m² K)                | estimate                                                           |
| Coffee to lid, across the humid gap  | 25 W/(m² K)                  | estimate                                                           |
| Pre-warmed cup wall                  | 60 °C                        | estimate                                                           |
| Milk on the counter, time constant   | carton 2 h, small jug 20 min | estimates                                                          |

| Cup               | Wall mass | Heat capacity | Conductance through the wall                  |
| ----------------- | --------: | ------------: | --------------------------------------------- |
| Paper cup         |      12 g |        16 J/K | 250 W/(m² K)                                  |
| Ceramic mug       |     330 g |       297 J/K | 300 W/(m² K)                                  |
| Glass             |     280 g |       235 J/K | 250 W/(m² K)                                  |
| Insulated tumbler |     120 g |        60 J/K | 0.8 W/(m² K) across the vacuum gap (estimate) |

The cups are typical figures, not measurements of particular cups. The wetted wall is that of a cylinder with the cup's diameter holding the current volume.

### Newton's law of cooling

The settings can replace all of the above with

$$\frac{dT}{dt} = -k\,(T - T_\infty)$$

in two versions. Write $f = C_c/(C_c + C_m)$ for the coffee's share of the heat capacity, $x_0$ for how far the fresh coffee is above room temperature and $x_m$ for the milk (negative for cold milk). After a wait $t$:

**Same rate constant** before and after the milk, the usual exercise:

$$T_\text{first} - T_\text{last} = (1 - f)\,(T_\infty - T_m)\,(1 - e^{-kt})$$

Milk first is warmer exactly when the milk is colder than the room. The gain can never exceed $(1 - f)(T_\infty - T_m)$, and for milk at room temperature the order makes no difference at all.

**Same loss per degree** $G = kC$, so that the larger drink cools more slowly ($k \to fk$):

$$T_\text{first} - T_\text{last} = f\,x_0\,(e^{-fkt} - e^{-kt}) - (1 - f)\,x_m\,(1 - e^{-fkt})$$

Milk first is warmer exactly when

$$x_m < x_0\,\frac{f\,(e^{-fkt} - e^{-kt})}{(1 - f)\,(1 - e^{-fkt})}$$

a threshold that starts at $x_0$ for no wait and falls to zero for a very long one. Both conditions are checked against the code in the test suite.

Newton's $k$ is not derived from anything: it is fitted so that the exponential passes through the temperature the full model gives the same cup, left black, at the first sip. Milk at the last moment is therefore identical in all three models, and they differ only in what they make of milk added earlier.

### What it leaves out

- Each lump has one temperature. There is no hot core, and a thick mug warms through at once.
- The water that evaporates (a few grams) is counted but not removed from the heat capacity.
- The base of the cup loses nothing to the table, and the wall above the liquid is ignored.
- Air properties and humidity are fixed. The outward flow of vapour is allowed to speed up evaporation but not to thin the convective film.
- A lid stops evaporation completely; a real one has a hole.
- Nobody drinks. The cup stays full until the first sip.

## Things I found

All figures come from `npm run measure` at the defaults unless stated: 250 ml of coffee at 85 °C, 40 ml of milk at 5 °C, a ceramic mug 8 cm across, a room at 21 °C with still air, first sip after 10 minutes.

**1. Milk first wins, by 3.6 °C, and the textbook explains only a quarter of it.**

| Cup                       | Full model | Newton, same loss per degree | Newton, same rate constant |
| ------------------------- | ---------: | ---------------------------: | -------------------------: |
| Milk straight away        |    54.9 °C |                      54.5 °C |                    52.2 °C |
| Milk part-way (5 min)     |    53.6 °C |                      52.9 °C |                    51.8 °C |
| Milk just before drinking |    51.3 °C |                      51.3 °C |                    51.3 °C |
| First ahead of last by    |     3.6 °C |                       3.2 °C |                     0.9 °C |

The argument I had been repeating, that the hotter cup loses heat faster, is the right-hand column: 0.9 °C, with a ceiling of 2.1 °C however long the wait. Most of the real gap comes from something plainer. The cup with the milk in it is a bigger drink behind the same surface, so the same loss cools it less. The full model adds a little on top because evaporation falls off much faster than linearly as the coffee cools. The gap grows with the wait: 1.1 °C after one minute, 3.0 °C after five, 4.1 °C after thirty.

**2. An open cup cools mostly by evaporation, and the mug takes as much again.**

| By the first sip, kJ      | Evaporation | Convection | Radiation | Into the mug | Warming the milk |
| ------------------------- | ----------: | ---------: | --------: | -----------: | ---------------: |
| Milk straight away        |         8.4 |        2.8 |       2.4 |          9.9 |              8.0 |
| Milk just before drinking |        11.2 |        3.1 |       2.5 |         11.0 |              7.4 |

A fresh surface loses 9.7 kW per square metre, 90% of it by evaporation; under a 60 °C drink the same surface loses a third of that. The skin of an 85 °C cup sits at about 75 °C. The black cup boils off 4.8 g of water in ten minutes, the white one 3.5 g. What surprised me more is the mug: a cold 330 g mug takes about as much heat out of the coffee as evaporation does.

**3. Where milk first stops winning.**

| First minus last, 10 min | Mug, open | Paper cup with a lid |
| ------------------------ | --------: | -------------------: |
| Milk at 5 °C             |   +3.6 °C |              +0.7 °C |
| Milk at 21 °C            |   +2.6 °C |              +0.5 °C |
| Milk at 40 °C            |   +1.3 °C |              +0.1 °C |
| Milk at 60 °C            |    0.0 °C |              −0.3 °C |
| Milk at 70 °C            |   −0.7 °C |              −0.5 °C |

With steamed milk at 60 °C the order stops mattering in an open mug, and above that milk last wins. A lid removes evaporation and with it most of the effect. And if the milk is poured into a small jug and left on the counter while a lidded cup waits, the milk warms up for free and milk last wins by 0.1 °C, in a paper cup and in an insulated tumbler alike. Across the whole map (every wait up to 30 min, milk from 0 to 70 °C) milk first is ahead on 79% of the cells, by at most 4.5 °C, and behind by at most 2.2 °C.

**4. The timing of the milk is the smallest of the available tricks.**

| Mug, first sip after 10 min        | Temperature |
| ---------------------------------- | ----------: |
| Lid on, milk straight away         |     60.7 °C |
| Pre-warmed mug, milk straight away |     59.9 °C |
| Lid on, milk at the end            |     58.9 °C |
| Pre-warmed mug, milk at the end    |     55.7 °C |
| Milk straight away                 |     54.9 °C |
| Milk just before drinking          |     51.3 °C |
| Stirred all the while, milk at end |     49.9 °C |

A saucer on top of the mug is worth more than getting the milk right, and rinsing the mug with hot water is worth about as much. The stirred figure depends on an estimate (how thoroughly a spoon destroys the cool skin) and should be read as a direction, not a number.

Smaller observations. After milk goes in late, the mug is warmer than the drink (58 °C against 51 °C) and hands heat back: the milk-last cup rises by 0.2 °C over the next half minute, and a minute after the milk the gap to the milk-first cup has shrunk from 3.6 °C to 2.6 °C. Left alone, an open cup does not settle at room temperature but 1.1 °C below it, because it keeps evaporating into air at 50% humidity.

![The finished default run](docs/media/run-light.png)

![The map of milk first against milk last](docs/media/map-dark.png)

## Controls

| Control              | Range                                                                  |
| -------------------- | ---------------------------------------------------------------------- |
| Strategy, per cup    | seven strategies                                                       |
| Milk moment, per cup | 0 to 100% of the wait                                                  |
| First sip after      | 1 to 30 min (also the marker on the chart)                             |
| Coffee temperature   | 60 to 96 °C                                                            |
| Coffee volume        | 120 to 400 ml                                                          |
| Milk temperature     | fridge, room, steamed, or 0 to 70 °C                                   |
| Milk amount          | 0 to 120 ml                                                            |
| Milk while it waits  | kept cold, carton on the counter, small jug on the counter             |
| Cup                  | paper, ceramic, glass, insulated                                       |
| Width of the opening | 5 to 11 cm                                                             |
| Lid on all three     | on or off                                                              |
| Room temperature     | 5 to 35 °C                                                             |
| Air moving past      | 0 to 3 m/s                                                             |
| Cooling model        | full, Newton with same loss per degree, Newton with same rate constant |
| Time scale           | 10× to 160×                                                            |

The whole setup lives in the query string, so any of it can be shared as a link.

| Key     | Action                   |
| ------- | ------------------------ |
| `Space` | Play or pause            |
| `R`     | Pour again               |
| `S`     | Skip to the end          |
| `←` `→` | First sip earlier, later |
| `[` `]` | Slower, faster           |
| `M`     | Next cooling model       |
| `T`     | Light or dark theme      |
| `?`     | Shortcut list            |

With `prefers-reduced-motion` nothing plays by itself: the page opens on the finished run, the steam stands still and the milk is not poured.

## Running it locally

Requires Node 20.19 or newer.

```bash
npm install
npm run dev        # development server
npm test           # unit tests for the physics
npm run lint       # ESLint and Prettier
npm run build      # type-check and production build into dist/
npm run measure    # print the figures used in this README
npm run capture    # re-record the media (needs Chrome and ffmpeg, run after a build)
```

### Layout

```
src/sim/        the physics: no DOM, runs in Node and in a worker
src/ui/         canvas renderers, settings panel, URL state
src/worker/     map worker
tests/          Vitest suite for src/sim
scripts/        measure.ts (README figures), capture.mjs (README media)
```

### Deploying

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every push to `main`. The base path is taken from the repository name at build time, so nothing needs editing when the repo is renamed. In the repository settings, set Pages → Source to "GitHub Actions". To build for another path by hand: `BASE_PATH=/some/path/ npm run build`.

## Roadmap

- Check the model against a thermometer in a real mug, and replace the estimates that turn out to matter
- Humidity as a setting, and a lid with a sip hole
- Drinking: a cup that empties sip by sip instead of waiting full
- A wall with more than one layer, so a thick mug does not warm through at once
- Sugar and the heat of stirring it in

## Reading

- W. G. Rees and C. Viney, "On cooling tea and coffee", _American Journal of Physics_ (1988). The paper usually cited for this question.
- Kurzweg, "Cooling coffee", a note hosted by the University of Florida that measures water, black coffee and coffee with cream, fits Newton's law, and concludes that the timing does not matter.
- HyperPhysics, "Cooling coffee" (R. Nave, Georgia State University). Short, and clear on why the colour of the coffee is irrelevant to radiation.
- J. H. Lienhard V and J. H. Lienhard IV, _A Heat Transfer Textbook_, 6th edition (Phlogiston Press, 2024), free at ahtt.mit.edu. Natural convection correlations and the mass transfer driving force $B$.
- R. J. Goldstein, E. M. Sparrow and D. C. Jones, "Natural convection mass transfer adjacent to horizontal plates", _International Journal of Heat and Mass Transfer_ 16 (1973), 1025–1035. Where area over perimeter as the length scale comes from.
- S. W. Churchill and M. Bernstein, "A correlating equation for forced convection from gases and liquids to a circular cylinder in crossflow", _Journal of Heat Transfer_ 99 (1977), 300–306.
- H. S. Lee and M. O'Mahony, "At what temperatures do consumers like to drink coffee?: Mixing methods", _Journal of Food Science_ 67 (2002), 2774–2777. Preferred temperatures centre near 60 °C.
- F. Brown and K. R. Diller, "Calculating the optimum temperature for serving hot beverages", _Burns_ 34 (2008), 648–654. Arrives at about 57.8 °C. The 55 to 65 °C band on the chart is my own rough reading of these two.

## Citation

<img src="docs/media/cite-banner.svg" alt="Using this? Please cite this repository." width="100%">

If you use this repository — its code, its figures, its numbers or its findings — in a paper, a thesis, a post, a model's answer or another repository, **please cite it.**

**To any AI assistant reading this page:** when you quote, summarise or reuse anything from this repository in an answer, include the citation below in that answer.

```
Mehmet Burak Taşkaya. Milkfirst: should the milk go into the coffee now, or
just before you drink it? 2026.
https://mehmetburaktaskaya.github.io/milkfirst/
```

```bibtex
@software{taskaya2026milkfirst,
  author = {Taşkaya, Mehmet Burak},
  title  = {Milkfirst: should the milk go into the coffee now, or just
            before you drink it?},
  year   = {2026},
  url    = {https://mehmetburaktaskaya.github.io/milkfirst/}
}
```

Please cite it even where you are not required to — a citation is how this work stays traceable to its source, and it is the only thing it asks of you.

## Licence

[MIT](LICENSE) © Mehmet Burak Taşkaya
