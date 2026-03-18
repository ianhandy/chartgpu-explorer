import { ChartGPU, createPipelineCache } from 'chartgpu';
import { Chart, registerables } from 'chart.js';
import { funForrestTheme } from './theme';
import {
  generateRandom,
  generateSineWave,
  generateStockOHLC,
  generateSensor,
  generateClusters,
  type DataPoint,
  type OHLCPoint,
} from './demo-data';
import {
  parseCSV,
  parseJSON,
  extractColumns,
  readFile,
  type ParsedData,
} from './data-loader';

Chart.register(...registerables);

// ── State ──────────────────────────────────────────────────────────

let currentChart: Awaited<ReturnType<typeof ChartGPU.create>> | null = null;
let currentData: ParsedData | null = null;
let gpuContext: { adapter: GPUAdapter; device: GPUDevice; pipelineCache: ReturnType<typeof createPipelineCache> } | null = null;
let fpsFrames = 0;
let fpsLastTime = performance.now();

// ── Elements ───────────────────────────────────────────────────────

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const chartTypeSelect = $<HTMLSelectElement>('chart-type');
const demoSelect = $<HTMLSelectElement>('demo-select');
const dropZone = $<HTMLDivElement>('drop-zone');
const fileInput = $<HTMLInputElement>('file-input');
const chartArea = $<HTMLDivElement>('chart-area');
const chartContainer = $<HTMLDivElement>('chart-container');
const pointCount = $<HTMLDivElement>('point-count');
const fpsCounter = $<HTMLDivElement>('fps-counter');
const benchmarkBtn = $<HTMLButtonElement>('benchmark-btn');
const benchmarkArea = $<HTMLDivElement>('benchmark-area');
const columnMapping = $<HTMLDivElement>('column-mapping');
const colX = $<HTMLSelectElement>('col-x');
const colY = $<HTMLSelectElement>('col-y');
const colColor = $<HTMLSelectElement>('col-color');
const colSize = $<HTMLSelectElement>('col-size');
const applyMapping = $<HTMLButtonElement>('apply-mapping');
const benchRun = $<HTMLButtonElement>('bench-run');
const benchPoints = $<HTMLSelectElement>('bench-points');

// ── GPU Context ────────────────────────────────────────────────────

async function getGPUContext() {
  if (gpuContext) return gpuContext;
  if (!navigator.gpu) throw new Error('WebGPU not supported');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw new Error('No GPU adapter found');
  const device = await adapter.requestDevice();
  const pipelineCache = createPipelineCache(device);
  gpuContext = { adapter, device, pipelineCache };
  return gpuContext;
}

// ── FPS Counter ────────────────────────────────────────────────────

function trackFPS() {
  fpsFrames++;
  const now = performance.now();
  if (now - fpsLastTime >= 1000) {
    const fps = Math.round((fpsFrames * 1000) / (now - fpsLastTime));
    fpsCounter.textContent = `${fps} FPS`;
    fpsFrames = 0;
    fpsLastTime = now;
  }
  requestAnimationFrame(trackFPS);
}

// ── Chart Rendering ────────────────────────────────────────────────

async function renderScatter(data: DataPoint[]) {
  await destroyChart();
  const ctx = await getGPUContext();

  const useDensity = data.length > 100000;

  currentChart = await ChartGPU.create(chartContainer, {
    theme: funForrestTheme,
    series: [{
      type: 'scatter',
      data,
      ...(useDensity ? {
        mode: 'density',
        binSize: 3,
        densityColormap: ['#1A0D00', '#E5591C', '#DDC165', '#FFE9A3'],
        densityNormalization: 'sqrt',
      } : {
        symbolSize: Math.max(1, Math.min(4, 10000 / data.length)),
      }),
    }],
    tooltip: { show: true, trigger: 'item' },
    dataZoom: [{ type: 'inside' }],
    gridLines: {
      color: 'rgba(221, 193, 101, 0.06)',
      horizontal: { count: 6 },
      vertical: { count: 8 },
    },
  }, { adapter: ctx.adapter, device: ctx.device, pipelineCache: ctx.pipelineCache });

  showChart(data.length);
}

async function renderTimeSeries(data: DataPoint[]) {
  await destroyChart();
  const ctx = await getGPUContext();

  currentChart = await ChartGPU.create(chartContainer, {
    theme: funForrestTheme,
    series: [{
      type: 'line',
      data,
      lineStyle: { width: 1.5, color: '#DDC165' },
      areaStyle: { opacity: 0.15, color: '#DDC165' },
      sampling: 'lttb',
      samplingThreshold: 5000,
    }],
    tooltip: { show: true, trigger: 'axis' },
    dataZoom: [{ type: 'inside' }, { type: 'slider' }],
    gridLines: {
      color: 'rgba(221, 193, 101, 0.06)',
      horizontal: { count: 6 },
      vertical: { count: 8 },
    },
  }, { adapter: ctx.adapter, device: ctx.device, pipelineCache: ctx.pipelineCache });

  showChart(data.length);
}

