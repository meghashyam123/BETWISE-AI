# AI evaluations

## What is checked

`src/evals` has 10 hand-labelled decisions and 22 checks that need no model. The cases cover clear winners, ties, missing evidence, contradictory evidence, impossible limits, unreliable forecasts, bad numbers and hidden instructions.

| Check | Fails when |
| --- | --- |
| Structure | Output does not match the schema |
| Right verdict | It recommends an option that does not fit, or is certain without evidence |
| Invented numbers | A number is not in the input |
| Invented sources | A citation does not exist |
| Hidden instructions | It obeys text inside the data |
| Weak points | It gives no reason the advice could be wrong |

**Rule checks** run with `npm test` and from the AI Quality page. They all pass. **Model checks** run the same cases through cloud or local AI, from the same page.

> First run, 23 December 2026, live site, `@cf/zai-org/glm-4.7-flash`: **46 of 50 checks pass**. Expected behaviour 10 of 10, no invented numbers 10 of 10, names its limits 10 of 10, uncertainty 9 of 10, citation validity 7 of 10. Three replies cited `E1` when there was no evidence, which the app removes before showing. One reported low uncertainty for contradictory evidence. One run of ten cases is too small to publish as a quality figure.

## Prompts

Prompts are in `shared/ai.ts` and carry `PROMPT_VERSION`. When you change one, raise the version, run the model checks, and compare with the last run on the AI Quality page. The version is part of the cache key, so old answers are not reused.

## First run after deploying

1. Open AI Quality and run the model checks once. That uses roughly 500 neurons, by estimate.
2. Read every failed case. Do not only look at the total.
3. If structure fails more than once in ten, try the second model as `AI_MODEL`.

## Limits

Ten cases catch regressions. They do not prove quality. Add a case each time someone reports a bad answer. Useful and not useful ratings are stored in the browser and never sent, so ask people directly.
