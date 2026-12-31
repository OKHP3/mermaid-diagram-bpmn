# How well do language models write process-map?

Ten descriptions of a process, the same instructions for every model, and a script that scores the answers.

**No model has been run yet.** This folder holds the method, so there is no result to quote.

## What a model gets

[`instructions.md`](instructions.md) followed by one description from [`prompts.json`](prompts.json). The instructions hold a
short syntax card, because no model can be expected to know a language this new. So the benchmark measures how well a model
uses a syntax it is shown, not what it knows.

| Prompt | Tests |
|---|---|
| `01-sequence` | Steps in a row |
| `02-task-types` | Who or what does a task |
| `03-decision` | One decision, two outcomes |
| `04-loop` | A loop back |
| `05-parallel` | Work at the same time, and waiting for all of it |
| `06-lanes` | Roles in one organization |
| `07-messages` | Two organizations that exchange messages |
| `08-deadline` | A deadline that stops a step |
| `09-first-event` | Waiting for whichever comes first |
| `10-steps-in-a-step` | A step with its own steps |

## Run it

1. Write the prompts to a new folder: `pnpm run benchmark:score --prompts /tmp/prompts`
2. Open a new chat for every try. Use default settings, with search, tools, memory and custom instructions off.
3. Paste one prompt and save the whole answer, unedited, as `<model>/<prompt>-<try>.md`, such as `some-model/03-decision-1.md`.
   Don't retry a bad answer, and don't send a follow-up.
4. Do three tries of each prompt, so 30 answers for each model.
5. Score them: `pnpm run benchmark:score some-model other-model`

Publish the exact model name and version, the date, the app or API, the settings, and the raw answers next to the table.
The person or model that writes the answers must not see `reference/` or the expected values in `prompts.json`.

## What the script reports

| Column | Meaning |
|---|---|
| Answers | How many answers were scored |
| Readable | The parser finds no error in the diagram |
| Fully correct | Readable, and everything that was asked for is there, with nothing added |
| Mean score | Share of the checks that hold: elements, their kind and place, flows, messages, and no steps that were not asked for |

Below the table, it lists what is wrong in each answer. A prompt without an answer is named and not counted.

A more specific task type costs nothing. Neither does splitting work without a gateway, because it means the same. Joining it
without one does not.

## Limits

- Ten small processes with the names given. Real descriptions are longer, and a model has to choose the names.
- The script checks the structure. It doesn't judge the title, the description or how clear the diagram is.
- [`reference/`](reference) holds one right answer for each prompt. Other right answers score 100 too.
- A result says nothing about other diagram languages. That comparison needs the same prompts with their syntax cards.