async function renderCandlestick(data: OHLCPoint[]) {
  await destroyChart();
  const ctx = await getGPUContext();

  currentChart = await ChartGPU.create(chartContainer, {
    theme: funForrestTheme,
    series: [{
      type: 'candlestick',
      data,
      style: 'classic',
    }],
    xAxis: { type: 'time' },
    tooltip: { show: true, trigger: 'item' },
    dataZoom: [{ type: 'inside' }, { type: 'slider' }],
    gridLines: {
      color: 'rgba(221, 193, 101, 0.06)',
      horizontal: { count: 6 },
      vertical: { count: 8 },
    },
  }, { adapter: ctx.adapter, device: ctx.device, pipelineCache: ctx.pipelineCache });

  showChart(data.length);
}

function showChart(count: number) {
  dropZone.style.display = 'none';
  chartArea.style.display = 'block';
  benchmarkArea.style.display = 'none';
  pointCount.textContent = `${count.toLocaleString()} points rendered`;
}

async function destroyChart() {
  if (currentChart) {
    currentChart.dispose();
    currentChart = null;
  }
}

// ── Demo Data Loading ──────────────────────────────────────────────

async function loadDemo(key: string) {
  const chartType = chartTypeSelect.value;
  columnMapping.style.display = 'none';

  switch (key) {
    case 'random-1m':
      await renderScatter(generateRandom(1_000_000));
      break;
    case 'random-5m':
      await renderScatter(generateRandom(5_000_000));
      break;
    case 'sine-wave':
      if (chartType === 'scatter') {
        await renderScatter(generateSineWave(500_000));
      } else {
        await renderTimeSeries(generateSineWave(500_000));
      }
      break;
    case 'stock-ohlc':
      if (chartType === 'candlestick') {
        await renderCandlestick(generateStockOHLC(10_000));
      } else {
        const ohlc = generateStockOHLC(10_000);
        const line: DataPoint[] = ohlc.map(d => [d[0], d[2]]); // close prices
        await renderTimeSeries(line);
      }
      break;
    case 'sensor':
      if (chartType === 'scatter') {
        await renderScatter(generateSensor(200_000));
      } else {
        await renderTimeSeries(generateSensor(200_000));
      }
      break;
    case 'clusters':
      await renderScatter(generateClusters(1_000_000));
      break;
  }
}

// ── File Loading ───────────────────────────────────────────────────

async function handleFile(file: File) {
  const text = await readFile(file);
  const isJSON = file.name.endsWith('.json');
  currentData = isJSON ? parseJSON(text) : parseCSV(text);

  if (currentData.columns.length < 2) {
    alert('File must have at least 2 numeric columns');
    return;
  }

  populateColumnSelectors(currentData.columns);
  columnMapping.style.display = 'flex';

  // Auto-render with first two columns
  const points = extractColumns(currentData, currentData.columns[0], currentData.columns[1]);
  const chartType = chartTypeSelect.value;
  if (chartType === 'scatter') {
    await renderScatter(points);
  } else {
    await renderTimeSeries(points);
  }
}

function populateColumnSelectors(columns: string[]) {
  for (const sel of [colX, colY, colColor, colSize]) {
    const hasNone = sel === colColor || sel === colSize;
    sel.innerHTML = hasNone ? '<option value="">— none —</option>' : '';
    for (const col of columns) {
      const opt = document.createElement('option');
      opt.value = col;
      opt.textContent = col;
      sel.appendChild(opt);
    }
  }
  if (columns.length >= 2) {
    colX.value = columns[0];
    colY.value = columns[1];
  }
}

// ── Benchmark ──────────────────────────────────────────────────────

