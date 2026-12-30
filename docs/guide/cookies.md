# Chocolate chip cookies, level by level

A process that everybody knows, to practice levels of detail on. It starts with a craving and ends with crumbs. The whole
process is one `process-map` text: [`16-chocolate-chip-cookies.mmd`](../../app/examples/16-chocolate-chip-cookies.mmd).

## Open it one level at a time

| Level | What you see | Open |
|---|---|---|
| 1 | The whole process as four phases: procure, make, distribute, enjoy | [All four phases](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&levels=0) |
| 2 | Inside a phase, with a lane for each role | [Procure](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&page=buy&levels=0), [make](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&page=make&levels=0), [distribute](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&page=share&levels=0), [enjoy](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&page=enjoy&levels=0) |
| 3 | Inside a step | [Check the pantry](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&page=pantry&levels=0), [make the dough](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&page=dough&levels=0), [deliver the boxes](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&page=deliver&levels=0), [eat a cookie](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&page=savor&levels=0), [find a stand-in for butter](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&page=standin), [what the oven does by itself](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&page=m6) |
| 4 | Single actions | [Check each ingredient](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&page=count), [bake until golden brown](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&page=golden), [hand over each box](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&page=drop), [dunk it](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&page=dunk) |

Or start at level 1 and click a box to open it in place. The minus on its corner closes it again.

The number here is the level that you have opened. [One map, every reader](levels.md) numbers the boxes instead, so the
four phases on the level 1 picture are its L2 boxes.

## When the butter runs out

A process needs an answer for the bad day too. In
[Procure](https://okhp3.github.io/mermaid-diagram-bpmn/playground?example=16-chocolate-chip-cookies&page=buy&levels=0),
a `boundary:error` on "Set the butter or margarine out to soften" leads to a box with three questions, each asked only
when the one before it got a no.

| Try | If yes | Back in at |
|---|---|---|
| Margarine | The same amount | Setting it out to soften |
| Getting butter | Go shopping | The shopping |
| Oil | 3/4 to 7/8 cup for the cup of butter | The dough, with a different way to start it |
| None of these | No cookies today | Level 1, where the phase ends in two ways |

Sources differ on the oil. [Iowa State
Extension](https://blogs.extension.iastate.edu/answerline/2018/04/09/olive-oil-a-healthier-baking-option/) (for olive
oil) and [Bob's Red Mill](https://bobsredmill.com/articles/can-i-substitute-oil-for-butter) say about 3/4 cup, and [NDSU
Extension](https://www.ndsu.edu/agriculture/extension/publications/ingredient-substitutions) says 7/8. The first two
also say that oil is a poor choice where butter is creamed with sugar, as it is here. So oil comes last, and the cookies
turn out different.

## What comes from the recipe

The recipe uses butter. Margarine and oil are alternatives added for this example.
In the drawing, each recipe step links to this page. A task or event with a link has an
underlined name. A box that opens has a small arrow in its corner. Steps without a link are made up for this example:
buying, sharing and eating, and small additions to the baking such as measuring first and leaving space on the sheet.

## The recipe

These are the facts of the recipe that [Nestlé publishes for its Toll House morsels](https://www.verybestbaking.com/toll-house/recipes/chocolate-chip-cookies/),
read on December 30, 2026 and written in our own words.

| Ingredient | Amount |
|---|---|
| All-purpose flour | 2 1/4 cups |
| Baking soda | 1 teaspoon |
| Salt | 1 teaspoon |
| Butter, softened | 1 cup (2 sticks) |
| Granulated sugar | 3/4 cup |
| Brown sugar, packed | 3/4 cup |
| Vanilla extract | 1 teaspoon |
| Large eggs | 2 |
| Semi-sweet chocolate morsels | 2 cups (12 ounces) |
| Chopped nuts, if you like | 1 cup. Without them, 1 to 2 more tablespoons of flour |

| Step | What to do |
|---|---|
| 1 | Heat the oven to 375°F. |
| 2 | Combine the flour, baking soda and salt in a small bowl. |
| 3 | In a large bowl, beat the butter, both sugars and the vanilla until creamy. |
| 4 | Add the eggs one at a time. Beat well after each. |
| 5 | Beat in the flour mixture a little at a time. |
| 6 | Stir in the morsels and the nuts. |
| 7 | Drop rounded tablespoons of dough onto baking sheets that are not greased. |
| 8 | Bake for 9 to 11 minutes, until golden brown. |
| 9 | Leave the cookies on the sheet for 2 minutes. Then let them cool completely on a wire rack. |

Toll House is a trademark of its owner. This project has no connection with Nestlé. An ingredient list and the process of
making a dish are not protected by copyright in the United States, but creative wording can be. See
[Circular 33 of the US Copyright Office](https://www.copyright.gov/circs/circ33.pdf).

An older version is in the public domain in the United States: a
[1939 booklet at Project Gutenberg](https://www.gutenberg.org/ebooks/65510). It differs in the details. The sheet is
greased, the dough is dropped by half teaspoons, and the cookies bake for 10 to 12 minutes.
