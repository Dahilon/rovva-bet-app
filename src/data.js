export { events, shelves } from './data/fixtures.js';
import { events } from './data/fixtures.js';

export const eventById = (id) => events.find((event) => event.id === id);

export const createSelection = (eventId, outcome) => {
  const event = eventById(eventId);
  if (!event || !event.odds[outcome]) return null;
  return { eventId: event.id, outcome, odds: String(event.odds[outcome]), home: event.home, away: event.away, league: event.league, status: event.status };
};

export const normalizeSelection = (selection = {}) => {
  const event = eventById(selection.eventId);
  if (!event) return selection;
  return { ...createSelection(event.id, selection.outcome), ...selection, odds: String(selection.odds ?? event.odds[selection.outcome]) };
};

import { createMockSportsbookProvider } from './providers/mockSportsbookProvider.js';

export const rovvaDataProvider = createMockSportsbookProvider();

export const outcomeLabel = (key) => ({ home: 'Home win', draw: 'Draw', away: 'Away win' })[key] || key;

export const outcomeColors = { home: '#f3bd31', draw: '#8f9aad', away: '#ef4765' };
