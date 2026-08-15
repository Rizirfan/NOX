import { Router } from 'express';
import { requireRoot } from '../middleware/auth';
import { settingsService } from '../services/settingsService';

const router = Router();

router.get('/', (_req, res) => {
  const s = settingsService.get();
  res.json({
    serverName: s.serverName,
    port: s.port,
    maxFileSize: s.maxFileSize,
    storageDir: s.storageDir,
    requireApproval: s.requireApproval,
    allowDeletion: s.allowDeletion,
    hasPin: false, // Legacy auth placeholder
  });
});

router.put('/', requireRoot, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const patch: any = {};
  if (typeof body.serverName === 'string') patch.serverName = body.serverName;
  if (typeof body.port === 'number') patch.port = body.port;
  if (typeof body.maxFileSize === 'number') patch.maxFileSize = body.maxFileSize;
  if (typeof body.storageDir === 'string') patch.storageDir = body.storageDir;
  if (typeof body.requireApproval === 'boolean') patch.requireApproval = body.requireApproval;
  if (typeof body.allowDeletion === 'boolean') patch.allowDeletion = body.allowDeletion;

  const updated = await settingsService.update(patch);
  res.json(updated);
});

export default router;
