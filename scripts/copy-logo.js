const fs = require('fs');
const path = require('path');

const src = 'C:\\Users\\hp202\\.gemini\\antigravity\\brain\\1b5768d2-c48f-4f39-9a0f-309bdfaea31c\\nox_app_icon_1785694491662.png';
const dest = 'd:\\my projects\\shdesignmeld projects\\projects\\open\\NOX\\client\\public\\nox-logo.png';

try {
  fs.copyFileSync(src, dest);
  console.log('✓ Branded logo successfully copied to client assets.');
} catch (e) {
  console.error('Failed to copy logo:', e.message);
}
