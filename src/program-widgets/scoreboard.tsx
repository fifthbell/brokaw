import React from 'react';

export interface ScoreboardProps {
  title?: string;
  homeTeam?: string;
  awayTeam?: string;
  homeScore?: string | number;
  awayScore?: string | number;
  period?: string;
  showPeriod?: boolean;
  clock?: string;
  showClock?: boolean;
  status?: string;
}

export const Scoreboard: React.FC<ScoreboardProps> = ({
  title = 'MATCH',
  homeTeam = 'HOME',
  awayTeam = 'AWAY',
  homeScore = 0,
  awayScore = 0,
  period = '1ST',
  showPeriod = true,
  clock = '00:00',
  showClock = true,
  status = 'LIVE'
}) => {
  return (
    <div className='brokaw-scoreboard-shell'>
      <div className='brokaw-scoreboard-title'>{title}</div>
      <div className='brokaw-scoreboard-main'>
        <div className='brokaw-scoreboard-team'>
          <span className='brokaw-scoreboard-team-label'>{homeTeam}</span>
          <span className='brokaw-scoreboard-team-score'>{homeScore}</span>
        </div>

        <div className='brokaw-scoreboard-center'>
          {showPeriod ? <span className='brokaw-scoreboard-period'>{period}</span> : null}
          {showClock ? <span className='brokaw-scoreboard-clock'>{clock}</span> : null}
          <span className='brokaw-scoreboard-status'>{status}</span>
        </div>

        <div className='brokaw-scoreboard-team'>
          <span className='brokaw-scoreboard-team-label'>{awayTeam}</span>
          <span className='brokaw-scoreboard-team-score'>{awayScore}</span>
        </div>
      </div>
    </div>
  );
};
