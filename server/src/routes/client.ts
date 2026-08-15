import { Router } from 'express';
import multer from 'multer';
import fs from 'fs';
import { requireApprovedDevice } from '../middleware/auth';
import { fileService, toFileItem } from '../services/fileService';
import { auditLogService } from '../services/auditLogService';
import { dbGet } from '../db';
import { INCOMING_DIR } from '../config';

const router = Router();

// Enforce approved device middleware for all client endpoints
router.use(requireApprovedDevice);

// Multer config for Client Uploads (saved temporarily in incoming before approval)
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, INCOMING_DIR),
  filename: (_req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  },
});
const upload = multer({ storage });

// Check folder-level permission for a device
async function checkFolderPermission(deviceId: string | undefined, folderId: string, action: 'read' | 'download' | 'upload' | 'modify' | 'delete' | 'createFolder'): Promise<boolean> {
  const folder = await fileService.getFolder(folderId);
  if (!folder) return false;

  // Root bypass is handled by requireApprovedDevice, but just in case:
  if (deviceId === 'ROOT') return true;

  // Default permissions:
  // If the folder is private, clients MUST have explicit permission
  // If the folder is public (isPrivate = 0), clients can READ, DOWNLOAD, and UPLOAD by default, unless overridden.
  const perm = await dbGet<any>('SELECT * FROM permissions WHERE folderId = ? AND userId = ?', [folderId, deviceId]);
  
  if (perm) {
    return perm[action] === 1;
  }

  // Fallbacks if no explicit permission record exists:
  if (folder.isPrivate === 1) return false;

  // Public folder defaults
  if (action === 'read' || action === 'download' || action === 'upload' || action === 'createFolder') {
    return true;
  }
  return false;
}

// 1. Get List of Allowed Folders
router.get('/folders', async (req, res) => {
  const deviceId = req.device?.deviceId;
  const parentId = (req.query.parentId as string) || null;

  try {
    const allFolders = await fileService.getFolders(parentId);
    const allowed = [];
    for (const f of allFolders) {
      if (await checkFolderPermission(deviceId, f.id, 'read')) {
        allowed.push(f);
      }
    }
    res.json(allowed);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Get List of Files in Allowed Folder
router.get('/files', async (req, res) => {
  const deviceId = req.device?.deviceId;
  const folderId = req.query.folderId as string;

  if (!folderId) {
    res.status(400).json({ error: 'folderId parameter is required' });
    return;
  }

  try {
    const hasRead = await checkFolderPermission(deviceId, folderId, 'read');
    if (!hasRead) {
      res.status(403).json({ error: 'Access denied: read permission required' });
      return;
    }

    const files = await fileService.getFiles(folderId);
    res.json(files.map(toFileItem));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Upload File to Allowed Folder
router.post('/files/upload', upload.array('files', 50), async (req, res) => {
  const deviceId = req.device?.deviceId || 'unknown';
  const folderId = req.body.folderId;

  if (!folderId) {
    res.status(400).json({ error: 'folderId is required' });
    return;
  }

  try {
    const hasUpload = await checkFolderPermission(deviceId, folderId, 'upload');
    if (!hasUpload) {
      res.status(403).json({ error: 'Access denied: upload permission required' });
      return;
    }

    const files = req.files as Express.Multer.File[];
    if (!files || files.length === 0) {
      res.status(400).json({ error: 'No files uploaded' });
      return;
    }

    const items = [];
    for (const f of files) {
      const record = await fileService.addFile({
        folderId,
        name: f.originalname,
        size: f.size,
        mimeType: f.mimetype,
        tempPath: f.path,
        uploadedBy: deviceId,
      });
      items.push(toFileItem(record));
      
      await auditLogService.log({
        deviceId,
        action: 'CLIENT_UPLOAD',
        resource: `Client uploaded file: ${record.name} (${record.id})`,
        ipAddress: req.ip || 'unknown',
        result: 'SUCCESS',
      });
    }

    res.json(items);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Download File from Allowed Folder
router.get('/files/:id/download', async (req, res) => {
  const deviceId = req.device?.deviceId;

  try {
    const file = await fileService.getFile(req.params.id);
    if (!file) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    const hasDownload = await checkFolderPermission(deviceId, file.folderId, 'download');
    if (!hasDownload) {
      res.status(403).json({ error: 'Access denied: download permission required' });
      return;
    }

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Length', String(file.size));
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.name)}"`);
    fs.createReadStream(file.physicalPath).pipe(res);

    await auditLogService.log({
      deviceId,
      action: 'CLIENT_DOWNLOAD',
      resource: `Client downloaded file: ${file.name} (${file.id})`,
      ipAddress: req.ip || 'unknown',
      result: 'SUCCESS',
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
