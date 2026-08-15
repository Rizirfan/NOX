import { Router } from 'express';
import { activityService } from '../services/activityService';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const list = await activityService.list();
    res.json(list);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
