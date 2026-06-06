type TokenBucketOptions = {
  ratePerSecond: number;
  capacity: number;
  now?: () => number;
};

export class TokenBucket {
  private tokens: number;
  private lastRefill: number;
  private readonly now: () => number;

  constructor(private readonly options: TokenBucketOptions) {
    this.tokens = options.capacity;
    this.now = options.now ?? (() => Date.now());
    this.lastRefill = this.now();
  }

  take(): boolean {
    this.refill();

    if (this.tokens < 1) {
      return false;
    }

    this.tokens -= 1;
    return true;
  }

  private refill(): void {
    const current = this.now();
    const elapsedMs = current - this.lastRefill;
    if (elapsedMs <= 0) {
      return;
    }

    const refillAmount = (elapsedMs / 1000) * this.options.ratePerSecond;
    this.tokens = Math.min(this.options.capacity, this.tokens + refillAmount);
    this.lastRefill = current;
  }
}
