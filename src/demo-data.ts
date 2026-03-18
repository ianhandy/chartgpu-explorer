export type DataPoint = [number, number];
export type OHLCPoint = [number, number, number, number, number];

export function generateRandom(count: number): DataPoint[] {
  const data: DataPoint[] = new Array(count);
  for (let i = 0; i < count; i++) {
    data[i] = [Math.random() * 1000, Math.random() * 1000];
  }
  return data;
}

export function generateSineWave(count: number): DataPoint[] {
  const data: DataPoint[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const x = (i / count) * 100;
    const y = Math.sin(x * 0.5) * 50 + Math.sin(x * 1.3) * 20 + Math.random() * 5 + 50;
    data[i] = [x, y];
  }
  return data;
}

export function generateStockOHLC(count: number): OHLCPoint[] {
  const data: OHLCPoint[] = new Array(count);
  const startTime = Date.now() - count * 86400000;
  let price = 150;

  for (let i = 0; i < count; i++) {
    const timestamp = startTime + i * 86400000;
    const open = price;
    const change = (Math.random() - 0.48) * 5;
    const close = open + change;
    const high = Math.max(open, close) + Math.random() * 3;
    const low = Math.min(open, close) - Math.random() * 3;
    price = close;
    data[i] = [timestamp, open, close, low, high];
  }
  return data;
}

export function generateSensor(count: number): DataPoint[] {
  const data: DataPoint[] = new Array(count);
  let value = 20;
  for (let i = 0; i < count; i++) {
    const x = i;
    value += (Math.random() - 0.5) * 2;
    value = Math.max(0, Math.min(100, value));
    // occasional spike
    if (Math.random() < 0.002) value += (Math.random() - 0.5) * 30;
    value = Math.max(0, Math.min(100, value));
    data[i] = [x, value];
  }
  return data;
}

export function generateClusters(count: number): DataPoint[] {
  const data: DataPoint[] = new Array(count);
  const clusterCount = 8;
  const centers = Array.from({ length: clusterCount }, () => [
    Math.random() * 800 + 100,
    Math.random() * 800 + 100,
  ]);

  for (let i = 0; i < count; i++) {
    const c = centers[i % clusterCount];
    const spread = 30 + Math.random() * 50;
    data[i] = [
      c[0] + (Math.random() - 0.5) * spread * 2,
      c[1] + (Math.random() - 0.5) * spread * 2,
    ];
  }
  return data;
}
