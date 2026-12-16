import React, { useEffect, useState } from 'react';

interface QRCodeWidgetProps {
  qrCodeUrl?: string;
  placeholder?: boolean;
  content?: string;
}

export const QRCodeWidget: React.FC<QRCodeWidgetProps> = ({ qrCodeUrl, placeholder = true, content }) => {
  const [generatedQR, setGeneratedQR] = useState<string>('');

  useEffect(() => {
    if (content && !qrCodeUrl) {
      // Generate QR code from content
      generateQRCode(content);
    }
  }, [content, qrCodeUrl]);

  const generateQRCode = (text: string) => {
    // Using a simple QR code generation approach with an API
    setGeneratedQR(`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(text)}`);
  };

  const displayQR = qrCodeUrl || generatedQR;

  return (
    <div className='brokaw-qr-widget'>
      {displayQR ? (
        <img src={displayQR} alt='QR Code' className='brokaw-qr-image' />
      ) : placeholder ? (
        <div className='brokaw-qr-placeholder'>
          <div className='brokaw-qr-pattern'>
            {/* Simple QR-like pattern */}
            <div className='brokaw-qr-grid'>
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className='brokaw-qr-cell' />
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
