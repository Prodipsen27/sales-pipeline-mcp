import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Deal } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEALS_FILE = path.resolve(__dirname, '../deals.json');

export function readDeals(): Deal[] {
  try {
    if (!fs.existsSync(DEALS_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(DEALS_FILE, 'utf-8');
    const data = JSON.parse(raw);
    return data.deals || [];
  } catch (error) {
    return [];
  }
}

export function writeDeals(deals: Deal[]): void {
  const data = { deals };
  fs.writeFileSync(DEALS_FILE, JSON.stringify(data, null, 2), 'utf-8');
}
