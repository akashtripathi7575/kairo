// Renders the Kairo icon SVG with Electron's offscreen renderer and writes PNG + ICO files.
// Run with: npm run icons
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const SVG = `
<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 1024 1024" style="display:block">
  <rect x="32" y="32" width="960" height="960" rx="230" fill="#17171a"/>
  <circle cx="512" cy="512" r="270" fill="none" stroke="#ffffff" stroke-width="112"/>
  <circle cx="512" cy="512" r="78" fill="#ffffff"/>
</svg>`;

const root = path.join(__dirname, '..');
const out = (p) => path.join(root, p);

function writeIco(file, pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const entries = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, data } of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(e);
  }
  fs.writeFileSync(file, Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]));
}

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  // Keep the window smaller than any screen so Windows doesn't clamp its height.
  const win = new BrowserWindow({
    width: 600,
    height: 600,
    useContentSize: true,
    show: false,
    frame: false,
    transparent: true,
    webPreferences: { offscreen: true },
  });
  win.webContents.setFrameRate(5);
  const html = `<html><body style="margin:0;background:transparent;overflow:hidden;width:100vw;height:100vh">${SVG}</body></html>`;
  let latest = null;
  win.webContents.on('paint', (_e, _dirty, img) => {
    latest = img;
  });
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  win.webContents.invalidate();
  await new Promise((r) => setTimeout(r, 1500));
  if (!latest) throw new Error('No frame rendered');
  const { width, height } = latest.getSize();
  const side = Math.min(width, height);
  console.log(`Rendered frame ${width}x${height}`);
  const image = latest.crop({ x: 0, y: 0, width: side, height: side });

  const sized = (s) => image.resize({ width: s, height: s, quality: 'best' }).toPNG();
  fs.mkdirSync(out('build'), { recursive: true });
  fs.mkdirSync(out('assets'), { recursive: true });
  fs.writeFileSync(out('build/icon.png'), sized(512));
  fs.writeFileSync(out('assets/icon.png'), sized(256));
  fs.writeFileSync(out('assets/tray.png'), sized(16));
  fs.writeFileSync(out('assets/tray@1.25x.png'), sized(20));
  fs.writeFileSync(out('assets/tray@1.5x.png'), sized(24));
  fs.writeFileSync(out('assets/tray@2x.png'), sized(32));
  writeIco(
    out('build/icon.ico'),
    [16, 20, 24, 32, 40, 48, 64, 128, 256].map((size) => ({ size, data: sized(size) })),
  );
  console.log('Icons written to build/ and assets/');
  app.quit();
});
