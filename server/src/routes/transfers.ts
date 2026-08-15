import { Router } from 'express';
import { transferService } from '../services/transferService';

const router = Router();

router.get('/', (_req, res) => {
  res.json(transferService.list());
});

export default router;
