'use strict';

const os = require('node:os');

const isTermux = Boolean(
  process.env.PREFIX &&
  process.env.PREFIX.includes('/com.termux/')
);

if (isTermux) {
  const originalCpus = os.cpus.bind(os);
  const actualCpus = originalCpus();

  if (actualCpus.length === 0) {
    const available = typeof os.availableParallelism === 'function'
      ? os.availableParallelism()
      : 4;

    const count = Math.max(1, Math.min(available || 4, 4));

    const fallbackCpus = Array.from({ length: count }, () => ({
      model: 'Termux virtual CPU',
      speed: 0,
      times: { user: 0, nice: 0, sys: 0, idle: 0, irq: 0 },
    }));

    Object.defineProperty(os, 'cpus', {
      configurable: true,
      value: () => fallbackCpus,
    });

    process.stderr.write(
      `[IRONX] Termux CPU compatibility enabled: ${count} workers\n`
    );
  }
}
