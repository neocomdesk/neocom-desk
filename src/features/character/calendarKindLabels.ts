import type { CharacterBoardItemKind } from '@/engine/character/board';

export const KIND_LABEL: Record<CharacterBoardItemKind, string> = {
  calendarEvent: 'calendar.kind.calendarEvent',
  skillTraining: 'calendar.kind.skillTraining',
  accelerator: 'calendar.kind.accelerator',
  industryJob: 'calendar.kind.industryJob',
  planetExtraction: 'calendar.kind.planetExtraction',
  mercenaryDen: 'calendar.kind.mercenaryDen',
  structureTimer: 'calendar.kind.structureTimer',
  structureFuel: 'calendar.kind.structureFuel',
  moonPop: 'calendar.kind.moonPop',
  corpJob: 'calendar.kind.corpJob',
  skyhookRaid: 'calendar.kind.skyhookRaid',
  contractExpiry: 'calendar.kind.contractExpiry',
  orderExpiry: 'calendar.kind.orderExpiry',
  fleetOp: 'fleets.integrations.kind',
};
