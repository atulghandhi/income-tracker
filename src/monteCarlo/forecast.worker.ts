import { summarizeForecast } from "./fromLedger";
import { runMonteCarloSimulation, type MonteCarloParams } from "./simulation";

// Runs the Forecast simulation off the main thread, so typing an age never freezes the page.

export type ForecastRequest = { id: number; params: MonteCarloParams; currentAge: number };

self.onmessage = (event: MessageEvent<ForecastRequest>) => {
  const { id, params, currentAge } = event.data;
  try {
    const summary = summarizeForecast(runMonteCarloSimulation(params), currentAge);
    (self as unknown as Worker).postMessage({ id, summary });
  } catch (error) {
    (self as unknown as Worker).postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
