import { Router } from 'express';
import multer from 'multer';
import fs from 'fs';
import { requireRoot } from '../middleware/auth';
import { fileService, toFileItem } from '../services/fileService';
import { deviceService } from '../services/deviceService';
import { auditLogService } from '../services/auditLogService';
import { settingsService } from '../services/settingsService';
import { dbAll, dbRun } from '../db';
import { INCOMING_DIR } from '../config';

const router = Router();

// Ensure root privilege for all sub-routes
router.use(requireRoot);

// Multer config for Root Uploads
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, INCOMING_DIR),
  filename: (_req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  },
});
const upload = multer({ storage });

// 1. Storage & Server Stats
router.get('/stats', async (_req, res) => {
  try {
    const disk = fileService.getStorageStats();
    const devices = await deviceService.list();
    const onlineDevices = devices.filter(d => d.socketId !== '').length;
    
    res.json({
      storage: disk,
      devicesCount: devices.length,
      onlineDevicesCount: onlineDevices,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Audit Logs
router.get('/logs', async (_req, res) => {
  try {
    const logs = await auditLogService.getLogs();
    res.json(logs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Devices Management
router.get('/devices', async (_req, res) => {
  try {
    const list = await deviceService.list();
    res.json(list);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/devices/:id/approve', async (req, res) => {
  try {
    await deviceService.setApproval(req.params.id, 1);
    await auditLogService.log({
      action: 'DEVICE_APPROVE',
      resource: `Approved device: ${req.params.id}`,
      ipAddress: req.ip || 'unknown',
      result: 'SUCCESS',
    });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/devices/:id/reject', async (req, res) => {
  try {
    await deviceService.setApproval(req.params.id, -1);
    await auditLogService.log({
      action: 'DEVICE_REJECT',
      resource: `Rejected device: ${req.params.id}`,
      ipAddress: req.ip || 'unknown',
      result: 'SUCCESS',
    });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/devices/:id/block', async (req, res) => {
  try {
    await deviceService.setBlocked(req.params.id, 1);
    await auditLogService.log({
      action: 'DEVICE_BLOCK',
      resource: `Blocked device: ${req.params.id}`,
      ipAddress: req.ip || 'unknown',
      result: 'SUCCESS',
    });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/devices/:id/unblock', async (req, res) => {
  try {
    await deviceService.setBlocked(req.params.id, 0);
    await auditLogService.log({
      action: 'DEVICE_UNBLOCK',
      resource: `Unblocked device: ${req.params.id}`,
      ipAddress: req.ip || 'unknown',
      result: 'SUCCESS',
    });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Folder Browser & Creation
router.get('/folders', async (req, res) => {
  try {
    const parentId = (req.query.parentId as string) || null;
    const folders = await fileService.getFolders(parentId);
    res.json(folders);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/folders', async (req, res) => {
  try {
    const { name, parentId, isPrivate } = req.body;
    if (!name) {
      res.status(400).json({ error: 'Folder name is required' });
      return;
    }
    const folder = await fileService.createFolder(name, parentId || null, isPrivate === true);
    await auditLogService.log({
      action: 'FOLDER_CREATE',
      resource: `Created folder: ${folder.name} (${folder.id})`,
      ipAddress: req.ip || 'unknown',
      result: 'SUCCESS',
    });
    res.json(folder);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/folders/:id', async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) {
      res.status(400).json({ error: 'New folder name is required' });
      return;
    }
    await fileService.renameFolder(req.params.id, name);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/folders/:id', async (req, res) => {
  try {
    await fileService.deleteFolder(req.params.id);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 5. File Browser & Management
router.get('/files', async (req, res) => {
  try {
    const folderId = req.query.folderId as string;
    if (!folderId) {
      res.status(400).json({ error: 'folderId parameter is required' });
      return;
    }
    const files = await fileService.getFiles(folderId);
    res.json(files.map(toFileItem));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/files/upload', upload.array('files', 50), async (req, res) => {
  try {
    const folderId = req.body.folderId;
    if (!folderId) {
      res.status(400).json({ error: 'folderId is required' });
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
        uploadedBy: 'ROOT',
      });
      items.push(toFileItem(record));
      await auditLogService.log({
        action: 'FILE_UPLOAD',
        resource: `Uploaded file: ${record.name} (${record.id})`,
        ipAddress: req.ip || 'unknown',
        result: 'SUCCESS',
      });
    }

    res.json(items);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/files/:id/download', async (req, res) => {
  try {
    const file = await fileService.getFile(req.params.id);
    if (!file) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Length', String(file.size));
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.name)}"`);
    fs.createReadStream(file.physicalPath).pipe(res);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/files/:id', async (req, res) => {
  try {
    await fileService.deleteFile(req.params.id);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Permissions Management
router.get('/permissions/:folderId', async (req, res) => {
  try {
    const permissions = await dbAll('SELECT * FROM permissions WHERE folderId = ?', [req.params.folderId]);
    res.json(permissions);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/permissions/:folderId', async (req, res) => {
  try {
    const { userId, read, download, upload, modify, delete: del, createFolder } = req.body;
    if (!userId) {
      res.status(400).json({ error: 'userId is required' });
      return;
    }

    const id = crypto.randomUUID();
    await dbRun(
      `INSERT OR REPLACE INTO permissions (id, userId, folderId, read, download, upload, modify, [delete], createFolder)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        userId,
        req.params.folderId,
        read ? 1 : 0,
        download ? 1 : 0,
        upload ? 1 : 0,
        modify ? 1 : 0,
        del ? 1 : 0,
        createFolder ? 1 : 0,
      ]
    );

    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Root Settings Management
router.put('/settings', async (req, res) => {
  try {
    const updated = await settingsService.update(req.body);
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 8. Server Shutdown
router.post('/shutdown', async (req, res) => {
  try {
    await auditLogService.log({
      action: 'SHUTDOWN',
      resource: 'Root Server shutdown requested',
      ipAddress: req.ip || 'unknown',
      result: 'SUCCESS',
    });
    res.json({ message: 'Stopping server...' });
    setTimeout(() => process.exit(0), 1000);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 9. Server Restart
router.post('/restart', async (req, res) => {
  try {
    await auditLogService.log({
      action: 'RESTART',
      resource: 'Root Server restart requested',
      ipAddress: req.ip || 'unknown',
      result: 'SUCCESS',
    });
    res.json({ message: 'Restarting server...' });
    setTimeout(() => process.exit(1), 1000);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
