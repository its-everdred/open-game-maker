import { writeFile } from 'node:fs/promises';
import { getFullHeapFromFile } from '@memlab/heap-analysis';

const [snapshot, destination] = process.argv.slice(2);
if (!snapshot || !destination) throw new Error('usage: heap-profile-summary.mjs SNAPSHOT DESTINATION');
const heap = await getFullHeapFromFile(snapshot);
const top = [];
heap.nodes.forEach((node) => {
  if (node.type !== 'object') return;
  top.push({ constructor: node.name, id: node.id, retainedBytes: node.retainedSize });
  top.sort((a, b) => b.retainedBytes - a.retainedBytes);
  if (top.length > 30) top.pop();
});
await writeFile(destination, `${JSON.stringify(top, null, 2)}\n`, { mode: 0o600 });
