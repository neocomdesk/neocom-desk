const GOAL_TOLERANCE = 0.001;

export const meetsGoal = (made: number, goal: number): boolean =>
  made >= goal * (1 - GOAL_TOLERANCE);
