# Third-party notices

## Actual Budget

Parts of this app are ported from or follow [Actual Budget](https://github.com/actualbudget/actual)
(commit 87616c52b). Ported files say so in a header comment:

- `src/monteCarlo/simulation.ts` and `src/monteCarlo/historicalReturns.ts`: Actual's Monte Carlo
  retirement engine and historical returns, nearly unchanged.
- `src/monteCarlo/metaTypes.ts`: the engine's config types.
- `tests/monteCarloActual.spec.ts`: Actual's tests for that engine.

Features that follow Actual's design without copying its code: CAMT.053 import (`src/camt.ts`),
category budgets, the crossover date, age of money, and rule conditions (`src/ruleConditions.ts`).

Actual Budget is released under the MIT licence:

```
Copyright James Long

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```
