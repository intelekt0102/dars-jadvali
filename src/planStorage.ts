import { parseTasks, type Task } from './planner';
import type { Site } from './types';

type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};
const active = 'planner-active';
const legacy = 'planner-v1';
const demo = 'planner-demo';

// Only a successful primary login selects a plan. Linking another site
// does not change the owner. Never assign unlabelled v1 data to a new login.
export function planStorage(db: Storage) {
  async function current() {
    const key = await db.getItem(active);
    if (key === demo || key?.startsWith('planner-v2:')) return key;
    if (key !== null) throw new Error('Invalid planner owner');
    return legacy;
  }
  return {
    async select(site: Site, login: string) {
      if (!login.trim()) throw new Error('Missing planner owner');
      await db.setItem(active, 'planner-v2:' + JSON.stringify([site, login.trim()]));
    },
    async startDemo() {
      await db.removeItem(demo);
      await db.setItem(active, demo);
    },
    async tasks() { return parseTasks(await db.getItem(await current())); },
    async setTasks(tasks: Task[]) { await db.setItem(await current(), JSON.stringify(tasks)); },
    async release(erase = false) {
      const key = await current();
      if (erase || key === demo) await db.removeItem(key);
      await db.removeItem(active);
    },
  };
}
