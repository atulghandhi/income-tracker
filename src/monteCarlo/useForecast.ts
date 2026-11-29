import { useEffect, useRef, useState } from "react";
import type { ForecastSummary } from "./fromLedger";
import { forecastParams, summarizeForecast } from "./fromLedger";
import { runMonteCarloSimulation, type MonteCarloConfig } from "./simulation";

// The Forecast tool's result for a config: worked out in a Web Worker a moment after the inputs
// settle, with the last answer kept on screen meanwhile. Where workers are unavailable it runs on
// the main thread instead.

export type ForecastState = { summary: ForecastSummary | null; running: boolean; error: string | null };

export function useForecast(config: MonteCarloConfig | null): ForecastState {
  const [state, setState] = useState<ForecastState>({ summary: null, running: Boolean(config), error: null });
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  const key = config ? JSON.stringify(config) : "";

  useEffect(() => {
    return () => workerRef.current?.terminate();
  }, []);

  useEffect(() => {
    if (!config) {
      setState({ summary: null, running: false, error: null });
      return;
    }
    const id = ++requestRef.current;
    setState((current) => ({ ...current, running: true }));
    const timer = window.setTimeout(() => {
      const params = forecastParams(config);
      if (typeof Worker === "undefined") {
        try {
          const summary = summarizeForecast(runMonteCarloSimulation(params), config.currentAge);
          if (id === requestRef.current) setState({ summary, running: false, error: null });
        } catch (error) {
          setState((current) => ({ ...current, running: false, error: String(error) }));
        }
        return;
      }
      if (!workerRef.current) {
        workerRef.current = new Worker(new URL("./forecast.worker.ts", import.meta.url), { type: "module" });
      }
      const worker = workerRef.current;
      worker.onmessage = (event: MessageEvent<{ id: number; summary?: ForecastSummary; error?: string }>) => {
        if (event.data.id !== requestRef.current) return;
        setState((current) =>
          event.data.summary
            ? { summary: event.data.summary, running: false, error: null }
            : { ...current, running: false, error: event.data.error ?? "The forecast could not run." },
        );
      };
      worker.postMessage({ id, params, currentAge: config.currentAge });
    }, 250);
    return () => window.clearTimeout(timer);
    // The key stands for the config: a new object with the same values is the same forecast.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state;
}
