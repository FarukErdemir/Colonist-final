import type { Hex, Port, Res } from './board';

export type Player = {
  id: string;
  name: string;
  color: string;
  res: Record<Res, number>;
  dev: DevCard[];
  // Oynanan sovalye (haydut tasima) karti sayisi; ayar acikken bonusa sayilir.
  knights: number;
};

export type GameSettings = {
  winVp: number;
  discardThreshold: number;
  longestRoadVp: number;
  mostBuildings: boolean;
  mostBuildingsVp: number;
  knightBonus: boolean;
};

export type Phase = 'lobby' | 'setup' | 'play' | 'over';
export type BuildKind = 'road' | 'settlement' | 'city';
export type DevCard = 'knight' | 'road' | 'plenty' | 'monopoly' | 'vp';
export type PendingDiscard = { pid: string; count: number };
export type Building = { owner: string; city: boolean };
export type LogEntry = { text: string; pid?: string; chat?: boolean };

export type Offer = {
  from: string;
  give: Res;
  giveAmt: number;
  want: Res;
  wantAmt: number;
  accepts: string[];
};

export type Game = {
  phase: Phase;
  players: Player[];
  settings: GameSettings;
  turnOrder: string[];
  turn: number;
  setupOrder: string[];
  setupStep: number;
  setupAwaiting: 'settlement' | 'road';
  lastSetupVertex?: string;
  dice: [number, number] | null;
  mustMoveRobber: boolean;
  discards: PendingDiscard[];
  offer: Offer | null;
  hexes: Hex[];
  ports: Port[];
  robber: string;
  bank: Record<Res, number>;
  deck: DevCard[];
  freeRoads: number;
  vertices: Record<string, Building>;
  edges: Record<string, string>;
  log: LogEntry[];
  winner?: string;
};
