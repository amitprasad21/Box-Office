import { createApp } from './app.js';

const port = 4000;

createApp().listen(port, () => {
  console.log(`API listening on port ${port}`);
});
