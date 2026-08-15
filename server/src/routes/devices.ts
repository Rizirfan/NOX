import { Router } from 'express';
import { deviceService } from '../services/deviceService';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const list = await deviceService.list();
    res.json(list);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
