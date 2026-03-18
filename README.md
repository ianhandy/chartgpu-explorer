# ChartGPU Explorer

WebGPU-accelerated data explorer. Millions of points at 60fps.

## Features

- **Scatter, Time Series, Candlestick** — all GPU-rendered via [ChartGPU](https://github.com/ChartGPU/ChartGPU)
- **Drag & drop** CSV/JSON files with streaming parse for large files
- **Column mapping** — choose which columns map to X, Y, color, size
- **Pan, zoom, tooltips** — smooth interaction even at 1M+ points
- **Benchmark mode** — side-by-side ChartGPU vs Chart.js comparison
- **Demo datasets** — 1M/5M random, sine wave, stock OHLC, sensor, clusters

## Quick Start

```bash
npm install
npm run dev
```

Requires Chrome 113+, Edge 113+, or Safari 18+ (WebGPU).

## Stack

- ChartGPU (WebGPU charting)
- Chart.js (benchmark comparison)
- Vite + TypeScript
- PapaParse (CSV parsing)
