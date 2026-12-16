import React from 'react';

interface TickerProps {
  hashtag?: string;
  url?: string;
}

export const Ticker: React.FC<TickerProps> = ({ hashtag = '', url = '' }) => {
  return (
    <div className='brokaw-ticker'>
      <div className='brokaw-ticker-content'>
        <span className='brokaw-ticker-hashtag'>{hashtag}</span>
        <span className='brokaw-ticker-url'>{url}</span>
      </div>
    </div>
  );
};
