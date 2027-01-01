import { useColonyMadeText } from './useColonyMadeText';

export function ColonyMadeLine({ typeID }: { typeID: number }) {
  const text = useColonyMadeText()(typeID);
  return text === null ? null : <span>{text}</span>;
}
