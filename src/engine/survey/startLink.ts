export const MAX_TAX_NAME = 100;
export const MAX_LOCATION_NAME = 120;
export const MAX_SURVEY_NOTES = 1000;

interface NamedOrId {
  id: number | null;
  name: string;
}

function positiveInt(text: string | null): number | null {
  const value = Number(text);
  return text !== null && text.trim() !== '' && Number.isInteger(value) && value > 0 ? value : null;
}

function entity(name: string, id: number | null): NamedOrId | null {
  return name === '' && id === null ? null : { id, name };
}

export function parseStartLink(search: string) {
  const query = new URLSearchParams(search);
  const rateText = query.get('rate')?.trim() ?? '';
  const rate = rateText === '' ? NaN : Number(rateText);
  return {
    place: entity(
      query.get('place')?.trim().slice(0, MAX_LOCATION_NAME).trim() ?? '',
      positiveInt(query.get('placeId'))
    ),
    payee: entity(
      query.get('payee')?.trim().slice(0, MAX_TAX_NAME).trim() ?? '',
      positiveInt(query.get('payeeId'))
    ),
    rate: rate >= 0 && rate <= 100 ? rate : null,
    notes: (query.get('notes') ?? '').trim().slice(0, MAX_SURVEY_NOTES),
  };
}
