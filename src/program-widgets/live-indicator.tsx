import React from 'react';

interface LiveIndicatorProps {
  animate?: boolean;
}

export const LiveIndicator: React.FC<LiveIndicatorProps> = ({ animate = true }) => {
  return (
    <div className='brokaw-live-indicator'>
      <div className={`brokaw-live-badge ${animate ? 'brokaw-animate' : ''}`}></div>
    </div>
  );
};
