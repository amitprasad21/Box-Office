// The env module throws on invalid configuration; import it dynamically so the
// failure is reported in one line and the process exits non-zero (DEC-032).
try {
  const { env } = await import('./config/env.js');
  const { createApp } = await import('./app.js');
  createApp().listen(env.PORT, () => {
    console.log(`API listening on port ${env.PORT}`);
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
