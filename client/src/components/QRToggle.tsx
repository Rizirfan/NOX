import { useEffect, useRef, useState } from 'react';
import { QrCode, X } from 'lucide-react';
import QRCode from 'qrcode';

export default function QRToggle({ url }: { url: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open && canvasRef.current && url) {
      QRCode.toCanvas(canvasRef.current, url, {
        width: 120,
        margin: 0,
        errorCorrectionLevel: 'M',
        color: { dark: '#0d0f12', light: '#ffffff' },
      }).catch(() => undefined);
    }
  }, [open, url]);

  return (
    <>
      <button
        className="btn btn-sm"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Toggle QR code for this address"
      >
        {open ? <X size={13} aria-hidden="true" /> : <QrCode size={13} aria-hidden="true" />}
        {open ? 'Hide' : 'QR'}
      </button>
      {open && (
        <div className="qr-toggle" style={{ marginTop: 14 }}>
          <canvas ref={canvasRef} role="img" aria-label={`QR code to open ${url}`} />
        </div>
      )}
    </>
  );
}
