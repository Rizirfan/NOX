import { Router } from 'express';
import { settingsService } from '../services/settingsService';
import { getLanIp, getNetworkAddresses } from '../services/networkService';

const router = Router();

router.get('/', (_req, res) => {
  const settings = settingsService.get();
  const lanIp = getLanIp();
  res.json({
    name: settings.serverName,
    port: settings.port,
    url: lanIp ? `http://${lanIp}:${settings.port}` : `http://localhost:${settings.port}`,
    hasPin: false,
    addresses: getNetworkAddresses(),
  });
});

export default router;
