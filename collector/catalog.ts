// Печатает текущий каталог API одной строкой JSON (нужен для сверки базы знаний).
import { get } from './api.ts';
const cat = await get<{ items: unknown }>('/brawlers');
console.log('CATALOG ' + JSON.stringify(cat?.items));
