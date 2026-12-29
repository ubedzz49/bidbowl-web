import type { BallResult } from '@bidbowl/engine';

export interface TeamLook { color: string; accent: string }
export interface ScenePlayers { striker: string; nonStriker: string; bowler: string; bowlStyle: 'pace' | 'spin' }
export type Quality = 'low' | 'medium' | 'high';

export interface MatchSceneApi {
  setTeams(batting: TeamLook, bowling: TeamLook): void;
  setPlayers(p: ScenePlayers): void;
  idle(): void;
  playBall(ball: BallResult, durationMs: number): Promise<void>;
  celebrate(kind: 'four' | 'six' | 'wicket' | 'win'): void;
  setQuality(q: Quality): void;
  resize(): void;
  dispose(): void;
}

export interface MatchSceneOptions {
  quality?: Quality;
  onContact?: () => void;
  onOutcome?: (b: BallResult) => void;
  /** dev harness only: no animation loop, time moves when `advance` is called */
  manual?: boolean;
}
