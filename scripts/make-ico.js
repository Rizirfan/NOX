const fs = require('fs');
const path = require('path');

const pngPath = 'C:\\Users\\hp202\\.gemini\\antigravity\\brain\\1b5768d2-c48f-4f39-9a0f-309bdfaea31c\\nox_app_icon_1785694491662.png';
const icoPath = path.resolve(__dirname, '../nox.ico');

if (!fs.existsSync(pngPath)) {
  console.error('Source PNG not found!');
  process.exit(1);
}

const pngData = fs.readFileSync(pngPath);
const pngSize = pngData.length;

// Create 22-byte ICO header
const header = Buffer.alloc(22);
// ICO Header
header.writeUInt16LE(0, 0); // Reserved
header.writeUInt16LE(1, 2); // Type (1 = Icon)
header.writeUInt16LE(1, 4); // Number of images

// Directory Entry
header.writeUInt8(0, 6);   // Width (0 = 256)
header.writeUInt8(0, 7);   // Height (0 = 256)
header.writeUInt8(0, 8);   // Palette colors (0 = no palette)
header.writeUInt8(0, 9);   // Reserved
header.writeUInt16LE(1, 10); // Color planes
header.writeUInt16LE(32, 12); // Bits per pixel
header.writeUInt32LE(pngSize, 14); // Image size in bytes
header.writeUInt32LE(22, 18); // Offset of image data

// Combine header and raw PNG data
const icoData = Buffer.concat([header, pngData]);

fs.writeFileSync(icoPath, icoData);
console.log('✓ Icon converted to nox.ico successfully.');
