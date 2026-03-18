import Papa from 'papaparse';

export interface ParsedData {
  columns: string[];
  rows: Record<string, string | number>[];
}

export function parseCSV(text: string): ParsedData {
  const result = Papa.parse(text, {
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
  });
  const columns = result.meta.fields ?? [];
  return { columns, rows: result.data as Record<string, string | number>[] };
}

export function parseJSON(text: string): ParsedData {
  const raw = JSON.parse(text);
  const arr = Array.isArray(raw) ? raw : raw.data ?? raw.rows ?? raw.values ?? [];
  if (arr.length === 0) return { columns: [], rows: [] };
  const columns = Object.keys(arr[0]);
  return { columns, rows: arr };
}

export function extractColumns(
  data: ParsedData,
  xCol: string,
  yCol: string,
): [number, number][] {
  const points: [number, number][] = [];
  for (const row of data.rows) {
    const x = Number(row[xCol]);
    const y = Number(row[yCol]);
    if (!isNaN(x) && !isNaN(y)) {
      points.push([x, y]);
    }
  }
  return points;
}

export function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    // Use streaming for large files (>50MB)
    if (file.size > 50 * 1024 * 1024) {
      const chunks: string[] = [];
      const reader = new FileReader();
      const CHUNK_SIZE = 10 * 1024 * 1024;
      let offset = 0;

      const readChunk = () => {
        const slice = file.slice(offset, offset + CHUNK_SIZE);
        reader.readAsText(slice);
      };

      reader.onload = () => {
        chunks.push(reader.result as string);
        offset += CHUNK_SIZE;
        if (offset < file.size) {
          readChunk();
        } else {
          resolve(chunks.join(''));
        }
      };
      reader.onerror = () => reject(reader.error);
      readChunk();
    } else {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    }
  });
}
