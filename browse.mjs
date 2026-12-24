#!/usr/bin/env node
import { createServer } from 'vite';

try {
  const server = await createServer({
    configFile: './vite.config.js',
    server: {
      open: true
    }
  });

  await server.listen();
  server.printUrls();
  server.bindCLIShortcuts({ print: true });
} catch (err) {
  console.error('启动本地服务失败:', err);
  process.exit(1);
}