async function runBenchmark() {
  const count = parseInt(benchPoints.value);
  const data = generateRandom(count);

  dropZone.style.display = 'none';
  chartArea.style.display = 'none';
  benchmarkArea.style.display = 'block';
  await destroyChart();

  const gpuStats = $<HTMLDivElement>('bench-gpu-stats');
  const canvasStats = $<HTMLDivElement>('bench-canvas-stats');
  gpuStats.textContent = 'Rendering...';
  canvasStats.textContent = 'Rendering...';

  // ── ChartGPU ──
  const gpuContainer = $<HTMLDivElement>('bench-gpu-container');
  gpuContainer.innerHTML = '';

  const gpuStart = performance.now();
  const ctx = await getGPUContext();

  const useDensity = count > 100000;
  const gpuChart = await ChartGPU.create(gpuContainer, {
    theme: funForrestTheme,
    series: [{
      type: 'scatter',
      data,
      ...(useDensity ? {
        mode: 'density',
        binSize: 3,
        densityColormap: ['#1A0D00', '#E5591C', '#DDC165', '#FFE9A3'],
        densityNormalization: 'sqrt',
      } : {
        symbolSize: Math.max(1, Math.min(4, 10000 / count)),
      }),
    }],
    dataZoom: [{ type: 'inside' }],
    tooltip: { show: true, trigger: 'item' },
  }, { adapter: ctx.adapter, device: ctx.device, pipelineCache: ctx.pipelineCache });

  const gpuTime = performance.now() - gpuStart;
  gpuStats.innerHTML = `<strong>Render time:</strong> ${gpuTime.toFixed(1)}ms<br><strong>Points:</strong> ${count.toLocaleString()}`;

  // Measure GPU FPS
  let gpuFpsCount = 0;
  const gpuFpsStart = performance.now();
  const measureGpuFps = () => {
    gpuFpsCount++;
    const elapsed = performance.now() - gpuFpsStart;
    if (elapsed < 2000) {
      requestAnimationFrame(measureGpuFps);
    } else {
      const fps = Math.round((gpuFpsCount * 1000) / elapsed);
      gpuStats.innerHTML += `<br><strong>FPS:</strong> ${fps}`;
    }
  };
  requestAnimationFrame(measureGpuFps);

  // ── Chart.js ──
  const canvasEl = $<HTMLCanvasElement>('bench-canvas-chart');
  const existingChart = Chart.getChart(canvasEl);
  if (existingChart) existingChart.destroy();

  // Chart.js chokes on huge datasets — cap at 100K for a fair-ish comparison
  const canvasData = count > 100000 ? data.slice(0, 100000) : data;

  const canvasStart = performance.now();
  new Chart(canvasEl, {
    type: 'scatter',
    data: {
      datasets: [{
        data: canvasData.map(d => ({ x: d[0], y: d[1] })),
        backgroundColor: 'rgba(229, 89, 28, 0.5)',
        pointRadius: 1,
        pointHoverRadius: 3,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#8B7355' }, grid: { color: 'rgba(221, 193, 101, 0.06)' } },
        y: { ticks: { color: '#8B7355' }, grid: { color: 'rgba(221, 193, 101, 0.06)' } },
      },
    },
  });

  const canvasTime = performance.now() - canvasStart;
  const cappedNote = count > 100000 ? ` (capped at 100K — Chart.js cannot handle ${count.toLocaleString()})` : '';
  canvasStats.innerHTML = `<strong>Render time:</strong> ${canvasTime.toFixed(1)}ms<br><strong>Points:</strong> ${canvasData.length.toLocaleString()}${cappedNote}`;

  // Cleanup benchmark GPU chart on next render
  currentChart = gpuChart;
}

// ── Event Listeners ────────────────────────────────────────────────

// Drag and drop
dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', async (e) => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const file = e.dataTransfer?.files[0];
  if (file) await handleFile(file);
});

fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];
  if (file) await handleFile(file);
});

// Demo select
demoSelect.addEventListener('change', () => {
  if (demoSelect.value) loadDemo(demoSelect.value);
});

// Chart type change — re-render with current demo
chartTypeSelect.addEventListener('change', () => {
  if (demoSelect.value) loadDemo(demoSelect.value);
});

// Column mapping
applyMapping.addEventListener('click', async () => {
  if (!currentData) return;
  const points = extractColumns(currentData, colX.value, colY.value);
  const chartType = chartTypeSelect.value;
  if (chartType === 'scatter') {
    await renderScatter(points);
  } else {
    await renderTimeSeries(points);
  }
});

// Benchmark
benchmarkBtn.addEventListener('click', () => {
  benchmarkArea.style.display = benchmarkArea.style.display === 'none' ? 'block' : 'none';
});

benchRun.addEventListener('click', runBenchmark);

// Window resize
window.addEventListener('resize', () => {
  if (currentChart) currentChart.resize();
});

// Cleanup
window.addEventListener('beforeunload', () => {
  if (currentChart) currentChart.dispose();
});

// ── Init ───────────────────────────────────────────────────────────

async function init() {
  // Check WebGPU support
  if (!navigator.gpu) {
    document.body.innerHTML = `
      <div style="padding:60px;text-align:center;color:#E8D5B0;font-family:monospace;">
        <h1 style="color:#E5591C;">WebGPU Not Available</h1>
        <p>ChartGPU Explorer requires WebGPU support.</p>
        <p style="color:#8B7355;">Use Chrome 113+, Edge 113+, or Safari 18+</p>
      </div>
    `;
    return;
  }

  // Start FPS counter
  requestAnimationFrame(trackFPS);

  // Pre-warm GPU context
  try {
    await getGPUContext();
  } catch (e) {
    console.warn('GPU context init failed:', e);
  }
}

init();
