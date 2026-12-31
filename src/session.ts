/** Keep account changes ordered with local writes. Never hold this queue for network requests. */
export class SessionWrites {
  private tail = Promise.resolve();
  private epoch = 0;

  get current() { return this.epoch; }

  run(work: () => Promise<void>, expected = this.current): Promise<void> {
    const result = this.tail.then(async () => {
      if (expected === this.current) await work();
    });
    this.tail = result.catch(() => {});
    return result;
  }

  reset(clear: () => Promise<void>): Promise<void> {
    this.epoch += 1;
    return this.run(clear);
  }
}
export const writes = new SessionWrites();
