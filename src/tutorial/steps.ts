export interface Step {
  id: string;
  /** data-coach value of the real control to light up */
  target: string;
  title: string;
  text: string;
}

export const STEPS: Step[] = [
  { id: 'bid', target: 'bid', title: 'Buy your squad', text: 'This is the player on sale. Tap Bid to raise the price by one step. When the ring runs out, the top bid wins.' },
  { id: 'needs', target: 'needs', title: 'Watch your needs', text: 'You need a keeper and enough bowlers, and you must keep money for your empty places. If Bid is greyed out, the reason is written under it.' },
  { id: 'pass', target: 'pass', title: 'Know when to stop', text: 'Pass drops you out of this player. In a hurry? "Finish auction for me" buys the rest.' },
  { id: 'lineup', target: 'lineup', title: 'Pick your side', text: 'A suggested side is filled in. Tap to drop or add, use the arrows to change the batting order, then lock it.' },
  { id: 'intents', target: 'intents', title: 'Play your shot', text: 'Every ball you pick a shot while the bowler picks a delivery. Each shot beats one delivery and loses to another.' },
  { id: 'timing', target: 'timing', title: 'Time it', text: 'Swing while the marker is in the brass zone. Tap or press Space. You can switch this off in the menu.' },
  { id: 'deliveries', target: 'deliveries', title: 'Now you bowl', text: 'Pick a delivery to catch the batter out. Change it up: the same ball every time gets hit.' },
  { id: 'bowler', target: 'bowler', title: 'Choose your bowler', text: 'Each bowler has a limited number of overs. Someone "In the zone" likes the mood of the match and bowls better.' },
  { id: 'batter', target: 'batter', title: 'Who goes in next?', text: 'Pick the batter for the moment: a hitter to chase, a calm one after a collapse.' },
];

export const nextStep = (seen: readonly string[], present: (target: string) => boolean): Step | null => STEPS.find((s) => !seen.includes(s.id) && present(s.target)) ?? null;
