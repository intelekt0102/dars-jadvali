import { parseTasks, type Task } from './planner';
import type { Site } from './types';

type Storage = {
  getItem(key: string): Promise<string | null>;
  getAllKeys(): Promise<readonly string[]>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};
const active = 'planner-active';
const demo = 'planner-demo';
const v2 = 'planner-v2:';
const directory = 'planner-owners';
type Owner = Partial<Record<Site, string>>;
const normalize = (login: string) => {
  const name = login.trim().toLowerCase();
  if (!name) throw new Error('Missing planner owner');
  return name;
};
function oldOwner(key: string): Owner | null {
  if (!key.startsWith(v2)) return null;
  try {
    const pair = JSON.parse(key.slice(v2.length));
    if (Array.isArray(pair) && pair.length === 2 && ['uz','ru'].includes(pair[0]) && typeof pair[1] === 'string')
      return { [pair[0]]: normalize(pair[1]) };
  } catch { /* malformed pointer */ }
  return null;
}

// The index is append-only. Removing a login must never recycle a plan ID.
const id = (index: number) => 'planner-v3:' + index;
export function planStorage(db: Storage) {
  async function owners(): Promise<Owner[]> {
    const rows = JSON.parse((await db.getItem(directory)) ?? '[]');
    if (!Array.isArray(rows) || !rows.every(row => row && typeof row === 'object' &&
      !Array.isArray(row) && Object.entries(row).every(([s,n]) =>
        (s === 'uz' || s === 'ru') && typeof n === 'string' && normalize(n) === n)))
      throw new Error('Invalid planner directory');
    return rows;
  }
  async function current() {
    const key = await db.getItem(active);
    if (!key) throw new Error('No active planner');
    if (key === demo || oldOwner(key)) return key;
    if (/^planner-v3:(0|[1-9]\d*)$/.test(key) && (await owners())[Number(key.split(':')[1])]) return key;
    throw new Error('Invalid planner owner');
  }
  // Copy before switching pointers so interrupted upgrades keep the source.
  async function create(rows: Owner[], owner: Owner, sources: string[] = []) {
    const key = id(rows.length);
    const values = await Promise.all(sources.map(k => db.getItem(k)));
    let value = values[0] ?? null;
    if (values.length > 1) {
      // Older builds could save separate plans under case variants of one login.
      const merged = new Map<string, Task>();
      for (const raw of values) for (const task of parseTasks(raw)) {
        let name = task.id;
        while (merged.has(name)) {
          if (JSON.stringify(merged.get(name)) === JSON.stringify({ ...task, id: name })) break;
          name += '-copy';
        }
        merged.set(name, { ...task, id: name });
      }
      value = JSON.stringify([...merged.values()]);
    }
    if (value === null) await db.removeItem(key);
    else await db.setItem(key, value);
    rows.push(owner);
    await db.setItem(directory, JSON.stringify(rows));
    await db.setItem(active, key);
    for (const source of sources) await db.removeItem(source);
  }
  async function change(site: Site, login?: string) {
    const key = await current();
    if (key === demo) throw new Error('Demo cannot link accounts');
    const rows = await owners();
    const old = oldOwner(key);
    const owner = old ?? rows[Number(key.split(':')[1])];
    if (login === undefined) delete owner[site];
    else {
      const name = normalize(login);
      // The server may move the login from a different account.
      for (const row of rows) if (row[site] === name) delete row[site];
      owner[site] = name;
    }
    if (old) await create(rows, owner, [key]);
    else await db.setItem(directory, JSON.stringify(rows));
  }
  return {
    async select(site: Site, login: string) {
      await db.removeItem(active);
      const name = normalize(login);
      const rows = await owners();
      const index = rows.findIndex(row => row[site] === name);
      if (index >= 0) return db.setItem(active, id(index));
      // Only migrate a labelled plan matching this authenticated login.
      const sources = (await db.getAllKeys()).filter(k => oldOwner(k)?.[site] === name);
      await create(rows, { [site]: name }, sources);
    },
    link: (site: Site, login: string) => change(site, login),
    unlink: (site: Site) => change(site),
    async startDemo() {
      await db.removeItem(active);
      await db.removeItem(demo);
      await db.setItem(active, demo);
    },
    async tasks() { return parseTasks(await db.getItem(await current())); },
    async setTasks(tasks: Task[]) { await db.setItem(await current(), JSON.stringify(tasks)); },
    async release(erase = false) {
      // Never delete data via an invalid pointer. Reads still report corruption.
      const key = await current().catch(() => null);

      try {
        if (key && (erase || key === demo)) {
          await db.removeItem(key);
          if (key.startsWith('planner-v3:')) {
            const rows = await owners();
            rows[Number(key.split(':')[1])] = {};
            await db.setItem(directory, JSON.stringify(rows));
          }
        }
        return !erase || !!key;
      } finally {
        await db.removeItem(active);
      }
    },
  };
}

// The existing session flag is written even if planner storage fails. Keep its
// boolean values for healthy sessions and persist a disabled mode on failure.
// This also protects background readers if an old active pointer cannot be removed.
export function sessionPlans(db: Storage) {
  const plans = planStorage(db);
  const mode = 'demo';
  const demoBlocked = JSON.stringify('demo-no-plan');
  const accountBlocked = JSON.stringify('account-no-plan');
  async function ready() {
    const value = await db.getItem(mode);
    if (value !== 'true' && value !== 'false') throw new Error('Planner unavailable');
  }
  async function open(isDemo: boolean, prepare: () => Promise<void>) {
    let tasks: Task[] | null;
    try {
      await prepare();
      tasks = await plans.tasks();
    } catch {
      tasks = null;
    }
    // saved.clear removes the previous session mode before opening a new one.
    // Missing mode also denies access, including after a failed mode write.
    try {
      const blocked = isDemo ? demoBlocked : accountBlocked;
      await db.setItem(mode, tasks === null ? blocked : JSON.stringify(isDemo));
      return tasks;
    } catch {
      await db.removeItem(mode).catch(() => {});
      return null;
    }
  }
  async function update(work: () => Promise<void>) {
    try {
      await ready();
      await work();
      return true;
    } catch {
      await db.setItem(mode, accountBlocked).catch(() => {});
      return false;
    }
  }
  return {
    async demo() {
      const value = await db.getItem(mode);
      return value === 'true' || value === demoBlocked;
    },
    select: (site: Site, login: string) => open(false, () => plans.select(site, login)),
    startDemo: () => open(true, plans.startDemo),
    link: (site: Site, login: string) => update(() => plans.link(site, login)),
    unlink: (site: Site) => update(() => plans.unlink(site)),
    async tasks() { await ready(); return plans.tasks(); },
    async setTasks(tasks: Task[]) { await ready(); await plans.setTasks(tasks); },
    async release(erase: boolean) {
      try {
        await ready();
        return await plans.release(erase);
      } catch {
        await db.removeItem(active).catch(() => {});
        return false;
      }
    },
  };
}
