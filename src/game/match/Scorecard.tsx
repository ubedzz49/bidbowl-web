import { formatOvers, type Innings, type MatchState } from '@bidbowl/engine';
import { TeamName, type Ctl } from '../common';
import { player, WICKET_TEXT } from '../lib/text';

export function Scorecard({ ctl, inn }: { ctl: Ctl; inn: Innings }) {
  return (
    <div className="g-card-inn">
      <p className="g-card-title">
        <TeamName team={ctl.view.teams[inn.battingSeat]!} size={20} />
        <b className="bb-num">
          {inn.runs}/{inn.wickets} ({formatOvers(inn.legalBalls)})
        </b>
      </p>
      <table className="g-table">
        <thead>
          <tr>
            <th>Batter</th>
            <th>R</th>
            <th>B</th>
            <th>4s</th>
            <th>6s</th>
          </tr>
        </thead>
        <tbody>
          {inn.bat.map((b) => (
            <tr key={b.playerId}>
              <td>
                <span className="g-ellipsis">{player(b.playerId).name}</span>
                <small>{b.out ? `${WICKET_TEXT[b.out]}${b.bowlerId !== null ? ` b ${player(b.bowlerId).name}` : ''}` : 'not out'}</small>
              </td>
              <td className="bb-num">
                <b>{b.runs}</b>
              </td>
              <td className="bb-num">{b.balls}</td>
              <td className="bb-num">{b.fours}</td>
              <td className="bb-num">{b.sixes}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="g-table">
        <thead>
          <tr>
            <th>Bowler</th>
            <th>O</th>
            <th>R</th>
            <th>W</th>
            <th>Econ</th>
          </tr>
        </thead>
        <tbody>
          {inn.bowl.map((b) => (
            <tr key={b.playerId}>
              <td>
                <span className="g-ellipsis">{player(b.playerId).name}</span>
              </td>
              <td className="bb-num">{formatOvers(b.balls)}</td>
              <td className="bb-num">{b.runs}</td>
              <td className="bb-num">
                <b>{b.wickets}</b>
              </td>
              <td className="bb-num">{b.balls ? ((b.runs * 6) / b.balls).toFixed(1) : '0'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Scorecards({ ctl, match, tab }: { ctl: Ctl; match: MatchState; tab: number }) {
  const inn = match.innings[tab] ?? match.innings[0];
  return inn ? <Scorecard ctl={ctl} inn={inn} /> : null;
}
