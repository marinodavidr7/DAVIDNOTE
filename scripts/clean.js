import fs from 'fs';

['dist', 'dist-aistudio', 'server.js'].forEach((p) => {
  try {
    fs.rmSync(p, { recursive: true, force: true });
  } catch {}
});
